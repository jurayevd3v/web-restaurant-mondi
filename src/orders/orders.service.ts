import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { randomBytes } from 'crypto';
import { col, fn, Op, QueryTypes, Transaction, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ADMIN, SUPER_ADMIN } from '../admin/admin-roles';
import { paginated, toPage } from '../common/pagination';
import { maskPhone } from '../common/phone';
import {
  distanceKm,
  isWithinWorkHours,
  parseFilterDate,
} from '../common/work-hours';
import { AuthCustomer } from '../customer/customer-auth.guard';
import { CustomerAddress } from '../customer/models/customer-address.model';
import { Customer } from '../customer/models/customer.model';
import { OtpService } from '../customer/otp.service';
import { AuthUser } from '../decorators/current-user.decorator';
import { Category } from '../category/models/category.model';
import { finalPrice } from '../menu/menu-price';
import { Menu } from '../menu/models/menu.model';
import { buildPayUrl, isProviderEnabled } from '../payments/payment-config';
import { OrderingService } from '../ordering/ordering.controller';
import { OrderingChannel } from '../ordering/ordering.model';
import { RealtimeService } from '../realtime/realtime.service';
import { TelegramService } from '../telegram/telegram.service';
import {
  CreateOrderDto,
  OrderItemDto,
  UpdateOrderDto,
  UpdateOrderStatusDto,
} from './dto/order.dto';
import { DispatchService } from './dispatch.service';
import { Quote, TezYetkazClient, TyStatus } from './tez-yetkaz.client';
import { DispatchStatus, OrderDispatch } from './models/order-dispatch.model';
import { OrderItem } from './models/order-item.model';
import { OrderStatusLog } from './models/order-status-log.model';
import { Order } from './models/order.model';
import {
  ACTIVE_STATUSES,
  DELIVERY_LABEL_UZ,
  nextStatuses,
  ONLINE_METHODS,
  ORDER_STATUSES,
  OrderSource,
  OrderStatus,
  OrderType,
  partnerNextStatuses,
  PAYMENT_METHODS,
  PaymentMethod,
  PaymentStatus,
  STATUS_LABEL_UZ,
} from './order.constants';

const STAFF_PAGE_SIZE = 20;
const MAX_ACTIVE_PER_CUSTOMER = 3;
const MAX_ORDER_TOTAL = 50_000_000;
const MIN_SCHEDULE_AHEAD_MS = 20 * 60_000;
/** Tez Yetkaz narxni bermay qolsa: ularning 7 km gacha bo'lgan narxi. */
const FALLBACK_DELIVERY_FEE = 15_000;
const MAX_SCHEDULE_AHEAD_MS = 7 * 24 * 60 * 60_000;

interface Actor {
  type: 'staff' | 'customer' | 'system' | 'payment' | 'partner';
  id?: number | null;
}

export interface PricedItem {
  menu_id: number | null;
  name: string;
  price: number;
  quantity: number;
}

