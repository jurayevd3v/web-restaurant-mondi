import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { InjectModel } from '@nestjs/sequelize';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmpty,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Op, Transaction, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ORDER_STAFF_ROLES } from '../admin/admin-roles';
import { Admin } from '../admin/models/admin.model';
import { StaffStamp, staffStamp } from '../admin/staff-stamp';
import { paginated, toPage } from '../common/pagination';
import { normalizeUzPhone } from '../common/phone';
import { isWithinWorkHours, parseFilterDate } from '../common/work-hours';
import {
  AuthCustomer,
  CurrentCustomer,
  CustomerAuthGuard,
} from '../customer/customer-auth.guard';
import { OtpService } from '../customer/otp.service';
import { Auth } from '../decorators/auth.decorator';
import { AuthUser, CurrentUser } from '../decorators/current-user.decorator';
import { Hall, HallItem } from '../halls/hall.model';
import { ACTIVE_BOOKING, HallsService } from '../halls/halls.service';
import { OrderItemDto } from '../orders/dto/order.dto';
import { OrderType, PaymentMethod } from '../orders/order.constants';
import { OrderingService } from '../ordering/ordering.controller';
import { OrdersService } from '../orders/orders.service';
import { RealtimeService } from '../realtime/realtime.service';
import { TelegramService } from '../telegram/telegram.service';
import {
  Reservation,
  RESERVATION_STATUSES,
  ReservationStatus,
  TABLET,
} from './reservation.model';

const PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const TABLET_UNDO_MS = 5 * 60_000;
const MAX_ACTIVE_PER_CUSTOMER = 3;

