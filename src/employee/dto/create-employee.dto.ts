import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsPhoneNumber,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateEmployeeDto {
  @ApiProperty({ example: 'John Doe', description: 'Employee full name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  full_name: string;

  @ApiPropertyOptional({
    example: '09-09-1999',
    description: 'Employee birthday',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  birthday?: string;

  @ApiProperty({
    example: '+998901234567',
    description: 'Employee phone number',
  })
  @IsString()
  @IsPhoneNumber('UZ')
  phone_number: string;

  @ApiProperty({ example: 'role', description: 'Employee role' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  role: string;
}
