import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { literal, Op } from 'sequelize';
import { normalizeUzPhone } from '../common/phone';
import { DispatchStatus, OrderDispatch } from './models/order-dispatch.model';
import { Order } from './models/order.model';
import { ACTIVE_STATUSES } from './order.constants';
import { OrdersService } from './orders.service';
import {
  fromExternalId,
  isTyStatus,
  numberOrNull,
  TezYetkazClient,
} from './tez-yetkaz.client';

const POLL_MS = 30_000;
/** Bir buyurtma shundan tez-tez so'ralmaydi. */
const RECHECK_MS = 55_000;
/** Limit 60 so'rov/daqiqa: tekshiruvga ko'pi bilan 20 tasi ketadi. */
const POLL_BATCH = 10;
/** Shundan eski tugallanmagan buyurtma so'ralmaydi. */
const MAX_AGE_MS = 24 * 60 * 60_000;

function parseCourier(raw: unknown) {
  const c = raw as { name?: unknown; phone?: unknown } | null;
  if (!c || typeof c !== 'object' || typeof c.name !== 'string') return null;
  const name = c.name.trim().slice(0, 100);
  if (!name) return null;
  const phone =
    typeof c.phone === 'string' || typeof c.phone === 'number'
      ? String(c.phone)
      : '';
  return {
    name,
    phone: normalizeUzPhone(phone) ?? (phone.trim().slice(0, 20) || null),
  };
}

/** Tez Yetkazdagi holatni olib keladi: webhook va zaxira sifatida vaqti-vaqti bilan GET. */
@Injectable()
export class TezYetkazSyncService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger('TezYetkaz');
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @InjectModel(OrderDispatch) private readonly repo: typeof OrderDispatch,
    private readonly client: TezYetkazClient,
    private readonly orders: OrdersService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      void this.poll().catch((e) =>
        this.logger.error(`Holat tekshiruvi: ${(e as Error).message}`),
      );
    }, POLL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Imzosi tekshirilgan webhook. Notanish hodisa turi xato emas. */
  async webhook(body: Record<string, unknown>) {
    if (body?.event !== 'order.status_changed') return { applied: false };
    const id = fromExternalId(body.external_id);
    if (!id) throw new NotFoundException('Buyurtma topilmadi');
    if (!isTyStatus(body.status))
      throw new BadRequestException("status noto'g'ri");
    const at = new Date(typeof body.at === 'string' ? body.at : NaN);
    return this.orders.applyPartnerState(id, {
      status: body.status,
      at: Number.isNaN(at.getTime()) ? new Date() : at,
      courier: parseCourier(body.courier),
      reason:
        typeof body.cancel_reason === 'string' ? body.cancel_reason : null,
      webhook: true,
    });
  }

  private async poll() {
    if (this.running || !this.client.enabled) return;
    this.running = true;
    try {
      const rows = await this.repo.findAll({
        where: {
          status: DispatchStatus.SENT,
          sent_at: { [Op.gt]: new Date(Date.now() - MAX_AGE_MS) },
          last_checked_at: {
            [Op.or]: [null, { [Op.lt]: new Date(Date.now() - RECHECK_MS) }],
          },
        },
        include: [
          {
            model: Order,
            attributes: ['id'],
            where: { status: ACTIVE_STATUSES },
          },
        ],
        order: [literal('"OrderDispatch"."last_checked_at" ASC NULLS FIRST')],
        limit: POLL_BATCH,
      });
      for (const row of rows) {
        if (!(await this.check(row))) break;
      }
    } finally {
      this.running = false;
    }
  }

  /** false — ular javob bermayapti yoki limit tugagan, qolganini keyingi safar. */
  private async check(row: OrderDispatch): Promise<boolean> {
    const res = await this.client.getOrder(row.order_id);
    if (res.ok === false) {
      this.logger.warn(`Buyurtma #${row.order_id} holati: ${res.error}`);
      if (!res.retry) await row.update({ last_checked_at: new Date() });
      return !res.retry;
    }
    if (!isTyStatus(res.data.status)) {
      await row.update({ last_checked_at: new Date() });
      return true;
    }
    const eta = numberOrNull(res.data.eta_min);
    try {
      await this.orders.applyPartnerState(row.order_id, {
        status: res.data.status,
        at: res.serverTime,
        courier: parseCourier(res.data.courier),
        eta_min: eta === null ? null : Math.round(eta),
        reason:
          typeof res.data.cancel_reason === 'string'
            ? res.data.cancel_reason
            : null,
        webhook: false,
      });
    } catch (e) {
      // Masalan, ayni paytda xodim holatni o'zgartirdi — keyingi tekshiruvda to'g'rilanadi
      this.logger.warn(
        `Buyurtma #${row.order_id} holati qo'yilmadi: ${(e as Error).message}`,
      );
    }
    return true;
  }
}
