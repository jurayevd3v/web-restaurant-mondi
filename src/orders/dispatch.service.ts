import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Transaction } from 'sequelize';
import { formatTashkent } from '../common/work-hours';
import { OtpService } from '../customer/otp.service';
import { RealtimeService } from '../realtime/realtime.service';
import { TelegramService } from '../telegram/telegram.service';
import { DispatchStatus, OrderDispatch } from './models/order-dispatch.model';
import { OrderItem } from './models/order-item.model';
import { OrderStatusLog } from './models/order-status-log.model';
import { Order } from './models/order.model';
import {
  ONLINE_METHODS,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from './order.constants';
import {
  ApiResult,
  isTyStatus,
  numberOrNull,
  TezYetkazClient,
  toExternalId,
} from './tez-yetkaz.client';

const TICK_MS = 5000;
/** Javobsiz qolgan "sending" (masalan ilova qayta ishga tushgan) shuncha vaqtdan keyin qayta yuboriladi. */
const STUCK_MS = 60_000;
/** Har bir muvaffaqiyatsiz urinishdan keyingi kutish; ro'yxat tugasa — failed. */
const BACKOFF_MS = [10_000, 30_000, 60_000, 120_000, 300_000];

/** Ularda belgilangan vaqt maydoni yo'q: bunday buyurtma vaqtidan shuncha daqiqa oldin yuboriladi. */
const DEFAULT_LEAD_MIN = 45;
const NAME_MAX = 200;
const ADDRESS_MAX = 400;
const NOTE_MAX = 500;

const TY_METHOD: Record<string, string> = {
  [PaymentMethod.CASH]: 'Naqd',
  [PaymentMethod.PAYME]: 'Payme',
  [PaymentMethod.CLICK]: 'Click',
};

/**
 * Tasdiqlangan yetkazib berish buyurtmalarini Tez Yetkazga yuboradi.
 * Navbat bazada turadi: tarmoq uzilsa yoki ilova qayta ishga tushsa ham
 * buyurtma yo'qolmaydi. Takror yuborish xavfsiz: ular `external_id` bo'yicha
 * ikkinchi buyurtma yaratmaydi.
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
    @InjectModel(OrderStatusLog) private readonly logs: typeof OrderStatusLog,
    private readonly client: TezYetkazClient,
    private readonly otp: OtpService,
    private readonly realtime: RealtimeService,
    private readonly telegram: TelegramService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    if (!this.client.enabled) {
      this.logger.warn(
        "TEZ_YETKAZ_BASE_URL yoki TEZ_YETKAZ_API_KEY yo'q — buyurtmalar Tez Yetkazga yuborilmaydi",
      );
    }
    this.timer = setInterval(() => this.kick(), TICK_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Belgilangan vaqtli buyurtma kuryer vaqtida kelishi uchun ushlab turiladi. */
  private sendAt(order: Order): Date {
    const now = new Date();
    if (!order.scheduled_at) return now;
    const raw = Number(this.config.get('TEZ_YETKAZ_LEAD_MIN') || NaN);
    const lead = raw >= 0 ? raw : DEFAULT_LEAD_MIN;
    const at = new Date(order.scheduled_at.getTime() - lead * 60_000);
    return at > now ? at : now;
  }

  /** Buyurtmani navbatga qo'yadi (tasdiqlash yoki qayta yuborish). */
  async enqueue(order: Order, transaction?: Transaction) {
    const orderId = order.id;
    const fresh = {
      status: this.client.enabled
        ? DispatchStatus.QUEUED
        : DispatchStatus.NOT_CONFIGURED,
      attempts: 0,
      next_attempt_at: this.sendAt(order),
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

    const res = await this.send(order);

    if (res.ok === true) {
      const id = res.data.id;
      await row.update({
        status: DispatchStatus.SENT,
        sent_at: new Date(),
        last_error: null,
        external_id:
          typeof id === 'string' || typeof id === 'number'
            ? String(id).slice(0, 64)
            : null,
      });
      // Webhook javobdan oldin kelgan bo'lishi mumkin — uni bosib ketmaymiz
      if (isTyStatus(res.data.status)) {
        await this.repo.update(
          { partner_status: res.data.status, partner_event_at: res.serverTime },
          { where: { id: row.id, partner_status: null } },
        );
      }
      this.logger.log(`Buyurtma #${order.id} yuborildi (${attempts}-urinish)`);
      // So'rov ketayotganda kafe bekor qilgan bo'lishi mumkin
      await order.reload();
      if (order.status === OrderStatus.CANCELLED) {
        await this.cancel(order.id, order.cancel_reason);
      } else {
        await this.syncFee(order, numberOrNull(res.data.delivery_fee));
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

    // Ular tomonidan bekor qilingan buyurtma uchun xabar kerak emas
    if (row.partner_status === 'cancelled') return;
    const res = await this.client.cancelOrder(
      orderId,
      (reason?.trim() || 'Kafe bekor qildi').slice(0, 255),
    );
    // 404 — buyurtma ularga umuman yetib bormagan, demak bekor qilinadigan narsa yo'q
    const told = res.ok === true || res.status === 404;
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

  /** `POST /orders`. Hujjat: docs/TEZ_YETKAZ_API.md */
  private async send(order: Order): Promise<ApiResult> {
    const reject = (error: string): ApiResult => ({
      ok: false,
      status: null,
      retry: false,
      error,
    });
    const method = TY_METHOD[order.payment_method];
    if (!method)
      return reject(
        "Tez Yetkaz kuryeri karta qabul qilmaydi — to'lov naqd bo'lishi kerak",
      );
    // Yolg'on `paid` — kuryer pulsiz beradi; to'lanmagan onlayn buyurtma yuborilmaydi
    if (
      ONLINE_METHODS.includes(order.payment_method) &&
      order.payment_status !== PaymentStatus.PAID
    )
      return reject("Onlayn to'lov hali kelmagan");

    const address = order.address ?? '';
    const note = [
      order.scheduled_at
        ? `Yetkazish vaqti: ${formatTashkent(order.scheduled_at)}`
        : null,
      address.length > ADDRESS_MAX
        ? `Manzil davomi: ${address.slice(ADDRESS_MAX)}`
        : null,
      order.comment,
    ]
      .filter(Boolean)
      .join('. ')
      .slice(0, NOTE_MAX);
    return this.client.createOrder({
      external_id: toExternalId(order.id),
      customer: {
        name: order.customer_name.slice(0, NAME_MAX),
        phone: order.customer_phone,
      },
      address: {
        text: address.slice(0, ADDRESS_MAX),
        ...(order.lat != null && order.lng != null
          ? { lat: order.lat, lng: order.lng }
          : {}),
      },
      items: order.items.map((i) => ({
        name: i.name.slice(0, NAME_MAX),
        qty: i.quantity,
        price: i.price,
      })),
      // Naqdda holat yuborilmaydi: pulni kuryer oladi
      payment: ONLINE_METHODS.includes(order.payment_method)
        ? { method, status: 'paid' }
        : { method },
      // Koordinata bo'lsa ular o'zi hisoblaydi va buni e'tiborsiz qoldiradi
      delivery_fee: order.delivery_fee,
      ...(note ? { note } : {}),
    });
  }

  /**
   * Yetkazish haqini Tez Yetkaz belgilaydi va kuryer mijozdan shu summani oladi.
   * Bizdagi narx farq qilsa: to'lanmagan buyurtmada tuzatamiz, to'langanida faqat ogohlantiramiz.
   */
  private async syncFee(order: Order, fee: number | null) {
    if (fee === null || Math.round(fee) === order.delivery_fee) return;
    const next = Math.round(fee);
    const text = `yetkazish (Tez Yetkaz hisobi): ${order.delivery_fee} → ${next}`;
    const unpaid = order.payment_status === PaymentStatus.UNPAID;
    if (unpaid) {
      await order.update({
        delivery_fee: next,
        total: order.items_total + next,
      });
      this.otp.notifyCustomer(
        order.customer_phone,
        `Buyurtma №${order.id}: yetkazish narxi ${next} so'm. Jami to'lov: ${order.total} so'm.`,
      );
    }
    await this.logs.create({
      order_id: order.id,
      status: order.status,
      actor_type: 'partner',
      actor_id: null,
      note: unpaid ? text : `${text} — buyurtma to'langan, summa o'zgarmadi`,
    });
    this.alert(
      `ℹ️ Buyurtma №${order.id}: ${text}${unpaid ? '' : ". Buyurtma oldindan to'langan, farq kafe hisobidan"}`,
    );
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
