import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class AdminLoginDto {
  @ApiProperty({
    example: 'admin@mondi.uz',
    description: 'Admin login (email yoki telefon)',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  phone: string;

  @ApiProperty({ example: 'Kuchli-Parol-2026', description: 'Admin password' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password: string;
}

export class AdminLoginResendDto {
  @ApiProperty({ description: '`POST /admin/login` javobidagi login_token' })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/, { message: "login_token noto'g'ri" })
  login_token: string;
}

export class AdminLoginVerifyDto extends AdminLoginResendDto {
  @ApiProperty({
    example: '12345',
    description: 'Telegramga kelgan 5 xonali kod',
  })
  @IsString()
  @Matches(/^\d{5}$/, { message: "Kod 5 ta raqamdan iborat bo'lishi kerak" })
  code: string;
}
