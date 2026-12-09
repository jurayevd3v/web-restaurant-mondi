import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ADminUpdateDto {
  @ApiPropertyOptional({ example: 'John Doe', description: 'Admin name' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    example: 'admin@mondi.uz',
    description: "Yangi login. O'zgartirish uchun current_password majburiy",
  })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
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
    example: 'Joriy-Parol-2026',
    description:
      "So'rov yuborayotgan adminning O'Z joriy paroli. Login yoki parol o'zgarganda majburiy",
  })
  @IsOptional()
  @IsString()
  @MaxLength(72)
  current_password?: string;
}
