import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Injectable,
  Patch,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { InjectModel } from '@nestjs/sequelize';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Sequelize } from 'sequelize-typescript';
import { ALL_ADMIN_ROLES, ORDER_STAFF_ROLES } from '../admin/admin-roles';
import { Admin } from '../admin/models/admin.model';
import { staffStamp } from '../admin/staff-stamp';
import { Auth } from '../decorators/auth.decorator';
import { AuthUser, CurrentUser } from '../decorators/current-user.decorator';
import { RealtimeService } from '../realtime/realtime.service';
import {
  ORDERING_CHANNELS,
  OrderingChannel,
  OrderingState,
} from './ordering.model';
import { PartnerPauseService } from './partner-pause.service';

const MAX_CLOSED_MS = 30 * 24 * 60 * 60_000;
const DEFAULT_MESSAGE: Record<OrderingChannel, string> = {
  delivery: 'Yetkazib berish vaqtincha to‘xtatilgan',
  pickup: 'Olib ketishga buyurtma vaqtincha to‘xtatilgan',
  dine_in: 'Kafe ichida buyurtma berish vaqtincha to‘xtatilgan',
  booking: 'Stol band qilish vaqtincha to‘xtatilgan',
};
const text = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

class ChannelDto {
  @ApiProperty({ description: 'false — qabul qilish to‘xtatiladi' })
  @IsBoolean()
  is_open: boolean;

  @ApiPropertyOptional({
    nullable: true,
    example: '2026-12-26T18:00:00+05:00',
    description: 'Shu vaqtda o‘zi ochiladi. Berilmasa — qo‘lda ochilguncha',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  reopen_at?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 200 })
  @Transform(text)
  @ValidateIf((o) => o.message_uz != null)
  @IsString()
  @MaxLength(200)
  message_uz?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 200 })
  @Transform(text)
  @ValidateIf((o) => o.message_ru != null)
  @IsString()
  @MaxLength(200)
  message_ru?: string | null;
}

class SaveOrderingDto implements Partial<Record<OrderingChannel, ChannelDto>> {
  @ApiPropertyOptional({ type: ChannelDto, description: 'Yetkazib berish' })
  @ValidateIf((o) => o.delivery !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => ChannelDto)
  delivery?: ChannelDto;

  @ApiPropertyOptional({ type: ChannelDto, description: 'Olib ketish' })
  @ValidateIf((o) => o.pickup !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => ChannelDto)
  pickup?: ChannelDto;

  @ApiPropertyOptional({ type: ChannelDto, description: 'Kafe ichida' })
  @ValidateIf((o) => o.dine_in !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => ChannelDto)
  dine_in?: ChannelDto;

  @ApiPropertyOptional({ type: ChannelDto, description: 'Stol band qilish' })
  @ValidateIf((o) => o.booking !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => ChannelDto)
  booking?: ChannelDto;
}

@Injectable()
export class OrderingService {
  constructor(
    @InjectModel(OrderingState) private readonly repo: typeof OrderingState,
    @InjectModel(Admin) private readonly admins: typeof Admin,
    private readonly sequelize: Sequelize,
    private readonly realtime: RealtimeService,
    private readonly partner: PartnerPauseService,
  ) {}

  private view(row: OrderingState | undefined, forStaff: boolean) {
    const open =
      !row ||
      row.is_open ||
      (!!row.reopen_at && row.reopen_at.getTime() <= Date.now());
    return {
      is_open: open,
      reopen_at: open ? null : row.reopen_at,
      message_uz: open ? null : row.message_uz,
      message_ru: open ? null : row.message_ru,
      ...(forStaff
        ? {
            updated_by: row?.updated_by ?? null,
            updated_at: (row?.get('updatedAt') as Date | undefined) ?? null,
          }
        : {}),
    };
  }

  async state(forStaff: boolean) {
    const rows = await this.repo.findAll();
    const state = Object.fromEntries(
      ORDERING_CHANNELS.map((c) => [
        c,
        this.view(
          rows.find((r) => r.channel === c),
          forStaff,
        ),
      ]),
    ) as Record<OrderingChannel, ReturnType<OrderingService['view']>>;
    // Panel xizmatning o'z holatini ko'radi, sayt esa amaldagi holatni
    if (!forStaff) state.delivery = await this.withPartner(state.delivery);
    return state;
  }

