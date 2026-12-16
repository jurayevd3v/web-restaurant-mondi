import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { normalizeUzPhone, UZ_PHONE_REGEX } from '../../common/phone';
import { ADMIN, COURIER, OPERATOR, SUPER_ADMIN } from '../admin-roles';

export class AdminCreateDto {
  @ApiProperty({ example: 'Ali Valiyev', description: 'Xodim ismi' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({
    example: '+998901234567',
    description: 'Login — telefon raqam',
  })
  @Transform(({ value }) => normalizeUzPhone(value) ?? value)
  @IsString()
  @Matches(UZ_PHONE_REGEX, {
    message: "Telefon raqam noto'g'ri (masalan +998901234567)",
  })
  phone: string;

  @ApiProperty({
    example: 'Kuchli-Parol-2026',
    description: 'Kamida 8 belgi, harf va raqam',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: "Parolda kamida bitta harf va bitta raqam bo'lishi kerak",
  })
  password: string;

  @ApiProperty({
    enum: [SUPER_ADMIN, ADMIN, OPERATOR, COURIER],
    description:
      'SUPER_ADMIN istalgan rolni, ADMIN faqat OPERATOR va COURIER ni yaratadi',
  })
  @IsIn([SUPER_ADMIN, ADMIN, OPERATOR, COURIER])
  role: string;
}
