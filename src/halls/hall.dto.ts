import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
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
import {
  HALL_FLOORS,
  HALL_WALLS,
  ITEM_KINDS,
  TABLE_SHAPES,
} from './hall.model';

/** Ko'rinish so'zi: backend ma'nosini bilmaydi, faqat shaklini tekshiradi. Bo'sh qator — null. */
const LOOK = /^[a-z0-9_]{1,20}$/;
const emptyToNull = ({ value }: { value: unknown }) =>
  value === '' ? null : value;
const trimOrNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

export class HallItemDto {
  @ApiPropertyOptional({
    description: 'Mavjud narsa — yangilanadi; yo‘q — yaratiladi',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  id?: number;

  @ApiProperty({ enum: ITEM_KINDS })
  @IsIn(ITEM_KINDS)
  kind: string;

  @ApiProperty({ description: 'Markazi, sm' })
  @IsInt()
  @Min(0)
  @Max(5000)
  x: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(5000)
  y: number;

  @ApiProperty()
  @IsInt()
  @Min(10)
  @Max(5000)
  width: number;

  @ApiProperty()
  @IsInt()
  @Min(5)
  @Max(5000)
  depth: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(359)
  rotation?: number;

  @ApiPropertyOptional({
    description: 'Stol uchun majburiy (zalda takrorlanmas)',
  })
  @Transform(trimOrNull)
  @ValidateIf((o) => o.kind === 'table' || o.label != null)
  @IsString({ message: 'Stol raqami (label) majburiy' })
  @MinLength(1)
  @MaxLength(30)
  label?: string | null;

  @ApiPropertyOptional({ description: 'Faqat stol: 1–30' })
  @ValidateIf((o) => o.kind === 'table')
  @IsInt({ message: 'Stol uchun seats (1–30) majburiy' })
  @Min(1)
  @Max(30)
  seats?: number | null;

  @ApiPropertyOptional({ enum: TABLE_SHAPES })
  @ValidateIf((o) => o.kind === 'table')
  @IsIn(TABLE_SHAPES, { message: 'Stol uchun shape: round yoki rect' })
  shape?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_bookable?: boolean;

  @ApiPropertyOptional({ example: 'marble' })
  @Transform(emptyToNull)
  @IsOptional()
  @Matches(LOOK, { message: 'style: faqat a-z, 0-9, _ (1–20 belgi)' })
  style?: string | null;

  @ApiPropertyOptional({
    description: 'Faqat stol: stulsiz. style oxiridagi «_bare» bilan bir xil',
  })
  @IsOptional()
  @IsBoolean()
  bare?: boolean;

  @ApiPropertyOptional({ example: 'orange' })
  @Transform(emptyToNull)
  @IsOptional()
  @Matches(LOOK, { message: 'color: faqat a-z, 0-9, _ (1–20 belgi)' })
  color?: string | null;
}

class HallBaseDto {
  @ApiPropertyOptional({ minimum: 0, maximum: 1000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sort?: number;

  @ApiPropertyOptional({ enum: HALL_FLOORS, default: 'wood' })
  @IsOptional()
  @IsIn(HALL_FLOORS)
  floor?: string;

  @ApiPropertyOptional({ enum: HALL_WALLS, default: 'full' })
  @IsOptional()
  @IsIn(HALL_WALLS)
  walls?: string;

  @ApiPropertyOptional({ example: 'beige' })
  @Transform(emptyToNull)
  @IsOptional()
  @Matches(LOOK, { message: 'wall_color: faqat a-z, 0-9, _ (1–20 belgi)' })
  wall_color?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_public?: boolean;

  @ApiProperty({ example: 'Asosiy zal' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;

  @ApiProperty({ description: 'sm, 200–5000' })
  @IsInt()
  @Min(200)
  @Max(5000)
  width: number;

  @ApiProperty({ description: 'sm, 200–5000' })
  @IsInt()
  @Min(200)
  @Max(5000)
  length: number;
}

export class CreateHallDto extends HallBaseDto {
  @ApiPropertyOptional({
    type: [HallItemDto],
    description: 'Shablon: 30 tagacha',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => HallItemDto)
  items?: HallItemDto[];
}

export class SaveHallDto extends HallBaseDto {
  @ApiProperty({ type: [HallItemDto], description: 'Zaldagi BARCHA narsalar' })
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => HallItemDto)
  items: HallItemDto[];
}
