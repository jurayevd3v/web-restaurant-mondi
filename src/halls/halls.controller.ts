import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ORDER_STAFF_ROLES } from '../admin/admin-roles';
import { Auth } from '../decorators/auth.decorator';
import { CreateHallDto, SaveHallDto } from './hall.dto';
import { HallsService } from './halls.service';

@ApiTags('Halls — zallar va stollar')
@Controller('halls')
export class HallsController {
  constructor(private readonly service: HallsService) {}

  @ApiOperation({ summary: 'Ochiq zallar va ulardagi narsalar (tokensiz)' })
  @Header('Cache-Control', 'public, max-age=30')
  @Get()
  list() {
    return this.service.publicHalls();
  }

  @ApiOperation({
    summary: 'Shu vaqtga band stollar',
    description: '`at` — ISO 8601. `except` — hisobga olinmaydigan bron ID si.',
  })
  @Get('busy')
  async busy(@Query('at') at?: string, @Query('except') except?: string) {
    const date =
      typeof at === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(at)
        ? new Date(at)
        : null;
    if (!date || Number.isNaN(date.getTime()))
      throw new BadRequestException(['at: ISO 8601 sana-vaqt majburiy']);
    const ex = except === undefined ? undefined : Number(except);
    if (ex !== undefined && !(Number.isInteger(ex) && ex > 0))
      throw new BadRequestException(['except: bron ID si (butun son)']);
    return { table_ids: await this.service.busyTableIds(date, ex) };
  }
}

@ApiTags('Halls — zallar va stollar')
@Controller('staff/halls')
export class StaffHallsController {
  constructor(private readonly service: HallsService) {}

  @ApiOperation({ summary: 'Barcha zallar, yashirinlari ham' })
  @Auth(...ORDER_STAFF_ROLES)
  @Get()
  list() {
    return this.service.staffHalls();
  }

  @ApiOperation({ summary: 'Zal yaratish (shablon bilan: items 30 tagacha)' })
  @Auth()
  @Post()
  create(@Body() dto: CreateHallDto) {
    return this.service.create(dto);
  }

  @ApiOperation({
    summary: 'Zalni to‘liq saqlash',
    description:
      'id li narsa yangilanadi, id siz — yaratiladi, ro‘yxatda yo‘q — o‘chiriladi. Javob tartibi so‘rov tartibida.',
  })
  @Auth()
  @Put(':id')
  save(@Param('id', ParseIntPipe) id: number, @Body() dto: SaveHallDto) {
    return this.service.save(id, dto);
  }

  @ApiOperation({ summary: 'Zalni o‘chirish' })
  @Auth()
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }
}