  /** Tez Yetkaz pauzada bo'lsa, buyurtmani yetkazadigan yo'q: yetkazish ham yopiq. */
  private async withPartner(own: ReturnType<OrderingService['view']>) {
    const pause = await this.partner.paused();
    if (!pause) return own;
    const { reopen_at, message_uz, message_ru } = pause;
    if (own.is_open)
      return { is_open: false, reopen_at, message_uz, message_ru };
    // Ikkalasi ham yopiq: qaysi biri kech ochilsa, o'sha vaqt
    const both = own.reopen_at && reopen_at;
    return {
      ...own,
      reopen_at: both
        ? own.reopen_at > reopen_at
          ? own.reopen_at
          : reopen_at
        : null,
    };
  }

  /** Muddat kelajakda va 30 kundan oshmasin. */
  private checkReopen(name: string, dto: ChannelDto) {
    if (dto.is_open || !dto.reopen_at) return;
    const ahead = new Date(dto.reopen_at).getTime() - Date.now();
    if (!(ahead > 0 && ahead <= MAX_CLOSED_MS))
      throw new BadRequestException(
        `${name} kelajakda va 30 kundan oshmasligi kerak`,
      );
  }

  savePartner(dto: ChannelDto, user: AuthUser) {
    this.checkReopen('reopen_at', dto);
    return this.partner.save(dto, user);
  }

  partnerState() {
    return this.partner.state();
  }

  /** Saytdan kelgan buyurtma yoki bronni qabul qilish mumkinligini tekshiradi. */
  async assertOpen(channel: OrderingChannel) {
    const row = await this.repo.findByPk(channel);
    const own = this.view(row ?? undefined, false);
    const state = channel === 'delivery' ? await this.withPartner(own) : own;
    if (state.is_open) return;
    throw new BadRequestException({
      error: 'OrderingClosed',
      message: state.message_uz ?? DEFAULT_MESSAGE[channel],
    });
  }

  async save(dto: SaveOrderingDto, user: AuthUser) {
    const changes = ORDERING_CHANNELS.filter((c) => dto[c] !== undefined);
    if (!changes.length)
      throw new BadRequestException(
        'Kamida bittasini yuboring: delivery, pickup, dine_in, booking',
      );
    for (const c of changes) this.checkReopen(`${c}.reopen_at`, dto[c]);
    const updated_by = await staffStamp(this.admins, user);
    await this.sequelize.transaction(async (transaction) => {
      for (const channel of changes) {
        const { is_open, reopen_at, message_uz, message_ru } = dto[channel];
        await this.repo.upsert(
          {
            channel,
            is_open,
            reopen_at: is_open || !reopen_at ? null : new Date(reopen_at),
            message_uz: is_open ? null : message_uz ?? null,
            message_ru: is_open ? null : message_ru ?? null,
            updated_by,
          },
          { transaction },
        );
      }
    });
    this.realtime.ordering();
    return this.state(true);
  }
}

@ApiTags('Ordering — qabul qilishni to‘xtatish')
@Controller()
export class OrderingController {
  constructor(private readonly service: OrderingService) {}

  @ApiOperation({ summary: 'Sayt: qaysi xizmatlar ochiq (tokensiz)' })
  @Header('Cache-Control', 'no-cache')
  @Get('ordering')
  get() {
    return this.service.state(false);
  }

  @ApiOperation({ summary: 'Panel: holat va uni kim o‘zgartirgani' })
  @Auth(...ORDER_STAFF_ROLES)
  @Get('staff/ordering')
  staff() {
    return this.service.state(true);
  }

  @ApiOperation({ summary: 'Kafe Tez Yetkazning o‘zida pauzadami' })
  @Auth(...ORDER_STAFF_ROLES)
  @Get('staff/ordering/tez-yetkaz')
  partner() {
    return this.service.partnerState();
  }

  @ApiOperation({
    summary: 'Kafeni Tez Yetkazda pauza qilish yoki ochish',
    description:
      'Tez Yetkaz ilovasidan ham buyurtma tushmaydi, saytda yetkazib berish yopiladi. Tez Yetkaz qabul qilmasa — 502, holat o‘zgarmaydi.',
  })
  @Auth(...ALL_ADMIN_ROLES)
  @Patch('staff/ordering/tez-yetkaz')
  savePartner(@Body() dto: ChannelDto, @CurrentUser() user: AuthUser) {
    return this.service.savePartner(dto, user);
  }

  @ApiOperation({
    summary: 'Xizmatni to‘xtatish yoki ochish',
    description:
      'Faqat yuborilgan xizmatlar o‘zgaradi. Xodim qo‘lda qo‘shadigan bron va mavjud buyurtmalarga ta’sir qilmaydi.',
  })
  @Auth(...ORDER_STAFF_ROLES)
  @Patch('staff/ordering')
  save(@Body() dto: SaveOrderingDto, @CurrentUser() user: AuthUser) {
    return this.service.save(dto, user);
  }
}
