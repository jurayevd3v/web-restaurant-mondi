import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Injectable,
  Put,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { InjectModel } from '@nestjs/sequelize';
import { SkipThrottle } from '@nestjs/throttler';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { Auth } from '../decorators/auth.decorator';
import { SiteTheme, SiteThemeEvent } from './theme.model';

const KEY = /^[a-z0-9_]{1,30}$/;
const TOY = /^[a-z0-9_]{1,20}$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CACHE_MS = 60_000;
/** Bo'sh qator — null; matn sifatida saqlanadi (HTML talqin qilinmaydi). */
const text = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

class GreetingsDto {
  @ApiPropertyOptional({ maxLength: 80, nullable: true })
  @Transform(text)
  @ValidateIf((o) => o.greeting_ru != null)
  @IsString()
  @MaxLength(80)
  greeting_ru: string | null;

  @ApiPropertyOptional({ maxLength: 80, nullable: true })
  @Transform(text)
  @ValidateIf((o) => o.greeting_uz != null)
  @IsString()
  @MaxLength(80)
  greeting_uz: string | null;
}

class ThemeEventDto extends GreetingsDto {
  @ApiProperty({ example: 'ramadan' })
  @IsString()
  @Matches(KEY, { message: 'events.theme: faqat a-z, 0-9, _ (1–30 belgi)' })
  theme: string;

  @ApiProperty({ example: '2027-02-08' })
  @IsString()
  @Matches(DAY, { message: 'date_from: YYYY-MM-DD' })
  date_from: string;

  @ApiProperty({ example: '2027-03-09' })
  @IsString()
  @Matches(DAY, { message: 'date_to: YYYY-MM-DD' })
  date_to: string;
}

class BackgroundDto {
  @ApiProperty({ example: '#b3202e' })
  @IsString()
  @Matches(COLOR, { message: 'background.from: #rrggbb' })
  from: string;

  @ApiProperty({ example: '#5c0f1c' })
  @IsString()
  @Matches(COLOR, { message: 'background.to: #rrggbb' })
  to: string;
}

class ToyDto {
  @ApiProperty({ example: 'bauble' })
  @IsString()
  @Matches(TOY, { message: 'toys.kind: faqat a-z, 0-9, _ (1–20 belgi)' })
  kind: string;

  @ApiProperty({ example: 86.5, minimum: 0, maximum: 100 })
  @IsNumber()
  @Min(0)
  @Max(100)
  x: number;

  @ApiProperty({ example: 34, minimum: 0, maximum: 100 })
  @IsNumber()
  @Min(0)
  @Max(100)
  y: number;

  @ApiProperty({ example: 68, minimum: 28, maximum: 200 })
  @IsInt()
  @Min(28)
  @Max(200)
  size: number;

  @ApiPropertyOptional({ example: '#1f9d6b', nullable: true })
  @IsOptional()
  @IsString()
  @Matches(COLOR, { message: 'toys.color: #rrggbb yoki null' })
  color?: string | null;
}

class SaveThemeDto extends GreetingsDto {
  @ApiProperty({ enum: ['auto', 'manual', 'off'] })
  @IsIn(['auto', 'manual', 'off'])
  mode: string;

  @ApiPropertyOptional({ example: 'autumn', nullable: true })
  @ValidateIf((o) => o.mode === 'manual' || o.theme != null)
  @IsString({ message: 'theme: manual rejimida majburiy' })
  @Matches(KEY, { message: 'theme: faqat a-z, 0-9, _ (1–30 belgi)' })
  theme: string | null;

  @ApiProperty()
  @IsBoolean()
  effects: boolean;

