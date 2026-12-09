import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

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
