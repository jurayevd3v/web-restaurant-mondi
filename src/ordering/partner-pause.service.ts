import {
  BadGatewayException,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Admin } from '../admin/models/admin.model';
import { staffStamp } from '../admin/staff-stamp';
import { AuthUser } from '../decorators/current-user.decorator';
import { TezYetkazClient } from '../orders/tez-yetkaz.client';
import { RealtimeService } from '../realtime/realtime.service';
import { OrderingState, PARTNER_CHANNEL } from './ordering.model';

const TICK_MS = 15_000;
const DEFAULT_REASON = 'Kafe vaqtincha buyurtma qabul qilmayapti';

export interface PauseChange {
  is_open: boolean;
  reopen_at?: string | null;
  message_uz?: string | null;
  message_ru?: string | null;
}

/**
 * Kafeni Tez Yetkazning o'zida pauza qilish: ularning ilovasidan ham buyurtma
 * tushmaydi. Ularda holatni o'qish yo'q, shuning uchun oxirgi qabul qilingan
 * buyruq saqlanadi. Vaqti kelganda pauzani biz ochamiz (ularda taymer yo'q).
 */
@Injectable()
export class PartnerPauseService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger('TezYetkaz');
  private timer?: NodeJS.Timeout;
  /** Buyruqlar navbat bilan ketadi: taymer va xodim bir-birini bosib ketmasin. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    @InjectModel(OrderingState) private readonly repo: typeof OrderingState,
    @InjectModel(Admin) private readonly admins: typeof Admin,
    private readonly client: TezYetkazClient,
    private readonly realtime: RealtimeService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      void this.reopenDue().catch((e) =>
        this.logger.error(`Pauzani ochish: ${(e as Error).message}`),
      );
    }, TICK_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private inQueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** Pauza qatori; ochiq yoki hali ishlatilmagan bo'lsa — null. */
  async paused(): Promise<OrderingState | null> {
    const row = await this.repo.findByPk(PARTNER_CHANNEL);
    return row && !row.is_open ? row : null;
  }

  async state() {
    const row = await this.repo.findByPk(PARTNER_CHANNEL);
    return {
      connected: this.client.enabled,
      // null — bu paneldan hali boshqarilmagan, Tez Yetkazdagi holat noma'lum
      is_open: row ? row.is_open : null,
      reopen_at: row?.reopen_at ?? null,
      message_uz: row?.message_uz ?? null,
      message_ru: row?.message_ru ?? null,
      updated_by: row?.updated_by ?? null,
      updated_at: (row?.get('updatedAt') as Date | undefined) ?? null,
    };
  }

  async save(change: PauseChange, user: AuthUser) {
    const updated_by = await staffStamp(this.admins, user);
    const { is_open } = change;
    await this.inQueue(async () => {
      const res = await this.client.setRestaurantOpen(
        is_open,
        change.message_uz ?? DEFAULT_REASON,
      );
      if (res.ok === false)
        throw new BadGatewayException({
          error: 'PartnerPauseFailed',
          message: `${res.error}. Holat o'zgarmadi, qayta urining yoki Tez Yetkazga qo'ng'iroq qiling.`,
        });
      await this.repo.upsert({
        channel: PARTNER_CHANNEL,
        is_open,
        reopen_at:
          is_open || !change.reopen_at ? null : new Date(change.reopen_at),
        message_uz: is_open ? null : change.message_uz ?? null,
        message_ru: is_open ? null : change.message_ru ?? null,
        updated_by,
      });
    });
    this.realtime.ordering();
    return this.state();
  }

  /** Muddati tugagan pauzani ochadi. Javob bo'lmasa, keyingi safar yana urinadi. */
  private reopenDue() {
    return this.inQueue(async () => {
      const row = await this.paused();
      if (!row?.reopen_at || row.reopen_at.getTime() > Date.now()) return;
      const res = await this.client.setRestaurantOpen(true);
      if (res.ok === false) {
        this.logger.error(`Pauza ochilmadi, qayta urinamiz: ${res.error}`);
        return;
      }
      await row.update({
        is_open: true,
        reopen_at: null,
        message_uz: null,
        message_ru: null,
      });
      this.logger.log('Tez Yetkazdagi pauza muddati tugadi, ochildi');
      this.realtime.ordering();
    });
  }
}
