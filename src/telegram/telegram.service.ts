import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { normalizeUzPhone } from '../common/phone';

export interface TelegramContact {
  phone: string;
  chatId: string;
  userId: string;
  username: string | null;
  firstName: string | null;
}

/** Kontakt ulashilganda chaqiriladi; qaytgan matn foydalanuvchiga yuboriladi. */
type ContactHandler = (contact: TelegramContact) => Promise<string>;
/** Raqam ulangandan (va javob yuborilgandan) keyin chaqiriladi. */
type LinkedListener = (contact: TelegramContact) => Promise<void>;

const DEFAULT_API = 'https://api.telegram.org';
const SHARE_BUTTON = '📱 Raqamni yuborish';

/**
 * Telegram bot (kutubxonasiz, Bot API ga to'g'ridan-to'g'ri so'rov).
 * Vazifasi: mijoz o'z raqamini «kontakt ulashish» tugmasi orqali tasdiqlaydi —
 * Telegram kontaktdagi raqam aynan shu akkauntniki ekanini kafolatlaydi — va
 * tasdiqlash kodlari hamda buyurtma xabarlari shu chatga boradi.
 * Yangilanishlar long polling bilan olinadi (webhook va ochiq port kerak emas).
 * TELEGRAM_BOT_TOKEN bo'sh bo'lsa bot o'chiq.
 */
