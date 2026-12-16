import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Allow,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  BlankToUndefined,
  OptionalBool,
  OptionalSort,
  ToInt,
} from '../../common/dto-transforms';

export class MenuCreateDto {
  @ApiProperty({ example: 'Name', description: 'Menu name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiProperty({ example: '1000', description: 'Menu price' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  price: string;

  @ApiPropertyOptional({ example: '60', description: 'Menu discount' })
  @BlankToUndefined()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  discount?: string;

  @ApiPropertyOptional({ example: true, description: 'Menu type' })
  @OptionalBool()
  type?: boolean;

  @ApiPropertyOptional({ example: false, description: 'Menu new' })
  @OptionalBool()
  new?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: "false — taom vaqtincha yo'q (buyurtma qilib bo'lmaydi)",
  })
  @OptionalBool()
  is_available?: boolean;

  @ApiPropertyOptional({ example: 'Info', description: 'Menu description' })
  @BlankToUndefined()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({
    type: 'string',
    format: 'binary',
    description: 'Menu image',
  })
  @Allow()
  image?: unknown;

  @ApiPropertyOptional({ example: 1, description: 'Menu sort' })
  @OptionalSort()
  sort?: number;

  @ApiProperty({ example: 1, description: 'Category ID' })
  @ToInt()
  @IsInt()
  @Min(1)
  category_id: number;
}
