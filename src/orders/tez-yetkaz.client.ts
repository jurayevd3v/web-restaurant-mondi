import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const REQUEST_TIMEOUT_MS = 10_000;
/** Mijoz javobni kutib turadi — narx so'rovi qisqa bo'lishi kerak. */
const QUOTE_TIMEOUT_MS = 4000;
const QUOTE_CACHE_MS = 5 * 60_000;
const QUOTE_CACHE_MAX = 1000;
/** Ularning limiti bitta kalitga 60 so'rov/daqiqa: narx so'rovlari buyurtma yuborishga xalaqit bermasin. */
const QUOTE_PER_MINUTE = 25;

/** Tez Yetkazning o'z holatlari. */
export const TY_STATUSES = [
  'new',
  'assigned',
  'onway',
  'delivered',
  'cancelled',
] as const;
export type TyStatus = (typeof TY_STATUSES)[number];
export const isTyStatus = (v: unknown): v is TyStatus =>
  TY_STATUSES.includes(v as TyStatus);

export interface Quote {
  distance_km: number | null;
  delivery_fee: number;
  eta_min: number | null;
}

export type ApiResult =
  | { ok: true; data: Record<string, unknown>; serverTime: Date }
  | { ok: false; status: number | null; retry: boolean; error: string };

/** `orders.id` ↔ Tez Yetkazdagi `external_id`. */
export const toExternalId = (orderId: number) => `MONDI-${orderId}`;
export function fromExternalId(value: unknown): number | null {
  const m = /^MONDI-([1-9]\d{0,8})$/.exec(String(value ?? ''));
  return m ? Number(m[1]) : null;
}

export const numberOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;

/** Tez Yetkaz API si bilan HTTP aloqa. Kalit faqat .env da turadi. */
@Injectable()
export class TezYetkazClient {
  private readonly logger = new Logger('TezYetkaz');
  private readonly quotes = new Map<string, { until: number; quote: Quote }>();
  private quoteTimes: number[] = [];

  constructor(private readonly config: ConfigService) {}

  private env(key: string): string {
    return (this.config.get<string>(key) ?? '').trim();
  }

  /** Manzil faqat https (lokal sinovda localhost ham mumkin): mijoz ma'lumoti ochiq ketmasin. */
  private base(): string | null {
    const raw = this.env('TEZ_YETKAZ_BASE_URL');
    if (!raw) return null;
    try {
      const u = new URL(raw);
      const local = ['localhost', '127.0.0.1'].includes(u.hostname);
      if (u.protocol === 'https:' || (local && u.protocol === 'http:'))
        return raw.replace(/\/+$/, '');
    } catch {
      // pastda ogohlantiriladi
    }
    this.logger.error(
      "TEZ_YETKAZ_BASE_URL noto'g'ri: https:// manzil bo'lishi kerak",
    );
    return null;
  }

  get enabled(): boolean {
    return !!this.env('TEZ_YETKAZ_API_KEY') && !!this.base();
  }

  createOrder(body: unknown) {
    return this.request('POST', '/orders', body);
  }

  getOrder(orderId: number) {
    return this.request('GET', `/orders/${toExternalId(orderId)}`);
  }

  cancelOrder(orderId: number, reason: string) {
    return this.request('POST', `/orders/${toExternalId(orderId)}/cancel`, {
      reason,
    });
  }

  /** Kafeni ularning o'zida ochadi yoki pauza qiladi (`reason` faqat pauzada). */
  setRestaurantOpen(open: boolean, reason?: string) {
    return this.request(
      'POST',
      '/restaurant/status',
      open ? { status: 'open' } : { status: 'paused', reason },
    );
  }

  /** Yetkazish narxi. Ulanmagan, limit tugagan yoki javob bo'lmasa — null. */
  async quote(lat: number, lng: number): Promise<Quote | null> {
    if (!this.enabled) return null;
    const la = Number(lat).toFixed(4);
    const ln = Number(lng).toFixed(4);
    const key = `${la},${ln}`;
    const now = Date.now();
    const cached = this.quotes.get(key);
    if (cached && cached.until > now) return cached.quote;

    this.quoteTimes = this.quoteTimes.filter((t) => t > now - 60_000);
    if (this.quoteTimes.length >= QUOTE_PER_MINUTE) return null;
    this.quoteTimes.push(now);

    const res = await this.request(
      'GET',
      `/quote?lat=${la}&lng=${ln}`,
      undefined,
      QUOTE_TIMEOUT_MS,
    );
    if (res.ok === false) {
      this.logger.warn(`Yetkazish narxi olinmadi: ${res.error}`);
      return null;
    }
    const fee = numberOrNull(res.data.delivery_fee);
    if (fee === null) return null;
    const quote: Quote = {
      distance_km: numberOrNull(res.data.distance_km),
      delivery_fee: Math.round(fee),
      eta_min: numberOrNull(res.data.eta_min),
    };
    if (this.quotes.size >= QUOTE_CACHE_MAX) this.quotes.clear();
    this.quotes.set(key, { until: now + QUOTE_CACHE_MS, quote });
    return quote;
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
    timeout = REQUEST_TIMEOUT_MS,
  ): Promise<ApiResult> {
    const base = this.base();
    const key = this.env('TEZ_YETKAZ_API_KEY');
    if (!base || !key)
      return {
        ok: false,
        status: null,
        retry: false,
        error: "Tez Yetkaz ulanmagan (.env da manzil yoki kalit yo'q)",
      };
    try {
      const res = await fetch(base + path, {
        method,
        redirect: 'error',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${key}`,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeout),
      });
      // Javob tanasi o'qilmasa ham 2xx — qabul qilingan degani
      const data = (await res.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      if (!res.ok) {
        const detail =
          typeof data?.detail === 'string'
            ? data.detail
            : data?.detail
              ? JSON.stringify(data.detail)
              : '';
        return {
          ok: false,
          status: res.status,
          retry: res.status >= 500 || [408, 425, 429].includes(res.status),
          error: `Tez Yetkaz: ${detail || 'xato'} (HTTP ${res.status})`,
        };
      }
      // Ularning soati: webhook'dagi `at` bilan solishtirish uchun
      const date = new Date(res.headers.get('date') ?? '');
      return {
        ok: true,
        data: data && typeof data === 'object' ? data : {},
        serverTime: Number.isNaN(date.getTime()) ? new Date() : date,
      };
    } catch (e) {
      return {
        ok: false,
        status: null,
        retry: true,
        error:
          (e as Error).name === 'TimeoutError'
            ? 'Tez Yetkaz javob bermadi (timeout)'
            : "Tez Yetkazga ulanib bo'lmadi",
      };
    }
  }
}
