import { ApiPropertyOptional } from '@nestjs/swagger';
import { Allow } from 'class-validator';

export class BackgroundCreateDto {
  @ApiPropertyOptional({
    type: 'string',
    format: 'binary',
    description: 'Background image',
  })
  @Allow()
  image?: unknown;
}