  @ApiProperty({ type: [ThemeEventDto] })
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ThemeEventDto)
  events: ThemeEventDto[];

  @ApiPropertyOptional({ type: BackgroundDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => BackgroundDto)
  background?: BackgroundDto | null;

  @ApiPropertyOptional({ type: [ToyDto], maxItems: 24 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ToyDto)
  toys?: ToyDto[];
}

/** Haqiqiy kalendar sanasimi (2027-02-30 emas). */
function realDay(v: string): boolean {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const tashkentToday = () =>
  new Date(Date.now() + 5 * 60 * 60_000).toISOString().slice(0, 10);

@Injectable()
export class ThemeService {
  private cache: { at: number; data: Record<string, unknown> } | null = null;

  constructor(
    @InjectModel(SiteTheme) private readonly settings: typeof SiteTheme,
    @InjectModel(SiteThemeEvent) private readonly events: typeof SiteThemeEvent,
    private readonly sequelize: Sequelize,
  ) {}

  async get(withPast: boolean) {
    const row = await this.settings.findByPk(1);
    const events = await this.events.findAll({
      where: withPast ? {} : { date_to: { [Op.gte]: tashkentToday() } },
      order: [
        ['date_from', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    return {
      mode: row?.mode ?? 'auto',
      theme: row?.theme ?? null,
      effects: row?.effects ?? true,
      greeting_ru: row?.greeting_ru ?? null,
      greeting_uz: row?.greeting_uz ?? null,
      events: events.map((e) => ({
        id: e.id,
        theme: e.theme,
        date_from: e.date_from,
        date_to: e.date_to,
        greeting_ru: e.greeting_ru,
        greeting_uz: e.greeting_uz,
      })),
      background: row?.background ?? null,
      toys: row?.toys ?? [],
    };
  }

  /** Sayt uchun: so'rovlar ko'p bo'lsa ham baza bir daqiqada bir marta o'qiladi. */
  async publicTheme() {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS)
      return this.cache.data;
    const data = await this.get(false);
    this.cache = { at: Date.now(), data };
    return data;
  }

  async save(dto: SaveThemeDto) {
    const errors: string[] = [];
    dto.events.forEach((e, i) => {
      if (!realDay(e.date_from))
        errors.push(`events[${i}].date_from: bunday sana yo'q`);
      if (!realDay(e.date_to))
        errors.push(`events[${i}].date_to: bunday sana yo'q`);
      if (e.date_from > e.date_to)
        errors.push(
          `events[${i}]: date_from date_to dan keyin bo'lmasligi kerak`,
        );
    });
    if (errors.length) throw new BadRequestException(errors);
    await this.sequelize.transaction(async (t) => {
      await this.settings.upsert(
        {
          id: 1,
          mode: dto.mode,
          theme: dto.theme ?? null,
          effects: dto.effects,
          greeting_ru: dto.greeting_ru ?? null,
          greeting_uz: dto.greeting_uz ?? null,
          background: dto.background
            ? { from: dto.background.from, to: dto.background.to }
            : null,
          toys: (dto.toys ?? []).map((t) => ({
            kind: t.kind,
            x: t.x,
            y: t.y,
            size: t.size,
            color: t.color ?? null,
          })),
        },
        { transaction: t },
      );
      await this.events.destroy({ where: {}, transaction: t });
      await this.events.bulkCreate(
        dto.events.map((e) => ({
          theme: e.theme,
          date_from: e.date_from,
          date_to: e.date_to,
          greeting_ru: e.greeting_ru ?? null,
          greeting_uz: e.greeting_uz ?? null,
        })),
        { transaction: t },
      );
    });
    this.cache = null;
    return this.get(true);
  }
}

@ApiTags('Theme — sayt bezagi')
@Controller()
export class ThemeController {
  constructor(private readonly service: ThemeService) {}

  @ApiOperation({ summary: 'Sayt bezagi sozlamalari (tokensiz)' })
  @SkipThrottle()
  @Header('Cache-Control', 'public, max-age=60')
  @Get('theme')
  get() {
    return this.service.publicTheme();
  }

  @ApiOperation({ summary: 'Sayt bezagi — panel (ADMIN, SUPER_ADMIN)' })
  @Auth()
  @Get('staff/theme')
  staff() {
    return this.service.get(true);
  }

  @ApiOperation({
    summary: 'Sayt bezagini saqlash',
    description: '`events` ro‘yxati avvalgisini to‘liq almashtiradi.',
  })
  @Auth()
  @Put('staff/theme')
  save(@Body() dto: SaveThemeDto) {
    return this.service.save(dto);
  }
}
