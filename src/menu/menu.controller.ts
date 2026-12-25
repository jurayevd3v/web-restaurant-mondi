import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UploadedFile,
} from '@nestjs/common';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { toPage } from '../common/pagination';
import { Auth } from '../decorators/auth.decorator';
import { ImageUpload } from '../files/image-upload';
import { MenuCreateDto } from './dto/menu-create.dto';
import { MenuUpdateDto } from './dto/menu-update.dto';
import { MenuService } from './menu.service';
import { Menu } from './models/menu.model';

@ApiTags('Menu')
@Controller('menu')
export class MenuController {
  constructor(private readonly service: MenuService) {}

  @ApiOperation({ summary: 'Menu create' })
  @ApiConsumes('multipart/form-data')
  @Auth()
  @Post()
  @ImageUpload()
  async create(
    @Body() createDto: MenuCreateDto,
    @UploadedFile() image: Express.Multer.File,
  ) {
    return this.service.create(createDto, image);
  }

  @ApiOperation({ summary: 'Menu view all' })
  @Get()
  async getAll() {
    return this.service.getAll();
  }

  @ApiOperation({ summary: 'Arxivdagi kategoriya va taomlar (panel)' })
  @Auth()
  @Get('archive')
  archive() {
    return this.service.archive();
  }

  @ApiOperation({ summary: 'Paginate menu' })
  @Get(':category_id/page')
  paginate(
    @Param('category_id', ParseIntPipe) category_id: number,
    @Query('page') page: string,
  ) {
    return this.service.paginate(category_id, toPage(page));
  }

  @ApiOperation({ summary: 'Menu view by ID' })
  @Get(':id')
  async getOne(@Param('id', ParseIntPipe) id: number): Promise<Menu> {
    return this.service.getPublic(id);
  }

  @ApiOperation({ summary: 'Menu delete by ID' })
  @Auth()
  @Delete(':id')
  async delOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.delOne(id);
  }

  @ApiOperation({ summary: 'Menu update by ID' })
  @ApiConsumes('multipart/form-data')
  @Auth()
  @Put(':id')
  @ImageUpload()
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: MenuUpdateDto,
    @UploadedFile() image: Express.Multer.File,
  ) {
    return this.service.update(id, updateDto, image);
  }
}
