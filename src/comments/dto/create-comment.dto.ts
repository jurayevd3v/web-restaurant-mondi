import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateCommentDto {
  @ApiProperty({
    example: 'restaurant',
    enum: ['restaurant', 'employee'],
    description: 'Type comment',
  })
  @IsIn(['restaurant', 'employee'])
  target_type: 'restaurant' | 'employee';

  @ApiPropertyOptional({
    example: 1,
    description: 'Employee ID (target_type = employee bo‘lsa majburiy)',
  })
  @ValidateIf(
    (o) =>
      o.target_type === 'employee' ||
      (o.target_id !== undefined && o.target_id !== null),
  )
  @IsInt()
  @Min(1)
  target_id?: number | null;

  @ApiPropertyOptional({
    example: 'John Doe',
    description: 'Customer full name',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  full_name?: string;

  @ApiProperty({ example: 'Comment', description: 'Customer comment' })
  @IsString()
  @MaxLength(255)
  comment: string;

  @ApiProperty({ example: 3, description: 'Customer rating' })
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 1 })
  @Min(1)
  @Max(5)
  rating: number;
}
