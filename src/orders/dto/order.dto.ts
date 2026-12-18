import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmpty,
  IsIn,
  IsInt,
  IsISO8601,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ORDER_STATUSES,
  ORDER_TYPES,
  OrderType,
  PAYMENT_METHODS,
} from '../order.constants';

export class OrderItemDto {
  @ApiProperty({ example: 36, description: 'Menyudagi taom ID si' })
  @IsInt()
  @Min(1)
  menu_id: number;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  @Max(50)
  quantity: number;
}

export class CreateOrderDto {
  @ApiProperty({ enum: ORDER_TYPES })
  @IsIn(ORDER_TYPES)
  type: string;

  @ApiProperty({
    type: [OrderItemDto],
    description: 'Narx serverda menyudan olinadi',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];

  @ApiPropertyOptional({
    example: 'Ali Valiyev',
    description: 'F.I.O. Yuborilmasa profildagi ism olinadi',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  full_name?: string;

  @ApiPropertyOptional({
    example: 3,
    description:
      'Saqlangan manzil ID si (GET /customer/me → addresses). Berilsa address/lat/lng shart emas',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  address_id?: number;

  @ApiPropertyOptional({
    description: 'Yozma manzil (yetkazib berishda majburiy)',
  })
  @ValidateIf(
    (o) =>
      (o.type === OrderType.DELIVERY && o.address_id === undefined) ||
      o.address !== undefined,
  )
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  address?: string;

  @ApiPropertyOptional({
    example: 40.4897,
    description: 'Kenglik (yetkazib berishda majburiy)',
  })
  @ValidateIf(
    (o) =>
      (o.type === OrderType.DELIVERY && o.address_id === undefined) ||
      o.lat !== undefined,
  )
  @IsLatitude()
  lat?: number;

  @ApiPropertyOptional({
    example: 68.7842,
    description: 'Uzunlik (yetkazib berishda majburiy)',
  })
  @ValidateIf(
    (o) =>
      (o.type === OrderType.DELIVERY && o.address_id === undefined) ||
      o.lng !== undefined,
  )
  @IsLongitude()
  lng?: number;

  @ApiPropertyOptional({
    description: "Belgilangan vaqt (ISO 8601). Bo'sh — imkon qadar tezroq",
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  scheduled_at?: string;

  @ApiProperty({ enum: PAYMENT_METHODS })
  @IsIn(PAYMENT_METHODS)
  payment_method: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;

  /** Botlarga qarshi yashirin maydon: odam uni to'ldirmaydi. */
  @IsOptional()
  @IsEmpty({ message: "So'rov rad etildi" })
  website?: string;
}

export class UpdateOrderStatusDto {
  @ApiProperty({ enum: ORDER_STATUSES })
  @IsIn(ORDER_STATUSES)
  status: string;

  @ApiPropertyOptional({ description: 'Bekor qilish sababi yoki izoh' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class UpdateOrderDto {
  @ApiPropertyOptional({
    description: "Yetkazib berish narxi (so'm). Faqat to'lanmagan buyurtmada",
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  delivery_fee?: number;

  @ApiPropertyOptional({
    description: 'Kuryer (xodim ID). null — kuryerni olib tashlash',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((o) => o.courier_id !== null)
  @IsInt()
  @Min(1)
  courier_id?: number | null;

  @ApiPropertyOptional({
    enum: ['cash', 'card_on_delivery'],
    description:
      "Onlayn to'lov amalga oshmasa, operator naqdga o'tkazishi mumkin",
  })
  @IsOptional()
  @IsIn(['cash', 'card_on_delivery'])
  payment_method?: string;
}

export class CancelOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  reason?: string;
}
