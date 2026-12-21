import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Transaction } from 'sequelize';
import { RealtimeService } from '../realtime/realtime.service';
import { TelegramService } from '../telegram/telegram.service';
import { DispatchStatus, OrderDispatch } from './models/order-dispatch.model';
import { OrderItem } from './models/order-item.model';
import { Order } from './models/order.model';
import { OrderStatus, PaymentStatus } from './order.constants';

const TICK_MS = 5000;
const REQUEST_TIMEOUT_MS = 10_000;
/** Javobsiz qolgan "sending" (masalan ilova qayta ishga tushgan) shuncha vaqtdan keyin qayta yuboriladi. */
const STUCK_MS = 60_000;
/** Har bir muvaffaqiyatsiz urinishdan keyingi kutish; ro'yxat tugasa — failed. */
const BACKOFF_MS = [10_000, 30_000, 60_000, 120_000, 300_000];

type SendResult =
  | { ok: true; externalId: string | null }
  | { ok: false; retry: boolean; error: string };

/**
 * Tasdiqlangan yetkazib berish buyurtmalarini Tez Yetkazga yuboradi.
 * Navbat bazada turadi: tarmoq uzilsa yoki ilova qayta ishga tushsa ham
 * buyurtma yo'qolmaydi. Ularning API si boshqacha bo'lsa, faqat `payload` va
 * `request` o'zgaradi.
 */
