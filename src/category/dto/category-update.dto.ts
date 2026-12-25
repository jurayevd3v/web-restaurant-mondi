import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { OptionalBool } from '../../common/dto-transforms';
import { CategoryCreateDto } from './category-create.dto';

export class CategoryUpdateDto extends PartialType(CategoryCreateDto) {
  @ApiPropertyOptional({
    description: 'true — taomlari bilan arxivga, false — qaytarish',
  })
  @OptionalBool()
  is_archived?: boolean;
}
