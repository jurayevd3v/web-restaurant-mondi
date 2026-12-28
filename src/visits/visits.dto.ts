import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { DEVICES, LANGS, SITE_EVENTS } from './site-event.model';

const WITH_DISH = ['dish', 'cart'];

export class TrackEventDto {
  @ApiProperty({ enum: SITE_EVENTS })
  @IsIn(SITE_EVENTS)
  type: string;

  @ApiPropertyOptional({ description: 'dish va cart da majburiy' })
  @ValidateIf(
    (e: TrackEventDto) => WITH_DISH.includes(e.type) || e.menu_id !== undefined,
  )
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  menu_id?: number;
}

export class TrackDto {
  @ApiProperty({ description: 'Brauzerda saqlanadigan tasodifiy UUID' })
  @IsUUID()
  visitor_id: string;

  @ApiProperty({ description: '30 daqiqa harakatsizlikdan keyin yangilanadi' })
  @IsUUID()
  session_id: string;

  @ApiProperty({ enum: DEVICES })
  @IsIn(DEVICES)
  device: string;

  @ApiProperty({ enum: LANGS })
  @IsIn(LANGS)
  lang: string;

  @ApiPropertyOptional({ description: 'Havoladagi utm_source' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  source?: string;

  @ApiPropertyOptional({ description: 'Havoladagi utm_campaign' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  campaign?: string;

  @ApiPropertyOptional({
    description: "Oldingi sayt domeni, to'liq manzil emas. Bo'lmasa bo'sh satr",
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  referrer?: string;

  @ApiProperty({ type: [TrackEventDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => TrackEventDto)
  events: TrackEventDto[];
}
