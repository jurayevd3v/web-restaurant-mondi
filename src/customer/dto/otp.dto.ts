import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';
import { normalizeUzPhone, UZ_PHONE_REGEX } from '../../common/phone';

const PHONE_MESSAGE = "Telefon raqam noto'g'ri (masalan +998901234567)";

export class OtpRequestDto {
  @ApiProperty({ example: '+998901234567' })
  @Transform(({ value }) => normalizeUzPhone(value) ?? value)
  @IsString()
  @Matches(UZ_PHONE_REGEX, { message: PHONE_MESSAGE })
  phone: string;
}

export class OtpVerifyDto extends OtpRequestDto {
  @ApiProperty({ example: '48213', description: '5 xonali kod' })
  @IsString()
  @Matches(/^\d{5}$/, { message: "Kod 5 ta raqamdan iborat bo'lishi kerak" })
  code: string;
}
