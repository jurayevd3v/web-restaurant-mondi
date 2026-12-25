import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Module,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SequelizeModule } from '@nestjs/sequelize';
import { Auth } from '../decorators/auth.decorator';
import { SiteEvent } from './site-event.model';
import { TrackDto } from './visits.dto';
import { VisitsService } from './visits.service';

@ApiTags('Sayt tashriflari')
@Controller()
export class VisitsController {
  constructor(private readonly service: VisitsService) {}

  @ApiOperation({
    summary: 'Saytdagi harakatlarni yozish (tokensiz)',
    description:
      "20 tagacha harakat bitta so'rovda. Shaxsiy ma'lumot yuborilmaydi va saqlanmaydi.",
  })
  @HttpCode(204)
  @Post('visits')
  track(@Body() dto: TrackDto, @Headers('user-agent') userAgent?: string) {
    return this.service.track(dto, userAgent);
  }

  @ApiOperation({ summary: 'Tashriflar hisoboti (ADMIN, SUPER_ADMIN)' })
  @Auth()
  @Get('staff/visits/stats')
  stats(@Query('from') from?: string, @Query('to') to?: string) {
    return this.service.stats(from, to);
  }
}

@Module({
  imports: [SequelizeModule.forFeature([SiteEvent])],
  controllers: [VisitsController],
  providers: [VisitsService],
})
export class VisitsModule {}