@Injectable()
export class TelegramService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(TelegramService.name);
  private readonly token: string;
  /** Bot API manzili (standart: api.telegram.org; o'z Bot API serveri yoki sinov uchun almashtiriladi). */
  private readonly api: string;
  private username: string | null = null;
  private running = false;
  private offset = 0;
  private abort?: AbortController;
  private contactHandler?: ContactHandler;
  private readonly linkedListeners: LinkedListener[] = [];

  constructor(private readonly config: ConfigService) {
    this.token = (this.config.get<string>('TELEGRAM_BOT_TOKEN') ?? '').trim();
    this.api = (
      this.config.get<string>('TELEGRAM_API_URL') || DEFAULT_API
    ).replace(/\/$/, '');
  }

  get enabled(): boolean {
    return !!this.token;
  }

  /** Mijoz botni ochadigan havola (bot nomi ma'lum bo'lsa). */
  get botUrl(): string | null {
    return this.username ? `https://t.me/${this.username}?start=verify` : null;
  }

  onContact(handler: ContactHandler) {
    this.contactHandler = handler;
  }

  /** Raqam botga ulangach qo'shimcha ish (masalan, kutayotgan admin kodini yuborish). */
  onContactLinked(listener: LinkedListener) {
    this.linkedListeners.push(listener);
  }

  async onApplicationBootstrap() {
    if (!this.enabled) {
      this.logger.warn("TELEGRAM_BOT_TOKEN bo'sh — Telegram bot o'chiq");
      return;
    }
    await this.loadMe(true);
    this.running = true;
    void this.poll();
  }

  /**
   * Bot nomini oladi (saytdagi «Botni ochish» havolasi uchun). Ishga tushishda
   * tarmoq uzilgan bo'lsa, polling paytida qayta urinadi.
   */
  private async loadMe(first = false) {
    const me = await this.call<{ username: string }>('getMe', {}, 10_000);
    if (me?.username) {
      if (!first) this.logger.log('Telegram botga ulanish tiklandi');
      this.username = me.username;
      this.logger.log(`Telegram bot: @${me.username}`);
    } else if (first) {
      this.logger.error(
        "Telegram botga ulanib bo'lmadi (token yoki tarmoq) — qayta urinib ko'riladi",
      );
    }
  }

  onModuleDestroy() {
    this.running = false;
    this.abort?.abort();
  }

  /** Xabar yuboradi. Yetib bormasa (bot bloklangan va h.k.) false. */
  async sendMessage(
    chatId: string | number,
    text: string,
    extra: Record<string, unknown> = {},
  ): Promise<boolean> {
    if (!this.enabled || !chatId) return false;
    const res = await this.call(
      'sendMessage',
      { chat_id: chatId, text, disable_web_page_preview: true, ...extra },
      10_000,
    );
    return !!res;
  }

  private async call<T = unknown>(
    method: string,
    body: Record<string, unknown>,
    timeoutMs: number,
    signal?: AbortSignal,
  ): Promise<T | null> {
    try {
      const res = await fetch(`${this.api}/bot${this.token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
          : AbortSignal.timeout(timeoutMs),
      });
      const json = (await res.json()) as {
        ok: boolean;
        result?: T;
        description?: string;
      };
      if (!json.ok) {
        // Token logga tushmasligi uchun faqat usul nomi va Telegram izohi yoziladi
        if (method !== 'getUpdates') {
          this.logger.warn(`Telegram ${method}: ${json.description}`);
        }
        return null;
      }
      return json.result as T;
    } catch (e) {
      if (this.running && method !== 'getUpdates') {
        this.logger.warn(`Telegram ${method} xato: ${(e as Error).name}`);
      }
      return null;
    }
  }

  private async poll() {
    let lastMeTry = Date.now();
    while (this.running) {
      if (!this.username && Date.now() - lastMeTry > 30_000) {
        lastMeTry = Date.now();
        await this.loadMe();
      }
      this.abort = new AbortController();
      const updates = await this.call<any[]>(
        'getUpdates',
        { offset: this.offset, timeout: 25, allowed_updates: ['message'] },
        40_000,
        this.abort.signal,
      );
      if (!this.running) return;
      if (!updates) {
        await new Promise((r) => setTimeout(r, 5000));
        continue;
      }
      for (const update of updates) {
        this.offset = update.update_id + 1;
        try {
          await this.handle(update.message);
        } catch (e) {
          this.logger.error(
            'Telegram xabarini qayta ishlashda xato',
            (e as Error).stack,
          );
        }
      }
    }
  }

  private async handle(msg: any) {
    if (!msg || msg.chat?.type !== 'private' || !msg.from) return;
    const chatId = String(msg.chat.id);

    if (msg.contact) {
      // Faqat o'z raqami: boshqa odamning kontaktini yuborib bo'lmaydi
      if (String(msg.contact.user_id ?? '') !== String(msg.from.id)) {
        await this.sendMessage(
          chatId,
          "Iltimos, pastdagi tugma orqali faqat o'z raqamingizni yuboring.",
          this.shareKeyboard(),
        );
        return;
      }
      const phone = normalizeUzPhone(msg.contact.phone_number);
      if (!phone) {
        await this.sendMessage(
          chatId,
          "Hozircha faqat O'zbekiston raqamlari (+998) qabul qilinadi.",
        );
        return;
      }
      const contact: TelegramContact = {
        phone,
        chatId,
        userId: String(msg.from.id),
        username: msg.from.username ?? null,
        firstName: msg.from.first_name ?? null,
      };
      const reply = this.contactHandler
        ? await this.contactHandler(contact)
        : 'Raqamingiz qabul qilindi.';
      await this.sendMessage(chatId, reply, {
        reply_markup: { remove_keyboard: true },
      });
      for (const listener of this.linkedListeners) {
        await listener(contact).catch((e: Error) =>
          this.logger.error(`Kontakt tinglovchisi xatosi: ${e.message}`),
        );
      }
      return;
    }

    await this.sendMessage(
      chatId,
      'Assalomu alaykum! Mondi Cafe buyurtmalarini tasdiqlash boti.\n\nTelefon raqamingizni tasdiqlash uchun pastdagi «' +
        SHARE_BUTTON +
        '» tugmasini bosing. Tasdiqlash kodi shu yerga keladi.',
      this.shareKeyboard(),
    );
  }

  private shareKeyboard() {
    return {
      reply_markup: {
        keyboard: [[{ text: SHARE_BUTTON, request_contact: true }]],
        resize_keyboard: true,
        one_time_keyboard: true,
      },
    };
  }
}
