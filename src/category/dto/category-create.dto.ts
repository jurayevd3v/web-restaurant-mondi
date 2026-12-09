import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Allow, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { OptionalSort } from '../../common/dto-transforms';

export class CategoryCreateDto {
  @ApiProperty({ example: 'Name', description: 'Category name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({ example: 5, description: 'Category sort' })
  @OptionalSort()
  sort?: number;

  @ApiPropertyOptional({
    type: 'string',
    format: 'binary',
    description: 'Category image',
  })
  @Allow()
  image?: unknown;
}
