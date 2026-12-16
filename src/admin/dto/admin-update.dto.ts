import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { normalizeUzPhone, UZ_PHONE_REGEX } from '../../common/phone';

export class ADminUpdateDto {
  @ApiPropertyOptional({ example: 'Ali Valiyev' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    example: '+998901234567',
    description:
      "Yangi login (telefon). O'zgartirish uchun current_password majburiy",
  })
  @IsOptional()
  @Transform(({ value }) => normalizeUzPhone(value) ?? value)
  @IsString()
  @Matches(UZ_PHONE_REGEX, {
    message: "Telefon raqam noto'g'ri (masalan +998901234567)",
  })
  phone?: string;

  @ApiPropertyOptional({
    example: 'Yangi-Parol-2027',
    description:
      "Yangi parol (kamida 8 belgi, harf va raqam). O'zgartirish uchun current_password majburiy",
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: "Parolda kamida bitta harf va bitta raqam bo'lishi kerak",
  })
  password?: string;

  @ApiPropertyOptional({
    description:
      "Akkauntni o'chirmasdan bloklash/ochish (faqat boshqa xodim uchun). false bo'lsa sessiyalari ham bekor bo'ladi",
  })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({
    example: 'Joriy-Parol-2026',
    description:
      "So'rov yuborayotgan xodimning O'Z joriy paroli. Login yoki parol o'zgarganda majburiy",
  })
  @IsOptional()
  @IsString()
  @MaxLength(72)
  current_password?: string;
}
