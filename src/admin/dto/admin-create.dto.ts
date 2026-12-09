import { ApiProperty } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class AdminCreateDto {
  @ApiProperty({ example: 'John Doe', description: 'Admin name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({
    example: 'admin@mondi.uz',
    description: 'Admin login (email yoki telefon)',
  })
  @IsString()
  @MinLength(3)
  @MaxLength(100)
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
}
