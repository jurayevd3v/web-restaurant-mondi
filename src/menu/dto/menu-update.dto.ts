import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { OptionalBool } from '../../common/dto-transforms';
import { MenuCreateDto } from './menu-create.dto';

export class MenuUpdateDto extends PartialType(MenuCreateDto) {
  @ApiPropertyOptional({ description: 'true — arxivga, false — qaytarish' })
  @OptionalBool()
  is_archived?: boolean;
}