const money = (n: number) => `${n.toLocaleString('ru-RU')} so'm`;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @InjectModel(Order) private readonly orders: typeof Order,
    @InjectModel(OrderItem) private readonly items: typeof OrderItem,
    @InjectModel(OrderStatusLog) private readonly logs: typeof OrderStatusLog,
    @InjectModel(OrderDispatch)
    private readonly dispatches: typeof OrderDispatch,
    @InjectModel(Menu) private readonly menus: typeof Menu,
    @InjectModel(Customer) private readonly customers: typeof Customer,
    @InjectModel(CustomerAddress)
    private readonly addresses: typeof CustomerAddress,
    private readonly sequelize: Sequelize,
    private readonly otp: OtpService,
    private readonly telegram: TelegramService,
    private readonly realtime: RealtimeService,
    private readonly dispatch: DispatchService,
    private readonly tezYetkaz: TezYetkazClient,
    private readonly ordering: OrderingService,
    private readonly config: ConfigService,
  ) {}

  // ======================= Yordamchi =======================

  private num(key: string, fallback: number): number {
    const v = Number(this.config.get(key));
    return Number.isFinite(v) &&
      this.config.get(key) !== '' &&
      this.config.get(key) != null
      ? v
      : fallback;
  }

  /** Savatdagi taomlarni menyu bilan solishtirib, serverdagi narx bo'yicha hisoblaydi. */
  async priceItems(
    input: OrderItemDto[],
    transaction?: Transaction,
  ): Promise<PricedItem[]> {
    const qty = new Map<number, number>();
    for (const it of input)
      qty.set(it.menu_id, (qty.get(it.menu_id) ?? 0) + it.quantity);
    const menus = await this.menus.findAll({
      where: { id: [...qty.keys()] },
      attributes: [
        'id',
        'name',
        'price',
        'discount',
        'is_available',
        'is_archived',
      ],
      include: [{ model: Category, attributes: ['id', 'is_archived'] }],
      transaction,
    });
    const byId = new Map(menus.map((m) => [m.id, m]));
    const result: PricedItem[] = [];
    for (const [menuId, quantity] of qty) {
      const menu = byId.get(menuId);
      if (!menu)
        throw new BadRequestException(
          `Taom topilmadi (id=${menuId}). Savatni yangilang.`,
        );
      if (!menu.is_available || menu.is_archived || menu.category?.is_archived)
        throw new BadRequestException(`«${menu.name}» hozircha mavjud emas`);
      const price = finalPrice(menu.price, menu.discount);
      if (price === null) {
        throw new BadRequestException(`«${menu.name}» narxi belgilanmagan`);
      }
      if (quantity > 50)
        throw new BadRequestException(
          `«${menu.name}» soni 50 tadan oshmasligi kerak`,
        );
      result.push({ menu_id: menu.id, name: menu.name, price, quantity });
    }
    return result;
  }

  private assertSchedule(dto: { scheduled_at?: string }): Date | null {
    const enforced = this.config.get('ORDER_HOURS_ENFORCED') !== 'false';
    const open = this.config.get<string>('WORK_OPEN');
    const close = this.config.get<string>('WORK_CLOSE');
    if (!dto.scheduled_at) {
      if (enforced && !isWithinWorkHours(new Date(), open, close)) {
        throw new BadRequestException(
          'Kafe hozir yopiq. Buyurtmani belgilangan vaqtga qoldirishingiz mumkin.',
        );
      }
      return null;
    }
    const at = new Date(dto.scheduled_at);
    const ahead = at.getTime() - Date.now();
    if (
      Number.isNaN(ahead) ||
      ahead < MIN_SCHEDULE_AHEAD_MS ||
      ahead > MAX_SCHEDULE_AHEAD_MS
    ) {
      throw new BadRequestException(
        'Belgilangan vaqt kamida 20 daqiqadan keyin va 7 kundan oshmasligi kerak',
      );
    }
    if (enforced && !isWithinWorkHours(at, open, close)) {
      throw new BadRequestException(
        'Belgilangan vaqt kafe ish vaqtiga to‘g‘ri kelmaydi',
      );
    }
    return at;
  }

  private assertDeliveryZone(lat: number, lng: number) {
    const cafeLat = this.num('CAFE_LAT', NaN);
    const cafeLng = this.num('CAFE_LNG', NaN);
    if (Number.isNaN(cafeLat) || Number.isNaN(cafeLng)) return;
    const maxKm = this.num('DELIVERY_MAX_KM', 20);
    if (distanceKm(cafeLat, cafeLng, lat, lng) > maxKm) {
      throw new BadRequestException(
        'Bu manzil yetkazib berish hududidan tashqarida',
      );
    }
  }

  /** Tez Yetkaz ulangan bo'lsa kuryer faqat naqd oladi — «kuryerga karta» usuli yo'q. */
  private assertDeliveryPayment(type: string, method: string) {
    if (
      type === OrderType.DELIVERY &&
      method === PaymentMethod.CARD_ON_DELIVERY &&
      this.tezYetkaz.enabled
    ) {
      throw new BadRequestException(
        "Yetkazib berishda kuryerga karta bilan to'lab bo'lmaydi. Naqd yoki onlayn to'lovni tanlang.",
      );
    }
  }

  /** Yetkazish haqini Tez Yetkaz belgilaydi; ulanmagan bo'lsa — DELIVERY_FEE. */
  private async deliveryQuote(
    lat: number,
    lng: number,
  ): Promise<Quote & { exact: boolean }> {
    const quote = await this.tezYetkaz.quote(lat, lng);
    if (quote) return { ...quote, exact: true };
    const fixed = Math.max(0, Math.trunc(this.num('DELIVERY_FEE', 0)));
    const enabled = this.tezYetkaz.enabled;
    return {
      distance_km: null,
      eta_min: null,
      delivery_fee: enabled ? fixed || FALLBACK_DELIVERY_FEE : fixed,
      exact: !enabled,
    };
  }

  /** Savatda ko'rsatish uchun yetkazish narxi va shu buyurtmada mumkin bo'lgan to'lov usullari. */
  async quoteForSite(lat: number, lng: number) {
    this.assertDeliveryZone(lat, lng);
    return {
      ...(await this.deliveryQuote(lat, lng)),
      payment_methods: Object.values(PaymentMethod).filter((m) =>
        ONLINE_METHODS.includes(m)
          ? isProviderEnabled(this.config, m)
          : m === PaymentMethod.CASH || !this.tezYetkaz.enabled,
      ),
    };
  }

  private async log(
    order: Order,
    actor: Actor,
    note?: string | null,
    transaction?: Transaction,
  ) {
    await this.logs.create(
      {
        order_id: order.id,
        status: order.status,
        actor_type: actor.type,
        actor_id: actor.id ?? null,
        note: note ?? null,
      },
      { transaction },
    );
  }

  // ======================= Yaratish =======================

  /**
   * Saytdan buyurtma: tizimga kirgan (telefoni tasdiqlangan) mijoz beradi.
   * `transaction` berilsa — bron bilan bitta tranzaksiyada yaratiladi.
   */
  async createFromSite(
    customer: AuthCustomer,
    dto: CreateOrderDto,
    opts: {
      transaction?: Transaction;
      reservationId?: number;
      skipSchedule?: boolean;
    } = {},
  ): Promise<Order> {
    const delivery = dto.type === OrderType.DELIVERY;
    // Bron bilan birga berilgan taomlar bronning o'zi bilan tekshirilgan
    if (!opts.reservationId)
      await this.ordering.assertOpen(dto.type as OrderingChannel);
    if (
      ONLINE_METHODS.includes(dto.payment_method) &&
      !isProviderEnabled(this.config, dto.payment_method)
    ) {
      throw new BadRequestException(
        "Bu to'lov usuli hozircha ulanmagan. Boshqa usulni tanlang.",
      );
    }
    this.assertDeliveryPayment(dto.type, dto.payment_method);
    const scheduledAt = opts.skipSchedule
      ? dto.scheduled_at
        ? new Date(dto.scheduled_at)
        : null
      : this.assertSchedule(dto);
    // Ism: so'rovda yoki profilda bo'lishi kerak
    const fullName = (dto.full_name ?? customer.full_name ?? '').trim();
    if (fullName.length < 2) {
      throw new BadRequestException('Ismingizni kiriting (full_name)');
    }
    // Manzil: saqlangan manzil (faqat o'ziniki) yoki so'rovdagi manzil
    let place: { address: string; lat: number; lng: number } | null = null;
    if (delivery) {
      if (dto.address_id !== undefined) {
        const saved = await this.addresses.findOne({
          where: { id: dto.address_id, customer_id: customer.id },
        });
        if (!saved) throw new BadRequestException('Saqlangan manzil topilmadi');
        place = { address: saved.address, lat: saved.lat, lng: saved.lng };
      } else {
        place = { address: dto.address.trim(), lat: dto.lat, lng: dto.lng };
      }
      this.assertDeliveryZone(place.lat, place.lng);
    }

    const active = await this.orders.count({
      where: { customer_id: customer.id, status: ACTIVE_STATUSES },
    });
    if (active >= MAX_ACTIVE_PER_CUSTOMER) {
      throw new HttpException(
        `Sizda ${active} ta tugallanmagan buyurtma bor. Ular yakunlangach yangi buyurtma bera olasiz.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const deliveryFee = place
      ? (await this.deliveryQuote(place.lat, place.lng)).delivery_fee
      : 0;

    const run = async (t: Transaction) => {
      const priced = await this.priceItems(dto.items, t);
      const itemsTotal = priced.reduce((s, i) => s + i.price * i.quantity, 0);
      const total = itemsTotal + deliveryFee;
      if (total > MAX_ORDER_TOTAL) {
        throw new BadRequestException(
          'Buyurtma summasi juda katta. Kafe bilan bog‘laning.',
        );
      }
      const order = await this.orders.create(
        {
          source: OrderSource.SITE,
          track_token: randomBytes(24).toString('hex'),
          customer_id: customer.id,
          type: dto.type,
          status: OrderStatus.PENDING,
          customer_name: fullName,
          customer_phone: customer.phone,
          address: place?.address ?? null,
          lat: place?.lat ?? null,
          lng: place?.lng ?? null,
          scheduled_at: scheduledAt,
          comment: dto.comment?.trim() || null,
          payment_method: dto.payment_method,
          items_total: itemsTotal,
          delivery_fee: deliveryFee,
          total,
          reservation_id: opts.reservationId ?? null,
        },
        { transaction: t },
      );
      await this.items.bulkCreate(
        priced.map((i) => ({ ...i, order_id: order.id })),
        { transaction: t },
      );
      await this.log(order, { type: 'customer', id: customer.id }, null, t);
      await this.customers.update(
        { full_name: fullName },
        { where: { id: customer.id }, transaction: t },
      );
      return order;
    };

    const order = opts.transaction
      ? await run(opts.transaction)
      : await this.sequelize.transaction(run);

    const notify = () => {
      this.logger.log(
        `Yangi buyurtma #${order.id} (${order.type}, ${order.total} so'm, ${maskPhone(order.customer_phone)})`,
      );
      // Onlayn to'lovli buyurtma to'langach xodimlarga xabar qilinadi
      this.otp.notifyCustomer(
        order.customer_phone,
        `Buyurtma №${order.id} qabul qilindi — ${money(order.total)}.\n\nAgar bu buyurtmani siz bermagan bo'lsangiz, saytdagi profilingizda «Barcha qurilmalardan chiqish» ni bosing va kafega qo'ng'iroq qiling.`,
      );
      if (!ONLINE_METHODS.includes(order.payment_method)) {
        void this.notifyStaff(order.id, 'Yangi buyurtma');
        this.realtime.order('order:new', order, 'created');
      } else {
        // To'lov kutilmoqda: ro'yxatda ko'rinadi, lekin ovozli signal to'langach beriladi
        this.realtime.order('order:updated', order, 'awaiting_payment');
      }
    };
    if (opts.transaction) opts.transaction.afterCommit(notify);
    else notify();
    return order;
  }

  // ======================= Ko'rinishlar =======================

  private itemsView(order: Order) {
    return (order.items ?? []).map((i) => ({
      menu_id: i.menu_id,
      name: i.name,
      price: i.price,
      quantity: i.quantity,
      sum: i.price * i.quantity,
    }));
  }

  /** Mijozga ko'rinadigan ma'lumot. */
  customerView(order: Order) {
    const online = ONLINE_METHODS.includes(order.payment_method);
    const payable =
      online &&
      order.payment_status === PaymentStatus.UNPAID &&
      order.status === OrderStatus.PENDING;
    return {
      id: order.id,
      track_token: order.track_token,
      type: order.type,
      status: order.status,
      status_label: STATUS_LABEL_UZ[order.status],
      items: this.itemsView(order),
      items_total: order.items_total,
      delivery_fee: order.delivery_fee,
      total: order.total,
      address: order.address,
      lat: order.lat,
      lng: order.lng,
      scheduled_at: order.scheduled_at,
      comment: order.comment,
      payment_method: order.payment_method,
      payment_status: order.payment_status,
      pay_url: payable ? buildPayUrl(this.config, order) : null,
      can_cancel:
        order.status === OrderStatus.PENDING &&
        order.payment_status === PaymentStatus.UNPAID,
      courier:
        ACTIVE_STATUSES.includes(order.status) && order.dispatch?.courier_name
          ? {
              name: order.dispatch.courier_name,
              phone: order.dispatch.courier_phone,
            }
          : null,
      delivery: order.dispatch?.partner_status
        ? {
            status: order.dispatch.partner_status,
            label: DELIVERY_LABEL_UZ[order.dispatch.partner_status],
            eta_min: ACTIVE_STATUSES.includes(order.status)
              ? order.dispatch.eta_min
              : null,
          }
        : null,
      cancel_reason: order.cancel_reason,
      createdAt: order.createdAt,
    };
  }

  private readonly staffInclude = [
    { model: OrderItem },
    {
      model: OrderDispatch,
      attributes: [
        'status',
        'attempts',
        'next_attempt_at',
        'sent_at',
        'last_error',
        'external_id',
        'cancel_state',
        'partner_status',
        'eta_min',
        'courier_name',
        'courier_phone',
        'last_callback_at',
      ],
    },
  ];

  // ======================= Mijoz =======================

  async myOrders(customer: AuthCustomer) {
    const orders = await this.orders.findAll({
      where: { customer_id: customer.id },
      include: this.staffInclude,
      order: [['id', 'DESC']],
      limit: 50,
    });
    return orders.map((o) => this.customerView(o));
  }

  async myOrder(id: number, customer: AuthCustomer) {
    const order = await this.orders.findOne({
      where: { id, customer_id: customer.id },
      include: this.staffInclude,
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    return this.customerView(order);
  }

  /** Buyurtma yaratilganda berilgan kalit bo'yicha holatni kuzatish (tokensiz). */
  async track(trackToken: string) {
    if (!/^[0-9a-f]{48}$/.test(trackToken))
      throw new NotFoundException('Buyurtma topilmadi');
    const order = await this.orders.findOne({
      where: { track_token: trackToken },
      include: this.staffInclude,
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    return this.customerView(order);
  }

  async cancelMine(id: number, customer: AuthCustomer, reason?: string) {
    const order = await this.orders.findOne({
      where: { id, customer_id: customer.id },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (
      order.status !== OrderStatus.PENDING ||
      order.payment_status !== PaymentStatus.UNPAID
    ) {
      throw new BadRequestException(
        'Buyurtma qabul qilingan — bekor qilish uchun kafega qo‘ng‘iroq qiling',
      );
    }
    await this.transition(
      order,
      OrderStatus.CANCELLED,
      { type: 'customer', id: customer.id },
      reason ?? 'Mijoz bekor qildi',
    );
    return this.myOrder(id, customer);
  }

  // ======================= Xodimlar =======================

  async list(query: {
    page?: string;
    status?: string;
    type?: string;
    source?: string;
    from?: string;
    to?: string;
    phone?: string;
  }) {
    const page = toPage(query.page);
    const where: WhereOptions = {};
    const statuses = (query.status ?? '')
      .split(',')
      .filter((s) => ORDER_STATUSES.includes(s as never));
    if (statuses.length) where['status'] = statuses;
    if (query.type && Object.values(OrderType).includes(query.type as never))
      where['type'] = query.type;
    if (query.source && /^[a-z_]{2,20}$/.test(query.source))
      where['source'] = query.source;
    const digits = (query.phone ?? '').replace(/\D/g, '').slice(0, 12);
    if (digits.length >= 4)
      where['customer_phone'] = { [Op.like]: `%${digits}%` };
    const range: Record<symbol, Date> = {};
    const from = parseFilterDate(query.from);
    const to = parseFilterDate(query.to, true);
    if (from) range[Op.gte] = from;
    if (to) range[Op.lt] = to;
    if (from || to) where['createdAt'] = range;

    const { rows, count } = await this.orders.findAndCountAll({
      where,
      include: this.staffInclude,
      distinct: true,
      order: [['id', 'DESC']],
      offset: (page - 1) * STAFF_PAGE_SIZE,
      limit: STAFF_PAGE_SIZE,
    });
    return {
      ...paginated(
        'Orders retrieved successfully',
        rows,
        page,
        count,
        {},
        STAFF_PAGE_SIZE,
      ),
      page_size: STAFF_PAGE_SIZE,
    };
  }

  /** Operator ekrani: tugallanmagan barcha buyurtmalar (tez-tez so'rab turish uchun yengil). */
  async active() {
    return this.orders.findAll({
      where: { status: ACTIVE_STATUSES },
      include: this.staffInclude,
      order: [['id', 'ASC']],
      limit: 200,
    });
  }

  async getForStaff(id: number) {
    const order = await this.orders.findByPk(id, {
      include: [...this.staffInclude, { model: OrderStatusLog }],
      order: [[{ model: OrderStatusLog, as: 'history' }, 'id', 'ASC']],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    return {
      ...order.toJSON(),
      allowed_statuses: nextStatuses(order.status, order.type),
    };
  }

  async setStatus(id: number, dto: UpdateOrderStatusDto, actor: AuthUser) {
    const order = await this.orders.findByPk(id);
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    await this.transition(
      order,
      dto.status,
      { type: 'staff', id: actor.id },
      dto.note,
    );
    return this.getForStaff(id);
  }

  async update(id: number, dto: UpdateOrderDto, actor: AuthUser) {
    const order = await this.orders.findByPk(id);
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (!ACTIVE_STATUSES.includes(order.status)) {
      throw new BadRequestException(
        "Yakunlangan buyurtmani o'zgartirib bo'lmaydi",
      );
    }
    // Tez Yetkaz kuryeri mijozdan qancha olishini yuborilgan summadan biladi
    const sent = await this.dispatches.findOne({ where: { order_id: id } });
    if (sent && sent.status !== DispatchStatus.NOT_CONFIGURED) {
      throw new BadRequestException(
        "Buyurtma Tez Yetkazga yuborilgan — summa va to'lov usulini o'zgartirib bo'lmaydi",
      );
    }
    const changes: Partial<Order> = {};
    const notes: string[] = [];

    if (
      dto.payment_method !== undefined &&
      dto.payment_method !== order.payment_method
    ) {
      if (order.payment_status !== PaymentStatus.UNPAID) {
        throw new BadRequestException(
          "To'langan buyurtmaning to'lov usulini o'zgartirib bo'lmaydi",
        );
      }
      this.assertDeliveryPayment(order.type, dto.payment_method);
      changes.payment_method = dto.payment_method;
      notes.push(`to'lov: ${order.payment_method} → ${dto.payment_method}`);
    }
    if (
      dto.delivery_fee !== undefined &&
      dto.delivery_fee !== order.delivery_fee
    ) {
      if (order.type !== OrderType.DELIVERY) {
        throw new BadRequestException(
          'Yetkazish narxi faqat yetkazib berish buyurtmasida',
        );
      }
      if (order.payment_status !== PaymentStatus.UNPAID) {
        throw new BadRequestException(
          "To'langan buyurtma summasini o'zgartirib bo'lmaydi",
        );
      }
      if (this.tezYetkaz.enabled) {
        throw new BadRequestException(
          'Yetkazish narxini Tez Yetkaz masofaga qarab belgilaydi',
        );
      }
      changes.delivery_fee = dto.delivery_fee;
      changes.total = order.items_total + dto.delivery_fee;
      notes.push(`yetkazish: ${order.delivery_fee} → ${dto.delivery_fee}`);
    }
    if (notes.length) {
      await order.update(changes);
      await this.log(order, { type: 'staff', id: actor.id }, notes.join('; '));
      this.realtime.order('order:updated', order, 'edited');
    }
    return this.getForStaff(id);
  }

  async stats(fromRaw?: string, toRaw?: string) {
    // Sana kelsa Toshkent vaqti bo'yicha butun kun: from=to=bugun — bugungi buyurtmalar
    const to = parseFilterDate(toRaw, true) ?? new Date();
    const from =
      parseFilterDate(fromRaw) ??
      new Date(to.getTime() - 30 * 24 * 60 * 60_000);
    const rows = (await this.orders.findAll({
      attributes: [
        'status',
        'type',
        'source',
        [fn('COUNT', col('id')), 'count'],
        [fn('SUM', col('total')), 'sum'],
      ],
      where: { createdAt: { [Op.gte]: from, [Op.lt]: to } },
      group: ['status', 'type', 'source'],
      raw: true,
    })) as unknown as {
      status: string;
      type: string;
      source: string;
      count: string;
      sum: string;
    }[];
    const delivered = rows.filter((r) => r.status === OrderStatus.DELIVERED);
    const moneyParts = await this.moneyStats(from, to);
    return {
      from,
      to,
      orders_total: rows.reduce((s, r) => s + Number(r.count), 0),
      delivered_count: delivered.reduce((s, r) => s + Number(r.count), 0),
      revenue: delivered.reduce((s, r) => s + Number(r.sum), 0),
      cancelled_count: rows
        .filter((r) => r.status === OrderStatus.CANCELLED)
        .reduce((s, r) => s + Number(r.count), 0),
      breakdown: rows.map((r) => ({
        ...r,
        count: Number(r.count),
        sum: Number(r.sum),
      })),
      ...moneyParts,
    };
  }

  /**
   * Yetkazilgan buyurtmalar puli: taom va yetkazish haqi alohida, to'lov turi bo'yicha.
   * `via_tez_yetkaz` — Tez Yetkaz kuryeri yetkazgan: naqd pul kafega emas, kuryerga tushgan.
   */
  private async moneyStats(from: Date, to: Date) {
    const rows = await this.sequelize.query<{
      payment_method: string;
      via: boolean;
      count: string;
      items: string;
      fee: string;
    }>(
      `SELECT o."payment_method",
              (o."type" = :delivery AND d."id" IS NOT NULL) AS "via",
              COUNT(*) AS "count",
              COALESCE(SUM(o."items_total"), 0) AS "items",
              COALESCE(SUM(o."delivery_fee"), 0) AS "fee"
         FROM "orders" o
         LEFT JOIN "order_dispatches" d
           ON d."order_id" = o."id" AND d."status" = :sent
          AND d."partner_status" IS DISTINCT FROM 'cancelled'
        WHERE o."status" = :delivered
          AND o."createdAt" >= :from AND o."createdAt" < :to
        GROUP BY 1, 2`,
      {
        type: QueryTypes.SELECT,
        replacements: {
          from,
          to,
          delivery: OrderType.DELIVERY,
          sent: DispatchStatus.SENT,
          delivered: OrderStatus.DELIVERED,
        },
      },
    );
    const refund = await this.orders.findAll({
      attributes: ['total'],
      where: {
        createdAt: { [Op.gte]: from, [Op.lt]: to },
        payment_status: PaymentStatus.REFUND_REQUIRED,
      },
    });
    const sum = (list: typeof rows) => {
      const items_revenue = list.reduce((n, r) => n + Number(r.items), 0);
      const delivery_fees = list.reduce((n, r) => n + Number(r.fee), 0);
      return {
        count: list.reduce((n, r) => n + Number(r.count), 0),
        items_revenue,
        delivery_fees,
        total: items_revenue + delivery_fees,
      };
    };
    const via = rows.filter((r) => r.via);
    const cash = sum(
      via.filter((r) => r.payment_method === PaymentMethod.CASH),
    );
    const prepaid = sum(
      via.filter((r) => r.payment_method !== PaymentMethod.CASH),
    );
    const { items_revenue, delivery_fees } = sum(rows);
    return {
      items_revenue,
      delivery_fees,
      payments: PAYMENT_METHODS.map((method) => {
        const list = rows.filter((r) => r.payment_method === method);
        return {
          method,
          ...sum(list),
          // Shundan qanchasi kafega emas, Tez Yetkaz kuryeriga berilgan
          held_by_courier:
            method === PaymentMethod.CASH
              ? sum(list.filter((r) => r.via)).total
              : 0,
        };
      }),
      tez_yetkaz: {
        cash,
        prepaid,
        they_owe: cash.items_revenue,
        we_owe: prepaid.delivery_fees,
        // Musbat — ular kafega beradi, manfiy — kafe ularga. Komissiya hisobga olinmagan
        balance: cash.items_revenue - prepaid.delivery_fees,
      },
      refund_required: {
        count: refund.length,
        total: refund.reduce((n, o) => n + o.total, 0),
      },
    };
  }

  // ======================= Holat o'tishi =======================

  /**
   * Yagona joy: barcha holat o'zgarishlari shu yerdan o'tadi (xodim,
   * mijoz, to'lov, hamkor). Bir vaqtdagi ikki so'rovdan faqat bittasi o'tadi.
   */
  async transition(
    order: Order,
    status: string,
    actor: Actor,
    note?: string | null,
  ) {
    const allowed =
      actor.type === 'partner'
        ? partnerNextStatuses(order.status)
        : nextStatuses(order.status, order.type);
    if (!allowed.includes(status)) {
      throw new BadRequestException(
        `«${STATUS_LABEL_UZ[order.status]}» holatidan «${STATUS_LABEL_UZ[status] ?? status}» ga o'tkazib bo'lmaydi. Mumkin: ${allowed.map((s) => STATUS_LABEL_UZ[s]).join(', ') || "yo'q"}`,
      );
    }
    if (
      status === OrderStatus.PREPARING &&
      ONLINE_METHODS.includes(order.payment_method) &&
      order.payment_status !== PaymentStatus.PAID
    ) {
      throw new BadRequestException(
        "Onlayn to'lov hali kelmagan. To'lovni kuting yoki to'lov usulini naqdga o'zgartiring.",
      );
    }

    if (status === OrderStatus.PREPARING)
      this.assertDeliveryPayment(order.type, order.payment_method);

    const changes: Partial<Order> = { status };
    if (status === OrderStatus.CANCELLED) {
      changes.cancel_reason = note?.trim() || null;
      if (
        order.payment_status === PaymentStatus.PAID &&
        order.source === OrderSource.SITE
      ) {
        changes.payment_status = PaymentStatus.REFUND_REQUIRED;
      }
    }
    if (
      status === OrderStatus.DELIVERED &&
      order.payment_status === PaymentStatus.UNPAID &&
      !ONLINE_METHODS.includes(order.payment_method)
    ) {
      changes.payment_status = PaymentStatus.PAID;
      changes.paid_at = new Date();
    }

    const previous = order.status;
    const confirmedDelivery =
      status === OrderStatus.PREPARING && order.type === OrderType.DELIVERY;
    // Holat va Tez Yetkaz navbati birga yoziladi: tasdiqlangan buyurtma yuborilmay qolmaydi
    await this.sequelize.transaction(async (t) => {
      const [updated] = await this.orders.update(changes, {
        where: { id: order.id, status: previous },
        transaction: t,
      });
      if (!updated)
        throw new ConflictException(
          "Buyurtma holati boshqa xodim tomonidan o'zgartirilgan. Sahifani yangilang.",
        );
      Object.assign(order, changes);
      await this.log(order, actor, note, t);
      if (confirmedDelivery) await this.dispatch.enqueue(order, t);
    });
    if (confirmedDelivery) this.dispatch.kick();
    this.logger.log(
      `Buyurtma #${order.id}: ${previous} → ${status} (${actor.type}:${actor.id ?? '-'})`,
    );

    if (order.source === OrderSource.SITE && actor.type !== 'customer') {
      this.otp.notifyCustomer(
        order.customer_phone,
        `Buyurtma №${order.id}: ${STATUS_LABEL_UZ[status]}` +
          (status === OrderStatus.CANCELLED && changes.cancel_reason
            ? `\nSabab: ${changes.cancel_reason}`
            : ''),
      );
    }
    if (status === OrderStatus.CANCELLED && actor.type === 'customer') {
      void this.notifyStaff(order.id, 'Mijoz buyurtmani bekor qildi');
    }
    if (status === OrderStatus.CANCELLED && actor.type === 'partner') {
      void this.notifyStaff(order.id, 'Tez Yetkaz buyurtmani bekor qildi');
    } else if (status === OrderStatus.CANCELLED) {
      this.cancelDispatch(order);
    }
    this.realtime.order(
      'order:updated',
      order,
      status !== OrderStatus.CANCELLED
        ? 'status'
        : actor.type === 'partner'
          ? 'partner_cancelled'
          : 'cancelled',
    );
  }

  // ======================= Tez Yetkaz =======================

  private cancelDispatch(order: Order) {
    void this.dispatch
      .cancel(order.id, order.cancel_reason)
      .catch((e) =>
        this.logger.error(
          `Tez Yetkazga bekor qilish xabari: ${(e as Error).message}`,
        ),
      );
  }

  /** Xodim yuborilmagan buyurtmani qayta yuboradi. */
  async redispatch(id: number, actor: AuthUser) {
    const order = await this.orders.findByPk(id, {
      include: [{ model: OrderDispatch }],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (
      order.type !== OrderType.DELIVERY ||
      ![OrderStatus.PREPARING, OrderStatus.READY].includes(
        order.status as never,
      )
    ) {
      throw new BadRequestException(
        'Faqat tasdiqlangan va hali jo‘natilmagan yetkazib berish buyurtmasi yuboriladi',
      );
    }
    const resendable: string[] = [
      DispatchStatus.FAILED,
      DispatchStatus.NOT_CONFIGURED,
    ];
    if (order.dispatch && !resendable.includes(order.dispatch.status)) {
      throw new ConflictException(
        order.dispatch.status === DispatchStatus.SENT
          ? 'Buyurtma allaqachon Tez Yetkazga yuborilgan'
          : 'Buyurtma yuborilmoqda',
      );
    }
    this.assertDeliveryPayment(order.type, order.payment_method);
    await this.dispatch.enqueue(order);
    await this.log(
      order,
      { type: 'staff', id: actor.id },
      'Tez Yetkazga qayta yuborildi',
    );
    this.dispatch.kick();
    return this.getForStaff(id);
  }

  /**
   * Tez Yetkazdagi holat (webhook yoki GET). Takror va eskirgan xabar xato emas.
   * `new` va `assigned` buyurtma holatini o'zgartirmaydi — faqat kuryer ma'lumotini.
   */
  async applyPartnerState(
    id: number,
    state: {
      status: TyStatus;
      at: Date;
      courier: { name: string; phone: string | null } | null;
      eta_min?: number | null;
      reason?: string | null;
      webhook: boolean;
    },
  ) {
    const order = await this.orders.findByPk(id, {
      include: [{ model: OrderDispatch }],
    });
    const row = order?.dispatch;
    // Faqat ularga yuborilgan (yoki yuborishga urinilgan) buyurtma
    if (!row?.attempts) throw new NotFoundException('Buyurtma topilmadi');
    const seen = state.webhook
      ? { last_callback_at: new Date() }
      : { last_checked_at: new Date() };
    if (row.partner_event_at && state.at < row.partner_event_at) {
      await row.update(seen);
      return { order_id: order.id, status: order.status, applied: false };
    }

    const target = {
      onway: OrderStatus.ON_THE_WAY,
      delivered: OrderStatus.DELIVERED,
      cancelled: OrderStatus.CANCELLED,
    }[state.status as string];
    // Kuryer yo'lda almashtirildi. Xodim qo'lda qo'ygan «yo'lda» bunga kirmaydi
    const reverted =
      !target &&
      order.status === OrderStatus.ON_THE_WAY &&
      row.partner_status === 'onway';
    const next = reverted ? OrderStatus.READY : target;
    const applied =
      !!next &&
      next !== order.status &&
      partnerNextStatuses(order.status).includes(next);
    if (applied) {
      await this.transition(
        order,
        next,
        { type: 'partner' },
        next === OrderStatus.CANCELLED
          ? (state.reason?.trim() || 'Tez Yetkaz bekor qildi').slice(0, 255)
          : reverted
            ? 'Kuryer almashtirilmoqda'
            : null,
      );
    }

    const changed =
      row.partner_status !== state.status ||
      row.courier_name !== (state.courier?.name ?? null) ||
      row.courier_phone !== (state.courier?.phone ?? null);
    await row.update({
      ...seen,
      partner_status: state.status,
      partner_event_at: state.at,
      courier_name: state.courier?.name ?? null,
      courier_phone: state.courier?.phone ?? null,
      ...(state.eta_min !== undefined
        ? { eta_min: state.eta_min }
        : changed
          ? { eta_min: null }
          : {}),
    });
    if (changed) this.realtime.order('order:updated', order, 'courier');
    return { order_id: order.id, status: order.status, applied };
  }

  // ======================= To'lov =======================

  /** Onlayn to'lov qabul qilish mumkinmi (provayder callback'lari uchun). */
  isPayable(order: Order, provider: string): boolean {
    return (
      order.source === OrderSource.SITE &&
      order.payment_method === provider &&
      order.payment_status === PaymentStatus.UNPAID &&
      order.status === OrderStatus.PENDING
    );
  }

  findById(id: number, transaction?: Transaction) {
    return this.orders.findByPk(id, {
      transaction,
      lock: transaction ? transaction.LOCK.UPDATE : undefined,
    });
  }

  async markPaid(orderId: number, provider: string, transaction?: Transaction) {
    const order = await this.orders.findByPk(orderId, { transaction });
    if (!order) return;
    await order.update(
      { payment_status: PaymentStatus.PAID, paid_at: new Date() },
      { transaction },
    );
    await this.log(
      order,
      { type: 'payment' },
      `${provider}: to'landi`,
      transaction,
    );
    const after = () => {
      this.logger.log(`Buyurtma #${order.id} to'landi (${provider})`);
      void this.notifyStaff(
        order.id,
        `Yangi buyurtma — to'langan (${provider})`,
      );
      // To'lov keldi — endi operator uchun bu "yangi buyurtma" (ovozli signal)
      this.realtime.order('order:new', order, 'paid');
      this.otp.notifyCustomer(
        order.customer_phone,
        `Buyurtma №${order.id}: to'lov qabul qilindi ✅`,
      );
    };
    if (transaction) transaction.afterCommit(after);
    else after();
  }

  /** Provayder to'lovni qaytardi: buyurtma hali topshirilmagan bo'lsa bekor qilinadi. */
  async markRefunded(
    orderId: number,
    provider: string,
    transaction?: Transaction,
  ): Promise<boolean> {
    const order = await this.orders.findByPk(orderId, { transaction });
    if (!order) return true;
    if (order.status === OrderStatus.DELIVERED) return false;
    const changes: Partial<Order> = { payment_status: PaymentStatus.REFUNDED };
    if (order.status !== OrderStatus.CANCELLED) {
      changes.status = OrderStatus.CANCELLED;
      changes.cancel_reason = `${provider}: to'lov qaytarildi`;
    }
    await order.update(changes, { transaction });
    await this.log(
      order,
      { type: 'payment' },
      `${provider}: to'lov qaytarildi`,
      transaction,
    );
    const after = () => {
      void this.notifyStaff(
        order.id,
        `To'lov qaytarildi (${provider}) — buyurtma bekor qilindi`,
      );
      if (changes.status) this.cancelDispatch(order);
      this.realtime.order('order:updated', order, 'cancelled');
    };
    if (transaction) transaction.afterCommit(after);
    else after();
    return true;
  }

  // ======================= Xabarlar =======================

  /** Xodimlar Telegram guruhiga xabar (TELEGRAM_ORDERS_CHAT_ID). Kutilmaydi, xato bo'lsa jim. */
  private async notifyStaff(orderId: number, title: string) {
    const chatId = (
      this.config.get<string>('TELEGRAM_ORDERS_CHAT_ID') ?? ''
    ).trim();
    if (!chatId || !this.telegram.enabled) return;
    try {
      const order = await this.orders.findByPk(orderId, {
        include: [{ model: OrderItem }],
      });
      if (!order) return;
      const type = {
        delivery: 'Yetkazib berish',
        pickup: 'Olib ketish',
        dine_in: 'Kafeda',
      }[order.type];
      const lines = [
        `🧾 ${title} №${order.id}`,
        `${type} · ${STATUS_LABEL_UZ[order.status]}`,
        ...order.items.map(
          (i) => `• ${i.name} × ${i.quantity} — ${money(i.price * i.quantity)}`,
        ),
        order.delivery_fee ? `Yetkazish: ${money(order.delivery_fee)}` : null,
        `Jami: ${money(order.total)} (${order.payment_method}, ${order.payment_status})`,
        `👤 ${order.customer_name}, ${order.customer_phone}`,
        order.address ? `📍 ${order.address}` : null,
        order.lat != null
          ? `https://maps.google.com/?q=${order.lat},${order.lng}`
          : null,
        order.scheduled_at ? `🕒 ${order.scheduled_at.toISOString()}` : null,
        order.comment ? `💬 ${order.comment}` : null,
      ].filter(Boolean);
      await this.telegram.sendMessage(chatId, lines.join('\n'));
    } catch (e) {
      this.logger.warn(`Xodimlarga xabar yuborilmadi: ${(e as Error).message}`);
    }
  }

  /** Rol bo'yicha: bu xodim barcha buyurtmalarni boshqara oladimi (hisobot uchun). */
  static isManager(role: string) {
    return role === ADMIN || role === SUPER_ADMIN;
  }
}
