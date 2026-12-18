import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { randomBytes } from 'crypto';
import { col, fn, Op, Transaction, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ADMIN, COURIER, SUPER_ADMIN } from '../admin/admin-roles';
import { Admin } from '../admin/models/admin.model';
import { paginated, toPage } from '../common/pagination';
import { maskPhone } from '../common/phone';
import { distanceKm, isWithinWorkHours } from '../common/work-hours';
import { AuthCustomer } from '../customer/customer-auth.guard';
import { CustomerAddress } from '../customer/models/customer-address.model';
import { Customer } from '../customer/models/customer.model';
import { OtpService } from '../customer/otp.service';
import { AuthUser } from '../decorators/current-user.decorator';
import { Menu } from '../menu/models/menu.model';
import { buildPayUrl, isProviderEnabled } from '../payments/payment-config';
import { RealtimeService } from '../realtime/realtime.service';
import { TelegramService } from '../telegram/telegram.service';
import {
  CreateOrderDto,
  OrderItemDto,
  UpdateOrderDto,
  UpdateOrderStatusDto,
} from './dto/order.dto';
import { OrderItem } from './models/order-item.model';
import { OrderStatusLog } from './models/order-status-log.model';
import { Order } from './models/order.model';
import {
  ACTIVE_STATUSES,
  nextStatuses,
  ONLINE_METHODS,
  ORDER_STATUSES,
  OrderSource,
  OrderStatus,
  OrderType,
  PaymentStatus,
  STATUS_LABEL_UZ,
} from './order.constants';