@Injectable()
export class DispatchService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger('TezYetkaz');
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @InjectModel(OrderDispatch) private readonly repo: typeof OrderDispatch,
    @InjectModel(Order) private readonly orders: typeof Order,
    private readonly realtime: RealtimeService,
    private readonly telegram: TelegramService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    if (!this.url('TEZ_YETKAZ_ORDER_URL')) {
      this.logger.warn(
        "TEZ_YETKAZ_ORDER_URL yo'q — buyurtmalar Tez Yetkazga yuborilmaydi",
      );
    }
    this.timer = setInterval(() => this.kick(), TICK_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Manzil faqat https (lokal sinovda localhost ham mumkin): mijoz ma'lumoti ochiq ketmasin. */
  private url(key: string, orderId?: number): string | null {
    const raw = (this.config.get<string>(key) ?? '').trim();
    if (!raw) return null;
    try {
      const u = new URL(raw.replace('{order_id}', String(orderId ?? 0)));
      const local = ['localhost', '127.0.0.1'].includes(u.hostname);
      if (u.protocol === 'https:' || (local && u.protocol === 'http:'))
        return u.toString();
    } catch {
      // pastda ogohlantiriladi
    }
    this.logger.error(`${key} noto'g'ri: https:// manzil bo'lishi kerak`);
    return null;
  }

  /** Buyurtmani navbatga qo'yadi (tasdiqlash yoki qayta yuborish). */
  async enqueue(orderId: number, transaction?: Transaction) {
    const fresh = {
      status: this.url('TEZ_YETKAZ_ORDER_URL')
        ? DispatchStatus.QUEUED
        : DispatchStatus.NOT_CONFIGURED,
      attempts: 0,
      next_attempt_at: new Date(),
      last_error: null,
    };
    const [row, created] = await this.repo.findOrCreate({
      where: { order_id: orderId },
      defaults: { order_id: orderId, ...fresh },
      transaction,
    });
    if (created) return;
    // Yuborilgan yoki ketayotgan buyurtma ikkinchi marta yuborilmaydi
    await this.repo.update(fresh, {
      where: {
        id: row.id,
        status: [DispatchStatus.FAILED, DispatchStatus.NOT_CONFIGURED],
      },
      transaction,
    });
  }

  /** Navbatni darhol ko'rib chiqadi (kutilmaydi). */
  kick() {
    void this.tick().catch((e) =>
      this.logger.error(`Navbat xatosi: ${(e as Error).message}`),
    );
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.repo.update(
        { status: DispatchStatus.QUEUED, next_attempt_at: new Date() },
        {
          where: {
            status: DispatchStatus.SENDING,
            updatedAt: { [Op.lt]: new Date(Date.now() - STUCK_MS) },
          },
        },
      );
      const due = await this.repo.findAll({
        where: {
          status: DispatchStatus.QUEUED,
          next_attempt_at: { [Op.lte]: new Date() },
        },
        order: [['id', 'ASC']],
        limit: 20,
      });
      await Promise.all(due.map((d) => this.process(d)));
    } finally {
      this.running = false;
    }
  }

  private async process(row: OrderDispatch) {
    const attempts = row.attempts + 1;
    const [claimed] = await this.repo.update(
      { status: DispatchStatus.SENDING, attempts },
      { where: { id: row.id, status: DispatchStatus.QUEUED } },
    );
    if (!claimed) return;
    // Pastdagi row.update() faqat o'zgargan maydonni yozadi — xotiradagi nusxa bazaga mos bo'lsin
    await row.reload();
    const order = await this.orders.findByPk(row.order_id, {
      include: [{ model: OrderItem }],
    });
    if (!order || order.status === OrderStatus.CANCELLED) {
      await row.update({ status: DispatchStatus.CANCELLED });
      return;
    }

    const url = this.url('TEZ_YETKAZ_ORDER_URL', order.id);
    const res: SendResult = url
      ? await this.request(url, this.payload(order), `mondi-${order.id}`)
      : { ok: false, retry: false, error: "TEZ_YETKAZ_ORDER_URL yo'q" };

    if (res.ok === true) {
      await row.update({
        status: DispatchStatus.SENT,
        sent_at: new Date(),
        last_error: null,
        external_id: res.externalId,
      });
      this.logger.log(`Buyurtma #${order.id} yuborildi (${attempts}-urinish)`);
      // So'rov ketayotganda kafe bekor qilgan bo'lishi mumkin
      await order.reload();
      if (order.status === OrderStatus.CANCELLED) {
        await this.cancel(order.id, order.cancel_reason);
      }
      this.realtime.order('order:updated', order, 'dispatch_sent');
      return;
    }

    const wait = res.retry ? BACKOFF_MS[attempts - 1] : undefined;
    await row.update({
      status: wait ? DispatchStatus.QUEUED : DispatchStatus.FAILED,
      next_attempt_at: wait ? new Date(Date.now() + wait) : null,
      last_error: res.error.slice(0, 255),
    });
    this.logger.warn(
      `Buyurtma #${order.id} yuborilmadi (${attempts}-urinish): ${res.error}`,
    );
    if (!wait) {
      this.realtime.order('order:updated', order, 'dispatch_failed');
      this.alert(
        `⚠️ Buyurtma №${order.id} Tez Yetkazga yuborilmadi: ${res.error}\nPaneldan qayta yuboring yoki Tez Yetkazga qo'ng'iroq qiling.`,
      );
    }
  }

  /** Buyurtma kafeda bekor qilindi: Tez Yetkazga xabar beramiz yoki xodimni ogohlantiramiz. */
  async cancel(orderId: number, reason: string | null) {
    const [dropped] = await this.repo.update(
      { status: DispatchStatus.CANCELLED },
      {
        where: {
          order_id: orderId,
          status: [
            DispatchStatus.QUEUED,
            DispatchStatus.FAILED,
            DispatchStatus.NOT_CONFIGURED,
          ],
          // Javobsiz qolgan urinish ularga yetib borgan bo'lishi mumkin
          attempts: 0,
        },
      },
    );
    if (dropped) return;
    const row = await this.repo.findOne({ where: { order_id: orderId } });
    // SENDING: so'rov tugagach `process` o'zi shu yerga qaytadi
    if (!row || row.status === DispatchStatus.SENDING) return;

    const url = this.url('TEZ_YETKAZ_CANCEL_URL', orderId);
    const res = url
      ? await this.request(
          url,
          { order_id: orderId, reason },
          `mondi-${orderId}-cancel`,
        )
      : null;
    const told = res?.ok === true;
    await row.update({
      cancel_state: told ? 'sent' : 'call_required',
      ...(row.status === DispatchStatus.SENT
        ? {}
        : { status: DispatchStatus.CANCELLED }),
    });
    if (!told) {
      this.alert(
        `⚠️ Buyurtma №${orderId} bekor qilindi, lekin u Tez Yetkazga yetib borgan bo'lishi mumkin. Ularga qo'ng'iroq qilib ayting.`,
      );
    }
  }

  /** Tez Yetkazga ketadigan ma'lumot. Hujjat: docs/TEZ_YETKAZ_API.md */
  private payload(order: Order) {
    const paid = order.payment_status === PaymentStatus.PAID;
    return {
      order_id: order.id,
      customer_name: order.customer_name,
      customer_phone: order.customer_phone,
      address: order.address,
      lat: order.lat,
      lng: order.lng,
      comment: order.comment,
      scheduled_at: order.scheduled_at,
      payment_method: order.payment_method,
      is_paid: paid,
      to_collect: paid ? 0 : order.total,
      items_total: order.items_total,
      delivery_fee: order.delivery_fee,
      total: order.total,
      items: order.items.map((i) => ({
        menu_id: i.menu_id,
        name: i.name,
        price: i.price,
        quantity: i.quantity,
      })),
      created_at: order.createdAt,
    };
  }

  private async request(
    url: string,
    body: unknown,
    idempotencyKey: string,
  ): Promise<SendResult> {
    const token = (
      this.config.get<string>('TEZ_YETKAZ_API_TOKEN') ?? ''
    ).trim();
    try {
      const res = await fetch(url, {
        method: 'POST',
        redirect: 'error',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Idempotency-Key': idempotencyKey,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        await res.body?.cancel();
        return {
          ok: false,
          retry: res.status >= 500 || [408, 425, 429].includes(res.status),
          error: `Tez Yetkaz javobi: HTTP ${res.status}`,
        };
      }
      // Buyurtma qabul qilindi; javob tanasi o'qilmasa ham bu xato emas
      const data = await res.json().catch(() => null);
      const id = data?.id;
      return {
        ok: true,
        externalId:
          typeof id === 'string' || typeof id === 'number'
            ? String(id).slice(0, 64)
            : null,
      };
    } catch (e) {
      return {
        ok: false,
        retry: true,
        error:
          (e as Error).name === 'TimeoutError'
            ? 'Tez Yetkaz javob bermadi (timeout)'
            : "Tez Yetkazga ulanib bo'lmadi",
      };
    }
  }

  private alert(text: string) {
    const chatId = (
      this.config.get<string>('TELEGRAM_ORDERS_CHAT_ID') ?? ''
    ).trim();
    if (!chatId || !this.telegram.enabled) return;
    void this.telegram
      .sendMessage(chatId, text)
      .catch((e) =>
        this.logger.warn(`Xabar yuborilmadi: ${(e as Error).message}`),
      );
  }
}
