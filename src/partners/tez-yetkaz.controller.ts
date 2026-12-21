import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  HttpCode,
  Injectable,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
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
import { Throttle } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { createHash, timingSafeEqual } from 'crypto';
import { normalizeUzPhone } from '../common/phone';
import { PARTNER_STATUSES } from '../orders/order.constants';
import { OrdersService } from '../orders/orders.service';

const digest = (v: string) => createHash('sha256').update(v).digest();

/**
 * Hamkor tokeni: `Authorization: Bearer <PARTNER_TEZ_YETKAZ_TOKEN>`.
 * Token .env da; bo'sh yoki 32 belgidan qisqa bo'lsa API butunlay yopiq (404).
 */
@Injectable()
export class TezYetkazGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = (
      this.config.get<string>('PARTNER_TEZ_YETKAZ_TOKEN') ?? ''
    ).trim();
    if (expected.length < 32) throw new NotFoundException();
    const [scheme, token] = (
      context.switchToHttp().getRequest().headers.authorization ?? ''
    ).split(' ');
    if (
      scheme !== 'Bearer' ||
      !token ||
      !timingSafeEqual(digest(token), digest(expected))
    ) {
      throw new UnauthorizedException("Token noto'g'ri");
    }
    return true;
  }
}

export class PartnerStatusDto {
  @ApiProperty({ enum: PARTNER_STATUSES })
  @IsIn(PARTNER_STATUSES)
  status: string;

  @ApiPropertyOptional({ example: 'Jasur' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  courier_name?: string;

  @ApiPropertyOptional({ example: '+998901234567' })
  @IsOptional()
  @Transform(({ value }) => normalizeUzPhone(value) ?? value)
  @IsString()
  @Matches(/^\+?\d{9,15}$/, { message: "courier_phone noto'g'ri" })
  courier_phone?: string;

  @ApiPropertyOptional({ description: 'Bekor qilish sababi yoki izoh' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

@ApiTags('Partners — Tez Yetkaz')
@ApiBearerAuth()
@UseGuards(TezYetkazGuard)
@Throttle({
  short: { limit: 10, ttl: 1000 },
  long: { limit: 120, ttl: 60_000 },
})
@Controller('partners/tez-yetkaz')
export class TezYetkazController {
  constructor(private readonly orders: OrdersService) {}

  @ApiOperation({
    summary: 'Tez Yetkaz buyurtma holatini yuboradi',
    description:
      'Takror yoki kechikib kelgan holat xavfsiz: 200 va `applied: false`. Yakunlangan buyurtmaga boshqa holat — 409.',
  })
  @HttpCode(200)
  @Post('orders/:order_id/status')
  setStatus(
    @Param('order_id', ParseIntPipe) id: number,
    @Body() dto: PartnerStatusDto,
  ) {
    return this.orders.partnerStatus(id, dto);
  }
}