const STAFF_PAGE_SIZE = 20;
const MAX_ACTIVE_PER_CUSTOMER = 3;
const MAX_ORDER_TOTAL = 50_000_000;
const MIN_SCHEDULE_AHEAD_MS = 20 * 60_000;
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
    @InjectModel(Menu) private readonly menus: typeof Menu,
    @InjectModel(Admin) private readonly staff: typeof Admin,
    @InjectModel(Customer) private readonly customers: typeof Customer,
    @InjectModel(CustomerAddress)
    private readonly addresses: typeof CustomerAddress,
    private readonly sequelize: Sequelize,
    private readonly otp: OtpService,
    private readonly telegram: TelegramService,
    private readonly realtime: RealtimeService,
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
      attributes: ['id', 'name', 'price', 'is_available'],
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
      if (!menu.is_available)
        throw new BadRequestException(`«${menu.name}» hozircha mavjud emas`);
      const price = Number(String(menu.price).replace(/\s/g, ''));
      if (!Number.isInteger(price) || price <= 0) {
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
    if (
      ONLINE_METHODS.includes(dto.payment_method) &&
      !isProviderEnabled(this.config, dto.payment_method)
    ) {
      throw new BadRequestException(
        "Bu to'lov usuli hozircha ulanmagan. Boshqa usulni tanlang.",
      );
    }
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

    const run = async (t: Transaction) => {
      const priced = await this.priceItems(dto.items, t);
      const itemsTotal = priced.reduce((s, i) => s + i.price * i.quantity, 0);
      const deliveryFee = delivery
        ? Math.max(0, Math.trunc(this.num('DELIVERY_FEE', 0)))
        : 0;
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

  /** Hamkor (Tez Yetkaz) dan kelgan buyurtma. `external_id` takrorlansa — o'sha buyurtma qaytadi. */
  async createFromPartner(
    source: string,
    dto: {
      external_id: string;
      customer_name: string;
      customer_phone: string;
      address: string;
      lat?: number;
      lng?: number;
      comment?: string;
      payment_method: string;
      is_paid: boolean;
      delivery_fee?: number;
      items: {
        menu_id?: number;
        name?: string;
        price?: number;
        quantity: number;
      }[];
    },
  ): Promise<{ order: Order; created: boolean }> {
    const existing = await this.orders.findOne({
      where: { source, external_id: dto.external_id },
    });
    if (existing) return { order: existing, created: false };

    // menu_id berilgan satrlar bizning narxda; nomi bilan kelganlari hamkor narxida
    const withMenu = dto.items.filter((i) => i.menu_id);
    const priced: PricedItem[] = withMenu.length
      ? await this.priceItems(
          withMenu.map((i) => ({ menu_id: i.menu_id, quantity: i.quantity })),
        )
      : [];
    for (const i of dto.items.filter((x) => !x.menu_id)) {
      priced.push({
        menu_id: null,
        name: i.name,
        price: i.price,
        quantity: i.quantity,
      });
    }
    const itemsTotal = priced.reduce((s, i) => s + i.price * i.quantity, 0);
    const deliveryFee = dto.delivery_fee ?? 0;
    if (itemsTotal + deliveryFee > MAX_ORDER_TOTAL) {
      throw new BadRequestException('Buyurtma summasi juda katta');
    }

    try {
      const order = await this.sequelize.transaction(async (t) => {
        const o = await this.orders.create(
          {
            source,
            external_id: dto.external_id,
            track_token: randomBytes(24).toString('hex'),
            type: OrderType.DELIVERY,
            status: OrderStatus.PENDING,
            customer_name: dto.customer_name,
            customer_phone: dto.customer_phone,
            address: dto.address,
            lat: dto.lat ?? null,
            lng: dto.lng ?? null,
            comment: dto.comment ?? null,
            payment_method: dto.payment_method,
            payment_status: dto.is_paid
              ? PaymentStatus.PAID
              : PaymentStatus.UNPAID,
            paid_at: dto.is_paid ? new Date() : null,
            items_total: itemsTotal,
            delivery_fee: deliveryFee,
            total: itemsTotal + deliveryFee,
          },
          { transaction: t },
        );
        await this.items.bulkCreate(
          priced.map((i) => ({ ...i, order_id: o.id })),
          { transaction: t },
        );
        await this.log(o, { type: 'partner' }, source, t);
        return o;
      });
      this.logger.log(
        `Hamkor buyurtmasi #${order.id} (${source}, ext=${dto.external_id})`,
      );
      void this.notifyStaff(order.id, `Yangi buyurtma (${source})`);
      this.realtime.order('order:new', order, 'created');
      return { order, created: true };
    } catch (e) {
      // Bir vaqtda kelgan ikki bir xil so'rov: unique indeks ikkinchisini to'xtatadi
      if ((e as Error).name === 'SequelizeUniqueConstraintError') {
        const again = await this.orders.findOne({
          where: { source, external_id: dto.external_id },
        });
        if (again) return { order: again, created: false };
      }
      throw e;
    }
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
        order.status === OrderStatus.ON_THE_WAY && order.courier
          ? { name: order.courier.name, phone: order.courier.phone }
          : null,
      cancel_reason: order.cancel_reason,
      createdAt: order.createdAt,
    };
  }

  /** Kuryerga faqat yetkazish uchun kerakli ma'lumot. */
  private courierView(order: Order) {
    return {
      id: order.id,
      status: order.status,
      status_label: STATUS_LABEL_UZ[order.status],
      customer_name: order.customer_name,
      customer_phone: order.customer_phone,
      address: order.address,
      lat: order.lat,
      lng: order.lng,
      comment: order.comment,
      scheduled_at: order.scheduled_at,
      items: this.itemsView(order),
      total: order.total,
      payment_method: order.payment_method,
      payment_status: order.payment_status,
      /** Kuryer mijozdan olishi kerak bo'lgan summa. */
      to_collect: order.payment_status === PaymentStatus.PAID ? 0 : order.total,
      courier_id: order.courier_id,
      createdAt: order.createdAt,
    };
  }

  private readonly staffInclude = [
    { model: OrderItem },
    { model: Admin, attributes: ['id', 'name', 'phone'] },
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
    const from = query.from ? new Date(query.from) : null;
    const to = query.to ? new Date(query.to) : null;
    if (from && !Number.isNaN(from.getTime())) range[Op.gte] = from;
    if (to && !Number.isNaN(to.getTime())) range[Op.lt] = to;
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
      ...paginated('Orders retrieved successfully', rows, page, count),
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
      changes.delivery_fee = dto.delivery_fee;
      changes.total = order.items_total + dto.delivery_fee;
      notes.push(`yetkazish: ${order.delivery_fee} → ${dto.delivery_fee}`);
    }
    if (dto.courier_id !== undefined && dto.courier_id !== order.courier_id) {
      if (order.type !== OrderType.DELIVERY) {
        throw new BadRequestException(
          'Kuryer faqat yetkazib berish buyurtmasiga biriktiriladi',
        );
      }
      if (dto.courier_id !== null) {
        const courier = await this.staff.findOne({
          where: { id: dto.courier_id, role: COURIER, is_active: true },
        });
        if (!courier) throw new BadRequestException('Faol kuryer topilmadi');
      }
      changes.courier_id = dto.courier_id;
      notes.push(
        `kuryer: ${order.courier_id ?? '-'} → ${dto.courier_id ?? '-'}`,
      );
    }
    if (notes.length) {
      const previousCourierId = order.courier_id;
      await order.update(changes);
      await this.log(order, { type: 'staff', id: actor.id }, notes.join('; '));
      this.realtime.order(
        'order:updated',
        order,
        changes.courier_id !== undefined ? 'assigned' : 'edited',
        changes.courier_id !== undefined ? previousCourierId : undefined,
      );
    }
    return this.getForStaff(id);
  }

  async stats(fromRaw?: string, toRaw?: string) {
    const to =
      toRaw && !Number.isNaN(new Date(toRaw).getTime())
        ? new Date(toRaw)
        : new Date();
    const from =
      fromRaw && !Number.isNaN(new Date(fromRaw).getTime())
        ? new Date(fromRaw)
        : new Date(to.getTime() - 30 * 24 * 60 * 60_000);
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
    };
  }

  // ======================= Kuryer =======================

  /** Kuryerning o'z buyurtmalari va hali hech kim olmagan tayyor buyurtmalar. */
  async courierBoard(actor: AuthUser) {
    const [mine, available] = await Promise.all([
      this.orders.findAll({
        where: {
          courier_id: actor.id,
          status: [
            OrderStatus.PREPARING,
            OrderStatus.READY,
            OrderStatus.ON_THE_WAY,
          ],
        },
        include: [{ model: OrderItem }],
        order: [['id', 'ASC']],
      }),
      this.orders.findAll({
        where: {
          courier_id: null,
          type: OrderType.DELIVERY,
          source: OrderSource.SITE,
          status: [OrderStatus.PREPARING, OrderStatus.READY],
        },
        include: [{ model: OrderItem }],
        order: [['id', 'ASC']],
        limit: 50,
      }),
    ]);
    return {
      mine: mine.map((o) => this.courierView(o)),
      available: available.map((o) => this.courierView(o)),
    };
  }

  async courierHistory(actor: AuthUser) {
    const orders = await this.orders.findAll({
      where: {
        courier_id: actor.id,
        status: [OrderStatus.DELIVERED, OrderStatus.CANCELLED],
      },
      include: [{ model: OrderItem }],
      order: [['id', 'DESC']],
      limit: 50,
    });
    return orders.map((o) => this.courierView(o));
  }

  /** Kuryer bo'sh buyurtmani o'ziga oladi. Ikki kuryer bir vaqtda bossa — faqat bittasi oladi. */
  async courierTake(id: number, actor: AuthUser) {
    const [updated] = await this.orders.update(
      { courier_id: actor.id },
      {
        where: {
          id,
          courier_id: null,
          type: OrderType.DELIVERY,
          source: OrderSource.SITE,
          status: [OrderStatus.PREPARING, OrderStatus.READY],
        },
      },
    );
    if (!updated)
      throw new ConflictException(
        'Buyurtma topilmadi yoki boshqa kuryer olgan',
      );
    const order = await this.orders.findByPk(id, {
      include: [{ model: OrderItem }],
    });
    await this.log(
      order,
      { type: 'staff', id: actor.id },
      'kuryer buyurtmani oldi',
    );
    this.realtime.order('order:updated', order, 'assigned', null);
    return this.courierView(order);
  }

  /** Kuryer faqat O'Z buyurtmasini «yo'lda» va «yetkazildi» qila oladi. */
  async courierSetStatus(id: number, status: string, actor: AuthUser) {
    const order = await this.orders.findOne({
      where: { id, courier_id: actor.id },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    const allowed =
      (order.status === OrderStatus.READY &&
        status === OrderStatus.ON_THE_WAY) ||
      (order.status === OrderStatus.ON_THE_WAY &&
        status === OrderStatus.DELIVERED);
    if (!allowed) {
      throw new ForbiddenException(
        "Kuryer faqat «yo'lda» va «yetkazildi» holatini qo'ya oladi",
      );
    }
    await this.transition(order, status, { type: 'staff', id: actor.id });
    const fresh = await this.orders.findByPk(id, {
      include: [{ model: OrderItem }],
    });
    return this.courierView(fresh);
  }

  // ======================= Holat o'tishi =======================

  /**
   * Yagona joy: barcha holat o'zgarishlari shu yerdan o'tadi (xodim, kuryer,
   * mijoz, to'lov, hamkor). Bir vaqtdagi ikki so'rovdan faqat bittasi o'tadi.
   */
  async transition(
    order: Order,
    status: string,
    actor: Actor,
    note?: string | null,
  ) {
    const allowed = nextStatuses(order.status, order.type);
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
    const [updated] = await this.orders.update(changes, {
      where: { id: order.id, status: previous },
    });
    if (!updated)
      throw new ConflictException(
        "Buyurtma holati boshqa xodim tomonidan o'zgartirilgan. Sahifani yangilang.",
      );
    Object.assign(order, changes);
    await this.log(order, actor, note);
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
    this.notifyPartner(order);
    this.realtime.order(
      'order:updated',
      order,
      status === OrderStatus.CANCELLED ? 'cancelled' : 'status',
    );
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

  /** Hamkorga holat o'zgarishi haqida xabar (PARTNER_TEZ_YETKAZ_STATUS_URL sozlangan bo'lsa). */
  private notifyPartner(order: Order) {
    if (order.source !== OrderSource.TEZ_YETKAZ) return;
    const url = (
      this.config.get<string>('PARTNER_TEZ_YETKAZ_STATUS_URL') ?? ''
    ).trim();
    if (!url) return;
    const token = (
      this.config.get<string>('PARTNER_TEZ_YETKAZ_OUT_TOKEN') ?? ''
    ).trim();
    void fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        external_id: order.external_id,
        order_id: order.id,
        status: order.status,
        cancel_reason: order.cancel_reason,
      }),
      signal: AbortSignal.timeout(5000),
    }).catch((e) =>
      this.logger.warn(`Hamkorga holat yuborilmadi: ${(e as Error).name}`),
    );
  }

  /** Rol bo'yicha: bu xodim barcha buyurtmalarni boshqara oladimi (hisobot uchun). */
  static isManager(role: string) {
    return role === ADMIN || role === SUPER_ADMIN;
  }
}
