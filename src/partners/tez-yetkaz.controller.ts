import {
  BadRequestException,
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  HttpCode,
  Injectable,
  NotFoundException,
  Param,
  Post,
  Res,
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
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { createHash, timingSafeEqual } from 'crypto';
import { Response } from 'express';
import { normalizeUzPhone } from '../common/phone';
import { OrderItem } from '../orders/models/order-item.model';
import { Order } from '../orders/models/order.model';
import {
  OrderSource,
  OrderStatus,
  STATUS_LABEL_UZ,
} from '../orders/order.constants';
import { OrdersService } from '../orders/orders.service';

const SOURCE = OrderSource.TEZ_YETKAZ;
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

class PartnerItemDto {
  @ApiPropertyOptional({
    example: 36,
    description:
      'Mondi menyusidagi taom ID si (GET /api/menu). Berilsa narx va nom Mondi menyusidan olinadi',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  menu_id?: number;

  @ApiPropertyOptional({
    example: 'Kapuchino',
    description: 'menu_id berilmasa majburiy',
  })
  @ValidateIf((o) => o.menu_id === undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({
    example: 21000,
    description: "Bir dona narxi, so'm. menu_id berilmasa majburiy",
  })
  @ValidateIf((o) => o.menu_id === undefined)
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  price?: number;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  @Max(100)
  quantity: number;
}

class PartnerOrderDto {
  @ApiProperty({
    example: 'TY-100245',
    description:
      'Sizning tizimingizdagi buyurtma raqami. Takror yuborilsa yangi buyurtma yaratilmaydi',
  })
  @IsString()
  @Matches(/^[A-Za-z0-9_.:-]{1,64}$/, {
    message: 'external_id: 1–64 belgi, faqat harf, raqam va _ . : -',
  })
  external_id: string;

  @ApiProperty({ example: 'Ali Valiyev' })
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  customer_name: string;

  @ApiProperty({ example: '+998901234567' })
  @Transform(({ value }) => normalizeUzPhone(value) ?? value)
  @IsString()
  @Matches(/^\+?\d{9,15}$/, { message: "customer_phone noto'g'ri" })
  customer_phone: string;

  @ApiProperty({ example: 'Guliston sh., 4-mikrorayon, 12-uy, 5-xonadon' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  address: string;

  @ApiPropertyOptional({ example: 40.4897 })
  @IsOptional()
  @IsLatitude()
  lat?: number;

  @ApiPropertyOptional({ example: 68.7842 })
  @IsOptional()
  @IsLongitude()
  lng?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;

  @ApiProperty({
    enum: ['cash', 'card_on_delivery', 'partner'],
    description: "partner — mijoz sizning ilovangizda to'lagan",
  })
  @IsIn(['cash', 'card_on_delivery', 'partner'])
  payment_method: string;

  @ApiPropertyOptional({
    description:
      "Mijoz allaqachon to'laganmi (standart: payment_method = partner bo'lsa true)",
  })
  @IsOptional()
  @IsBoolean()
  is_paid?: boolean;

  @ApiPropertyOptional({ example: 10000, description: "Yetkazish narxi, so'm" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  delivery_fee?: number;

  @ApiProperty({ type: [PartnerItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PartnerItemDto)
  items: PartnerItemDto[];
}

class PartnerCancelDto {
  @ApiPropertyOptional()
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
  constructor(
    private readonly orders: OrdersService,
    @InjectModel(Order) private readonly repo: typeof Order,
  ) {}

  private view(order: Order) {
    return {
      order_id: order.id,
      external_id: order.external_id,
      status: order.status,
      status_label: STATUS_LABEL_UZ[order.status],
      payment_method: order.payment_method,
      payment_status: order.payment_status,
      items_total: order.items_total,
      delivery_fee: order.delivery_fee,
      total: order.total,
      cancel_reason: order.cancel_reason,
      items: (order.items ?? []).map((i) => ({
        menu_id: i.menu_id,
        name: i.name,
        price: i.price,
        quantity: i.quantity,
      })),
      created_at: order.createdAt,
      updated_at: order.updatedAt,
    };
  }

  private async find(externalId: string) {
    if (!/^[A-Za-z0-9_.:-]{1,64}$/.test(externalId))
      throw new NotFoundException('Buyurtma topilmadi');
    const order = await this.repo.findOne({
      where: { source: SOURCE, external_id: externalId },
      include: [{ model: OrderItem }],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    return order;
  }

  @ApiOperation({
    summary: 'Buyurtma yuborish',
    description:
      "Yangi buyurtma — 201. Xuddi shu `external_id` qayta yuborilsa — 200 va avvalgi buyurtma (takroriy so'rov xavfsiz).",
  })
  @Post('orders')
  async create(
    @Body() dto: PartnerOrderDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { order, created } = await this.orders.createFromPartner(SOURCE, {
      ...dto,
      is_paid: dto.is_paid ?? dto.payment_method === 'partner',
    });
    res.status(created ? 201 : 200);
    return { created, order: this.view(await this.find(order.external_id)) };
  }

  @ApiOperation({ summary: 'Buyurtma holati (external_id bo‘yicha)' })
  @Get('orders/:external_id')
  async getOne(@Param('external_id') externalId: string) {
    return this.view(await this.find(externalId));
  }

  @ApiOperation({
    summary: 'Buyurtmani bekor qilish',
    description:
      'Yetkazilgan buyurtmani bekor qilib bo‘lmaydi (400). Allaqachon bekor qilingan bo‘lsa — 200.',
  })
  @HttpCode(200)
  @Post('orders/:external_id/cancel')
  async cancel(
    @Param('external_id') externalId: string,
    @Body() dto: PartnerCancelDto,
  ) {
    const order = await this.find(externalId);
    if (order.status === OrderStatus.DELIVERED) {
      throw new BadRequestException(
        "Yetkazilgan buyurtmani bekor qilib bo'lmaydi",
      );
    }
    if (order.status !== OrderStatus.CANCELLED) {
      await this.orders.transition(
        order,
        OrderStatus.CANCELLED,
        { type: 'partner' },
        dto.reason ?? 'Hamkor bekor qildi',
      );
    }
    return this.view(await this.find(externalId));
  }
}
