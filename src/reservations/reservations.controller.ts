import {
  BadRequestException,
  Body,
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
  UnauthorizedException,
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
  ValidateNested,
} from 'class-validator';
import { Op, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ORDER_STAFF_ROLES } from '../admin/admin-roles';
import { paginated, toPage } from '../common/pagination';
import { isWithinWorkHours } from '../common/work-hours';
import {
  AuthCustomer,
  CurrentCustomer,
  CustomerAuthGuard,
} from '../customer/customer-auth.guard';
import { OtpService } from '../customer/otp.service';
import { Auth } from '../decorators/auth.decorator';
import { OrderItemDto } from '../orders/dto/order.dto';
import { OrderType, PaymentMethod } from '../orders/order.constants';
import { OrdersService } from '../orders/orders.service';
import { RealtimeService } from '../realtime/realtime.service';
import { TelegramService } from '../telegram/telegram.service';
import {
  Reservation,
  RESERVATION_STATUSES,
  ReservationStatus,
} from './reservation.model';

const PAGE_SIZE = 20;
const MAX_ACTIVE_PER_CUSTOMER = 3;

class CreateReservationDto {
  @ApiProperty({ example: 'Ali Valiyev' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  full_name: string;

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
}

@Injectable()
export class ReservationsService {
  constructor(
    @InjectModel(Reservation) private readonly repo: typeof Reservation,
    private readonly sequelize: Sequelize,
    private readonly otp: OtpService,
    private readonly orders: OrdersService,
    private readonly telegram: TelegramService,
    private readonly realtime: RealtimeService,
    private readonly config: ConfigService,
  ) {}

  async create(customer: AuthCustomer, dto: CreateReservationDto) {
    const at = new Date(dto.reserved_at);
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

    const reservation = await this.sequelize.transaction(async (t) => {
      if (!(await this.otp.consume(customer.otpId, t))) {
        throw new UnauthorizedException(
          'Har bir bron oldidan telefon raqamni qayta tasdiqlash kerak',
        );
      }
      const r = await this.repo.create(
        {
          customer_id: customer.id,
          customer_name: dto.full_name.trim(),
          customer_phone: customer.phone,
          reserved_at: at,
          guests: dto.guests,
          comment: dto.comment?.trim() || null,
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
            full_name: dto.full_name,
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

    this.realtime.reservation('reservation:new', reservation);
    const chatId = (
      this.config.get<string>('TELEGRAM_ORDERS_CHAT_ID') ?? ''
    ).trim();
    if (chatId) {
      void this.telegram.sendMessage(
        chatId,
        [
          `🍽 Yangi bron №${reservation.id}`,
          `🕒 ${at.toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent' })} · ${reservation.guests} kishi`,
          `👤 ${reservation.customer_name}, ${reservation.customer_phone}`,
          reservation.comment ? `💬 ${reservation.comment}` : null,
          reservation.order_id
            ? `🧾 Oldindan buyurtma №${reservation.order_id}`
            : null,
        ]
          .filter(Boolean)
          .join('\n'),
      );
    }
    return reservation;
  }

  mine(customer: AuthCustomer) {
    return this.repo.findAll({
      where: { customer_id: customer.id },
      attributes: { exclude: ['staff_note'] },
      order: [['reserved_at', 'DESC']],
      limit: 30,
    });
  }

  async cancelMine(id: number, customer: AuthCustomer) {
    const r = await this.repo.findOne({
      where: { id, customer_id: customer.id },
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
    return { message: 'Reservation cancelled' };
  }

  async list(query: {
    page?: string;
    status?: string;
    from?: string;
    to?: string;
  }) {
    const page = toPage(query.page);
    const where: WhereOptions = {};
    const statuses = (query.status ?? '')
      .split(',')
      .filter((s) => RESERVATION_STATUSES.includes(s as never));
    if (statuses.length) where['status'] = statuses;
    const range: Record<symbol, Date> = {};
    const from = query.from ? new Date(query.from) : null;
    const to = query.to ? new Date(query.to) : null;
    if (from && !Number.isNaN(from.getTime())) range[Op.gte] = from;
    if (to && !Number.isNaN(to.getTime())) range[Op.lt] = to;
    if (from || to) where['reserved_at'] = range;
    const { rows, count } = await this.repo.findAndCountAll({
      where,
      order: [['reserved_at', 'ASC']],
      offset: (page - 1) * PAGE_SIZE,
      limit: PAGE_SIZE,
    });
    return {
      ...paginated('Reservations retrieved successfully', rows, page, count),
      page_size: PAGE_SIZE,
    };
  }

  async update(id: number, dto: UpdateReservationDto) {
    const r = await this.repo.findByPk(id);
    if (!r) throw new NotFoundException('Bron topilmadi');
    const before = r.status;
    await r.update({
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.table_label !== undefined
        ? { table_label: dto.table_label }
        : {}),
      ...(dto.staff_note !== undefined ? { staff_note: dto.staff_note } : {}),
    });
    this.realtime.reservation('reservation:updated', r);
    if (dto.status && dto.status !== before) {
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
    return { message: 'Reservation updated', reservation: r };
  }
}

@ApiTags('Reservations — stol band qilish')
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly service: ReservationsService) {}

  @ApiOperation({
    summary: 'Stol band qilish',
    description:
      '`customer_token` kerak; bitta tasdiq bitta bronga sarflanadi. Vaqt 30 daqiqalik oraliqda, ish vaqti ichida, 30 kungacha oldinga. `items` berilsa taomlar oldindan buyurtma qilinadi.',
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
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.list({ page, status, from, to });
  }

  @ApiOperation({
    summary: 'Bronni tasdiqlash / stol belgilash / holatini o‘zgartirish',
  })
  @Auth(...ORDER_STAFF_ROLES)
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateReservationDto,
  ) {
    return this.service.update(id, dto);
  }
}
