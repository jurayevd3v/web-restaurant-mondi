import {
  Body,
  Controller,
  Get,
  HttpCode,
  Injectable,
  Logger,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { InjectModel } from '@nestjs/sequelize';
import { Throttle } from '@nestjs/throttler';
import {
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { randomBytes } from 'crypto';
import { readFile } from 'fs/promises';
import { resolve } from 'path';
import { ORDER_STAFF_ROLES } from '../admin/admin-roles';
import { Auth } from '../decorators/auth.decorator';
import { UPLOAD_ROOT } from '../files/files.service';
import { ReservationsService } from '../reservations/reservations.controller';
import { CurrentTablet, hashToken, TabletGuard } from './tablet.guard';
import { Tablet } from './tablet.model';

class RegisterTabletDto {
  @ApiProperty({ example: 'Planshet 5' })
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;
}

export class TabletSeatDto {
  @ApiProperty({ example: 14 })
  @IsInt()
  @Min(1)
  table_id: number;

  @ApiProperty({ example: 3, description: 'Haqiqatda necha kishi o‘tirdi' })
  @IsInt()
  @Min(1)
  @Max(50)
  guests: number;
}

export class TabletBookingDto {
  @ApiPropertyOptional({ description: 'Tanlanmasa — stolni operator beradi' })
  @IsOptional()
  @IsInt()
  @Min(1)
  table_id?: number;

  @ApiProperty({ example: '2026-12-30T19:00:00+05:00' })
  @IsISO8601({ strict: true })
  reserved_at: string;

  @ApiProperty({ example: 4 })
  @IsInt()
  @Min(1)
  @Max(50)
  guests: number;

  @ApiProperty({ example: 'Ali' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  full_name: string;

  @ApiProperty({ example: '+998901234567' })
  @IsString()
  @MaxLength(30)
  phone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}

type Release = {
  version_code: number;
  version_name: string;
  file: string;
  size: number;
  sha256: string;
  notes: string | null;
};

/** Yangi APK haqidagi ma'lumot: fayl `uploads` da, yonida shu yozuv turadi. */
const RELEASE_FILE = resolve(UPLOAD_ROOT, '..', 'tablet-app.json');

@Injectable()
export class TabletService {
  private readonly logger = new Logger(TabletService.name);

  constructor(@InjectModel(Tablet) private readonly tablets: typeof Tablet) {}

  async register(name: string) {
    const token = `tab_${randomBytes(32).toString('base64url')}`;
    const tablet = await this.tablets.create({
      name: name.trim() || 'Planshet',
      token_hash: hashToken(token),
    });
    return {
      message: 'Tablet registered',
      tablet: { id: tablet.id, name: tablet.name },
      tablet_token: token,
    };
  }

  private async release(): Promise<Release | null> {
    try {
      const r = JSON.parse(await readFile(RELEASE_FILE, 'utf8')) as Release;
      if (
        Number.isInteger(r.version_code) &&
        /^[0-9a-f-]{36}\.apk$/.test(r.file) &&
        /^[0-9a-f]{64}$/.test(r.sha256) &&
        r.size > 0
      )
        return r;
      this.logger.warn('tablet-app.json noto‘g‘ri to‘ldirilgan');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT')
        this.logger.warn('tablet-app.json o‘qilmadi');
    }
    return null;
  }

  async update(tablet: Tablet, version: number) {
    await tablet.update({ version_code: version, last_seen_at: new Date() });
    const r = await this.release();
    return {
      update:
        r && r.version_code > version
          ? {
              version_code: r.version_code,
              version_name: r.version_name,
              file: r.file,
              size: r.size,
              sha256: r.sha256,
              notes: r.notes ?? null,
            }
          : null,
    };
  }
}

@ApiTags('Tablet — kafedagi planshet ilovasi')
@Controller('tablet')
export class TabletController {
  constructor(
    private readonly service: TabletService,
    private readonly reservations: ReservationsService,
  ) {}

  @ApiOperation({
    summary: 'Planshetni ulash (OPERATOR, ADMIN, SUPER_ADMIN)',
    description:
      'Javobdagi `tablet_token` faqat bir marta ko‘rinadi va muddatsiz. Keyingi `/tablet` so‘rovlarida `Bearer` sifatida yuboriladi.',
  })
  @Auth(...ORDER_STAFF_ROLES)
  @Post('register')
  register(@Body() dto: RegisterTabletDto) {
    return this.service.register(dto.name);
  }

  @ApiOperation({ summary: 'Mehmon hozir o‘tirdi' })
  @ApiBearerAuth()
  @UseGuards(TabletGuard)
  @Throttle({ long: { limit: 30, ttl: 60_000 } })
  @Post('seat')
  async seat(@Body() dto: TabletSeatDto, @CurrentTablet() tablet: Tablet) {
    return {
      message: 'Guest seated',
      reservation: await this.reservations.seatFromTablet(dto, tablet),
    };
  }

  @ApiOperation({ summary: 'Oldindan bron (operator tasdiqlaydi)' })
  @ApiBearerAuth()
  @UseGuards(TabletGuard)
  @Throttle({ long: { limit: 30, ttl: 60_000 } })
  @Post('bookings')
  async book(@Body() dto: TabletBookingDto, @CurrentTablet() tablet: Tablet) {
    return {
      message: 'Reservation created',
      reservation: await this.reservations.bookFromTablet(dto, tablet),
    };
  }

  @ApiOperation({
    summary: 'Xato bosildi: shu planshetdagi yozuvni 5 daqiqa ichida qaytarish',
  })
  @ApiBearerAuth()
  @UseGuards(TabletGuard)
  @HttpCode(200)
  @Post('reservations/:id/undo')
  async undo(
    @Param('id', ParseIntPipe) id: number,
    @CurrentTablet() tablet: Tablet,
  ) {
    return {
      message: 'Reservation cancelled',
      reservation: await this.reservations.undoFromTablet(id, tablet),
    };
  }

  @ApiOperation({ summary: 'Ilovaning yangi versiyasi bormi' })
  @ApiBearerAuth()
  @UseGuards(TabletGuard)
  @Get('app')
  app(
    @Query('version_code', ParseIntPipe) version: number,
    @CurrentTablet() tablet: Tablet,
  ) {
    return this.service.update(tablet, Math.min(Math.max(version, 0), 2e9));
  }
}