class CreateReservationDto {
  @ApiPropertyOptional({
    example: 'Ali Valiyev',
    description: 'Yuborilmasa profildagi ism olinadi',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  full_name?: string;

  @ApiProperty({
    example: '2026-12-20T19:00:00+05:00',
    description: 'Kun va vaqt (ISO 8601)',
  })
  @IsISO8601({ strict: true })
  reserved_at: string;

  @ApiProperty({ example: 4 })
  @IsInt()
  @Min(1)
  @Max(50)
  guests: number;

  @ApiPropertyOptional({ description: 'Istaklar' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;

  @ApiPropertyOptional({
    type: [OrderItemDto],
    description: 'Oldindan buyurtma qilinadigan taomlar',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items?: OrderItemDto[];

  @ApiPropertyOptional({
    example: 14,
    description: 'Zal rejasidagi stol (GET /halls)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  table_id?: number;

  /** Botlarga qarshi yashirin maydon. */
  @IsOptional()
  @IsEmpty({ message: "So'rov rad etildi" })
  website?: string;
}

class UpdateReservationDto {
  @ApiPropertyOptional({ enum: RESERVATION_STATUSES })
  @IsOptional()
  @IsIn(RESERVATION_STATUSES)
  status?: string;

  @ApiPropertyOptional({
    example: 2,
    description: 'Haqiqatda necha kishi keldi (`seated` yoki `completed` da)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  guests_came?: number;

  @ApiPropertyOptional({ example: '5-stol' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  table_label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  staff_note?: string;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Stolga o‘tkazish (istalgan zal); null — stoldan olish',
  })
  @IsOptional()
  @ValidateIf((o) => o.table_id !== null)
  @IsInt()
  @Min(1)
  table_id?: number | null;

  @ApiPropertyOptional({
    description: 'true — stolda yaqin vaqtga bron bo‘lsa ham',
  })
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

class StaffReservationDto {
  @ApiProperty({ example: 14, description: 'Istalgan zaldagi stol' })
  @IsInt()
  @Min(1)
  table_id: number;

  @ApiPropertyOptional({
    example: '2026-12-26T19:00:00+05:00',
    description: 'Yuborilmasa — mehmon hozir o‘tirdi. Berilsa — oldindan bron',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  reserved_at?: string;

  @ApiPropertyOptional({
    description:
      'Mehmon hozir o‘tirsa — haqiqatda kelgan odam soni. Yuborilmasa stol o‘rinlari soni yoziladi va hisobotda taxminiy bo‘ladi',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  guests?: number;

  @ApiPropertyOptional({ example: 'Ali' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  full_name?: string;

  @ApiPropertyOptional({ example: '+998901234567' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  staff_note?: string;

  @ApiPropertyOptional({
    description: 'true — yaqin vaqtga bron bo‘lsa ham band qilish',
  })
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

@Injectable()
export class ReservationsService {
  constructor(
    @InjectModel(Reservation) private readonly repo: typeof Reservation,
    @InjectModel(Admin) private readonly admins: typeof Admin,
    private readonly sequelize: Sequelize,
    private readonly otp: OtpService,
    private readonly orders: OrdersService,
    private readonly telegram: TelegramService,
    private readonly realtime: RealtimeService,
    private readonly config: ConfigService,
    private readonly halls: HallsService,
    private readonly ordering: OrderingService,
  ) {}

  private readonly include = [
    {
      model: HallItem,
      attributes: ['id', 'label', 'seats', 'hall_id'],
      include: [{ model: Hall, attributes: ['id', 'name'] }],
    },
  ];

  /**
   * Javobdagi bron: `table` — stol va zal nomi (stolsiz bo'lsa null),
   * `source` — `site` yoki `staff`. Xodim ma'lumotlari mijozga berilmaydi.
   */
  view(r: Reservation, forCustomer = false) {
    const {
      table,
      staff_note,
      created_by,
      seated_by,
      guests_came,
      seated_at,
      left_at,
      ...rest
    } = r.toJSON() as unknown as Record<string, unknown> & {
      table?: {
        id: number;
        label: string;
        seats: number;
        hall_id: number;
        hall?: { name: string };
      } | null;
    };
    return {
      ...rest,
      ...(forCustomer
        ? {}
        : {
            staff_note,
            source: r.source,
            created_by: created_by ?? null,
            seated_by: seated_by ?? null,
            guests_came: guests_came ?? null,
            seated_at: seated_at ?? null,
            left_at: left_at ?? null,
          }),
      table:
        r.table_id && table
          ? {
              id: table.id,
              label: table.label,
              seats: table.seats,
              hall_id: table.hall_id,
              hall_name: table.hall?.name ?? null,
            }
          : null,
    };
  }

  private async fresh(id: number) {
    return this.view(await this.repo.findByPk(id, { include: this.include }));
  }

  private tableLabel(hall: Hall, table: HallItem) {
    return `${hall.name} · ${table.label}`.slice(0, 100);
  }

  async create(customer: AuthCustomer, dto: CreateReservationDto) {
    await this.ordering.assertOpen('booking');
    const at = this.bookingTime(dto.reserved_at);
    const active = await this.repo.count({
      where: {
        customer_id: customer.id,
        status: [ReservationStatus.PENDING, ReservationStatus.CONFIRMED],
        reserved_at: { [Op.gt]: new Date() },
      },
    });
    if (active >= MAX_ACTIVE_PER_CUSTOMER) {
      throw new HttpException(
        `Sizda ${active} ta faol bron bor. Yangi bron uchun kafega qo‘ng‘iroq qiling.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const fullName = (dto.full_name ?? customer.full_name ?? '').trim();
    if (fullName.length < 2) {
      throw new BadRequestException('Ismingizni kiriting (full_name)');
    }

    const reservation = await this.sequelize.transaction(async (t) => {
      // Stol — oldindan buyurtmadan OLDIN, qulf ostida: ikki mehmon bitta stolni ololmaydi
      let tableLabel: string | null = null;
      if (dto.table_id !== undefined) {
        const { table, hall } = await this.halls.lockTable(dto.table_id, t);
        if (!hall.is_public || !table.is_bookable)
          throw new BadRequestException('Bu stolni band qilib bo‘lmaydi');
        if (table.seats < dto.guests)
          throw new BadRequestException(`Bu stol ${table.seats} kishilik`);
        await this.halls.assertFree(table.id, at, t);
        tableLabel = this.tableLabel(hall, table);
      }
      const r = await this.repo.create(
        {
          customer_id: customer.id,
          customer_name: fullName,
          customer_phone: customer.phone,
          reserved_at: at,
          guests: dto.guests,
          comment: dto.comment?.trim() || null,
          table_id: dto.table_id ?? null,
          table_label: tableLabel,
        },
        { transaction: t },
      );
      if (dto.items?.length) {
        // Oldindan buyurtma: kafeda, belgilangan vaqtga, to'lov joyida
        const order = await this.orders.createFromSite(
          customer,
          {
            type: OrderType.DINE_IN,
            items: dto.items,
            full_name: fullName,
            scheduled_at: at.toISOString(),
            payment_method: PaymentMethod.CASH,
            comment: `Bron №${r.id}`,
          },
          { transaction: t, reservationId: r.id, skipSchedule: true },
        );
        await r.update({ order_id: order.id }, { transaction: t });
      }
      return r;
    });

    this.announce(reservation);
    return this.view(
      await this.repo.findByPk(reservation.id, { include: this.include }),
      true,
    );
  }

  /** Mijoz tanlagan bron vaqti: oraliq, qadam va ish vaqti tekshiriladi. */
  private bookingTime(value: string) {
    const at = new Date(value);
    const ahead = at.getTime() - Date.now();
    if (
      Number.isNaN(ahead) ||
      ahead < 30 * 60_000 ||
      ahead > 30 * 24 * 60 * 60_000
    ) {
      throw new BadRequestException(
        'Bron vaqti kamida 30 daqiqadan keyin va 30 kundan oshmasligi kerak',
      );
    }
    if (at.getUTCMinutes() % 30 !== 0 || at.getUTCSeconds() !== 0) {
      throw new BadRequestException(
        'Bron vaqti 30 daqiqalik oraliqda bo‘lishi kerak (masalan 19:00, 19:30)',
      );
    }
    if (
      !isWithinWorkHours(
        at,
        this.config.get('WORK_OPEN'),
        this.config.get('WORK_CLOSE'),
      )
    ) {
      throw new BadRequestException(
        'Bron vaqti kafe ish vaqtiga to‘g‘ri kelmaydi',
      );
    }
    return at;
  }

  /** Yangi bron: panelda ovoz va kafe guruhiga xabar. */
  private announce(reservation: Reservation) {
    this.realtime.reservation('reservation:new', reservation);
    const chatId = (
      this.config.get<string>('TELEGRAM_ORDERS_CHAT_ID') ?? ''
    ).trim();
    if (chatId) {
      void this.telegram.sendMessage(
        chatId,
        [
          `🍽 Yangi bron №${reservation.id}`,
          `🕒 ${reservation.reserved_at.toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent' })} · ${reservation.guests} kishi`,
          `👤 ${reservation.customer_name}, ${reservation.customer_phone}`,
          reservation.source === 'tablet'
            ? `📱 ${reservation.created_by.name}`
            : null,
          reservation.table_label ? `🪑 ${reservation.table_label}` : null,
          reservation.comment ? `💬 ${reservation.comment}` : null,
          reservation.order_id
            ? `🧾 Oldindan buyurtma №${reservation.order_id}`
            : null,
        ]
          .filter(Boolean)
          .join('\n'),
      );
    }
  }

  /** Mehmon planshetda stolni tanlab o'tirdi: stol darhol band, odam soni aniq. */
  async seatFromTablet(
    dto: { table_id: number; guests: number },
    tablet: { id: number; name: string },
  ) {
    const by = { id: tablet.id, name: tablet.name, role: TABLET };
    const now = new Date();
    const r = await this.sequelize.transaction(async (t) => {
      const { table, hall } = await this.halls.lockTable(dto.table_id, t);
      if (!hall.is_public) throw new BadRequestException('Stol topilmadi');
      await this.halls.assertFreeForStaff(table.id, now, t);
      return this.repo.create(
        {
          customer_id: null,
          customer_name: 'Mehmon',
          customer_phone: '',
          reserved_at: now,
          guests: dto.guests,
          guests_came: dto.guests,
          status: ReservationStatus.SEATED,
          created_by: by,
          seated_by: by,
          seated_at: now,
          table_id: table.id,
          table_label: this.tableLabel(hall, table),
        },
        { transaction: t },
      );
    });
    this.realtime.reservation('reservation:updated', r);
    return this.forTablet(r.id);
  }

  /** Planshetdan oldindan bron: telefon tekshirilmagan, shuning uchun operator tasdiqlaydi. */
  async bookFromTablet(
    dto: {
      table_id?: number;
      reserved_at: string;
      guests: number;
      full_name: string;
      phone: string;
      comment?: string;
    },
    tablet: { id: number; name: string },
  ) {
    await this.ordering.assertOpen('booking');
    const at = this.bookingTime(dto.reserved_at);
    const phone = normalizeUzPhone(dto.phone);
    if (!phone) throw new BadRequestException('Telefon raqami noto‘g‘ri');
    const fullName = dto.full_name.trim();
    if (fullName.length < 2) throw new BadRequestException('Ismni kiriting');
    const active = await this.repo.count({
      where: {
        customer_phone: phone,
        status: [ReservationStatus.PENDING, ReservationStatus.CONFIRMED],
        reserved_at: { [Op.gt]: new Date() },
      },
    });
    if (active >= MAX_ACTIVE_PER_CUSTOMER)
      throw new HttpException(
        `Bu raqamda ${active} ta faol bron bor. Xodimga murojaat qiling.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    const r = await this.sequelize.transaction(async (t) => {
      let label: string | null = null;
      if (dto.table_id !== undefined) {
        const { table, hall } = await this.halls.lockTable(dto.table_id, t);
        if (!hall.is_public || !table.is_bookable)
          throw new BadRequestException('Bu stolni band qilib bo‘lmaydi');
        if (table.seats < dto.guests)
          throw new BadRequestException(`Bu stol ${table.seats} kishilik`);
        await this.halls.assertFreeForStaff(table.id, at, t);
        label = this.tableLabel(hall, table);
      }
      return this.repo.create(
        {
          customer_id: null,
          customer_name: fullName,
          customer_phone: phone,
          reserved_at: at,
          guests: dto.guests,
          comment: dto.comment?.trim() || null,
          created_by: { id: tablet.id, name: tablet.name, role: TABLET },
          table_id: dto.table_id ?? null,
          table_label: label,
        },
        { transaction: t },
      );
    });
    this.announce(r);
    return this.forTablet(r.id);
  }

  /** «Xato bosdim»: faqat shu planshetning yangi yozuvi, operator hali tegmagan bo'lsa. */
  async undoFromTablet(id: number, tablet: { id: number }) {
    const r = await this.sequelize.transaction(async (t) => {
      const row = await this.repo.findByPk(id, {
        lock: t.LOCK.UPDATE,
        transaction: t,
      });
      if (row?.source !== 'tablet' || row.created_by.id !== tablet.id)
        throw new NotFoundException('Bron topilmadi');
      const created = (row.get('createdAt') as Date).getTime();
      const open = [ReservationStatus.SEATED, ReservationStatus.PENDING];
      if (
        !open.includes(row.status as never) ||
        Date.now() - created > TABLET_UNDO_MS
      )
        throw new ConflictException({
          message: 'Endi bekor qilib bo‘lmaydi. Xodimga ayting.',
          error: 'TooLate',
        });
      return row.update(
        {
          status: ReservationStatus.CANCELLED,
          guests_came: null,
          seated_at: null,
        },
        { transaction: t },
      );
    });
    this.realtime.reservation('reservation:updated', r);
    return this.forTablet(r.id);
  }

  private async forTablet(id: number) {
    return this.view(
      await this.repo.findByPk(id, { include: this.include }),
      true,
    );
  }

  /** Operator stolni o'zi band qiladi: mehmon hozir o'tirdi yoki telefon orqali bron. */
  async createByStaff(dto: StaffReservationDto, user: AuthUser) {
    const now = new Date();
    const at = dto.reserved_at ? new Date(dto.reserved_at) : now;
    const ahead = at.getTime() - now.getTime();
    if (dto.reserved_at && !(ahead > 0 && ahead <= 30 * 24 * 60 * 60_000))
      throw new BadRequestException(
        'Bron vaqti kelajakda va 30 kundan oshmasligi kerak. Mehmon hozir o‘tirgan bo‘lsa vaqt yubormang.',
      );
    const phone = dto.phone?.trim() ? normalizeUzPhone(dto.phone) : '';
    if (phone === null)
      throw new BadRequestException('Telefon raqami noto‘g‘ri');
    const staff = await staffStamp(this.admins, user);
    const created = await this.sequelize.transaction(async (t) => {
      const { table, hall } = await this.halls.lockTable(dto.table_id, t);
      await this.halls.assertFreeForStaff(table.id, at, t, {
        force: dto.force,
      });
      return this.repo.create(
        {
          customer_id: null,
          customer_name: dto.full_name?.trim() || 'Mehmon',
          customer_phone: phone,
          reserved_at: at,
          guests: dto.guests ?? table.seats ?? 1,
          guests_came: dto.reserved_at ? null : dto.guests ?? null,
          status: dto.reserved_at
            ? ReservationStatus.CONFIRMED
            : ReservationStatus.SEATED,
          staff_note: dto.staff_note?.trim() || null,
          created_by: staff,
          seated_by: dto.reserved_at ? null : staff,
          seated_at: dto.reserved_at ? null : now,
          table_id: table.id,
          table_label: this.tableLabel(hall, table),
        },
        { transaction: t },
      );
    });
    // `reservation:new` emas: panelda ovoz faqat saytdan kelgan bronga chiqadi
    this.realtime.reservation('reservation:updated', created);
    return this.fresh(created.id);
  }

  async mine(customer: AuthCustomer) {
    const rows = await this.repo.findAll({
      where: { customer_id: customer.id },
      include: this.include,
      order: [['reserved_at', 'DESC']],
      limit: 30,
    });
    return rows.map((r) => this.view(r, true));
  }

  async cancelMine(id: number, customer: AuthCustomer) {
    const r = await this.repo.findOne({
      where: { id, customer_id: customer.id },
      include: this.include,
    });
    if (!r) throw new NotFoundException('Bron topilmadi');
    if (
      ![ReservationStatus.PENDING, ReservationStatus.CONFIRMED].includes(
        r.status as never,
      )
    ) {
      throw new BadRequestException('Bu bronni bekor qilib bo‘lmaydi');
    }
    await r.update({ status: ReservationStatus.CANCELLED });
    this.realtime.reservation('reservation:updated', r);
    return {
      message: 'Reservation cancelled',
      reservation: this.view(r, true),
    };
  }

  async list(query: {
    page?: string;
    limit?: string;
    status?: string;
    from?: string;
    to?: string;
  }) {
    const page = toPage(query.page);
    const asked = Number(query.limit);
    const size =
      Number.isInteger(asked) && asked > 0
        ? Math.min(asked, MAX_PAGE_SIZE)
        : PAGE_SIZE;
    const where: WhereOptions = {};
    const statuses = (query.status ?? '')
      .split(',')
      .filter((s) => RESERVATION_STATUSES.includes(s as never));
    if (statuses.length) where['status'] = statuses;
    const range: Record<symbol, Date> = {};
    const from = parseFilterDate(query.from);
    const to = parseFilterDate(query.to, true);
    if (from) range[Op.gte] = from;
    if (to) range[Op.lt] = to;
    if (from || to) where['reserved_at'] = range;
    const { rows, count } = await this.repo.findAndCountAll({
      where,
      include: this.include,
      order: [['reserved_at', 'ASC']],
      offset: (page - 1) * size,
      limit: size,
    });
    return {
      ...paginated(
        'Reservations retrieved successfully',
        rows.map((r) => this.view(r)),
        page,
        count,
        {},
        size,
      ),
      page_size: size,
    };
  }

  /** Bronni o'zgartirish: stolga o'tkazishda qulf va bandlik tekshiruvi bilan. */
  private async applyUpdate(
    id: number,
    dto: UpdateReservationDto,
    staff: StaffStamp,
    t: Transaction,
  ) {
    const r = await this.repo.findByPk(id, {
      lock: t.LOCK.UPDATE,
      transaction: t,
    });
    if (!r) throw new NotFoundException('Bron topilmadi');
    const changes: Partial<Reservation> = {};
    if (dto.status !== undefined) changes.status = dto.status;
    if (dto.staff_note !== undefined) changes.staff_note = dto.staff_note;
    if (dto.table_label !== undefined) changes.table_label = dto.table_label;
    if (dto.table_id === null) changes.table_id = null;

    const status = changes.status ?? r.status;
    const tableId = dto.table_id === undefined ? r.table_id : dto.table_id;
    const seating =
      status === ReservationStatus.SEATED &&
      r.status !== ReservationStatus.SEATED;
    const reactivated =
      !ACTIVE_BOOKING.includes(r.status) && ACTIVE_BOOKING.includes(status);
    const check =
      ACTIVE_BOOKING.includes(status) &&
      (typeof dto.table_id === 'number' || reactivated || seating);
    if (typeof dto.table_id === 'number') {
      // Operator istalgan stolga o'tkazadi (yashirin zal, kam joy ham mumkin)
      const { table, hall } = await this.halls.lockTable(dto.table_id, t);
      changes.table_id = table.id;
      changes.table_label = this.tableLabel(hall, table);
    } else if (tableId && check) {
      await this.halls.lockTable(tableId, t);
    }
    if (tableId && check) {
      await this.halls.assertFreeForStaff(
        tableId,
        status === ReservationStatus.SEATED ? new Date() : r.reserved_at,
        t,
        { exceptId: r.id, force: dto.force },
      );
    }
    if (seating) changes.seated_by = staff;
    const came =
      status === ReservationStatus.SEATED ||
      status === ReservationStatus.COMPLETED;
    if (dto.guests_came !== undefined) {
      if (!came)
        throw new BadRequestException(
          'Odam soni faqat mehmon kelganda belgilanadi',
        );
      changes.guests_came = dto.guests_came;
    } else if (!came && r.guests_came !== null) {
      // «Keldi» xato bosilgan ekan: son ham bekor bo'ladi
      changes.guests_came = null;
    }
    if (seating) {
      // «Bo'shatish» xato bosilib qaytarilsa, vaqt birinchi o'tirgandan davom etadi
      if (r.status !== ReservationStatus.COMPLETED)
        changes.seated_at = new Date();
      changes.left_at = null;
    } else if (!came) {
      changes.seated_at = null;
      changes.left_at = null;
    } else if (
      status === ReservationStatus.COMPLETED &&
      r.status === ReservationStatus.SEATED
    ) {
      changes.left_at = new Date();
    }
    await r.update(changes, { transaction: t });
    return r;
  }

  async update(id: number, dto: UpdateReservationDto, user: AuthUser) {
    const before = await this.repo.findByPk(id);
    if (!before) throw new NotFoundException('Bron topilmadi');
    const staff = await staffStamp(this.admins, user);
    const r = await this.sequelize.transaction((t) =>
      this.applyUpdate(id, dto, staff, t),
    );
    this.realtime.reservation('reservation:updated', r);
    if (dto.status && dto.status !== before.status) {
      const label = {
        confirmed: 'tasdiqlandi ✅',
        cancelled: 'bekor qilindi',
      }[dto.status];
      if (label) {
        this.otp.notifyCustomer(
          r.customer_phone,
          `Bron №${r.id} (${r.reserved_at.toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent' })}, ${r.guests} kishi) ${label}`,
        );
      }
    }
    return {
      message: 'Reservation updated',
      reservation: await this.fresh(id),
    };
  }
}

@ApiTags('Reservations — stol band qilish')
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly service: ReservationsService) {}

  @ApiOperation({
    summary: 'Stol band qilish',
    description:
      '`customer_token` kerak. Vaqt 30 daqiqalik oraliqda, ish vaqti ichida, 30 kungacha oldinga. `items` berilsa taomlar oldindan buyurtma qilinadi.',
  })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Throttle({ long: { limit: 20, ttl: 60_000, blockDuration: 60_000 } })
  @Post()
  async create(
    @Body() dto: CreateReservationDto,
    @CurrentCustomer() customer: AuthCustomer,
  ) {
    return {
      message: 'Reservation created',
      reservation: await this.service.create(customer, dto),
    };
  }

  @ApiOperation({ summary: 'Mening bronlarim' })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('my')
  mine(@CurrentCustomer() customer: AuthCustomer) {
    return this.service.mine(customer);
  }

  @ApiOperation({ summary: 'Bronni bekor qilish (faqat o‘ziniki)' })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @HttpCode(200)
  @Post('my/:id/cancel')
  cancel(
    @Param('id', ParseIntPipe) id: number,
    @CurrentCustomer() customer: AuthCustomer,
  ) {
    return this.service.cancelMine(id, customer);
  }

  @ApiOperation({ summary: 'Bronlar ro‘yxati (OPERATOR, ADMIN, SUPER_ADMIN)' })
  @Auth(...ORDER_STAFF_ROLES)
  @Get()
  list(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.list({ page, limit, status, from, to });
  }

  @ApiOperation({
    summary: 'Operator stolni o‘zi band qiladi',
    description:
      '`reserved_at` siz — mehmon hozir o‘tirdi (`seated`), stol bo‘shatilguncha band. `reserved_at` bilan — telefon orqali bron (`confirmed`).',
  })
  @Auth(...ORDER_STAFF_ROLES)
  @Post('staff')
  async createByStaff(
    @Body() dto: StaffReservationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return {
      message: 'Reservation created',
      reservation: await this.service.createByStaff(dto, user),
    };
  }

  @ApiOperation({
    summary: 'Bronni tasdiqlash / stol belgilash / holatini o‘zgartirish',
  })
  @Auth(...ORDER_STAFF_ROLES)
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateReservationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.update(id, dto, user);
  }
}
