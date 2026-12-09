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
import { CategoryService } from './category.service';
import { CategoryCreateDto } from './dto/category-create.dto';
import { CategoryUpdateDto } from './dto/category-update.dto';
import { Category } from './models/category.model';

@ApiTags('Category')
@Controller('category')
export class CategoryController {
  constructor(private readonly service: CategoryService) {}

  @ApiOperation({ summary: 'Category create' })
  @ApiConsumes('multipart/form-data')
  @Auth()
  @Post()
  @ImageUpload()
  async create(
    @Body() createDto: CategoryCreateDto,
    @UploadedFile() image: Express.Multer.File,
  ) {
    return this.service.create(createDto, image);
  }

  @ApiOperation({ summary: 'Category view all' })
  @Get()
  async getAll() {
    return this.service.getAll();
  }

  @ApiOperation({ summary: 'Paginate menu' })
  @Get(':category_id/page')
  paginate(
    @Param('category_id', ParseIntPipe) category_id: number,
    @Query('page') page: string,
  ) {
    return this.service.paginate(category_id, toPage(page));
  }

  @ApiOperation({ summary: 'Category view by ID' })
  @Get(':id')
  async getOne(@Param('id', ParseIntPipe) id: number): Promise<Category> {
    return this.service.getOne(id);
  }

  @ApiOperation({ summary: 'Category delete by ID' })
  @Auth()
  @Delete(':id')
  async delOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.delOne(id);
  }

  @ApiOperation({ summary: 'Category update by ID' })
  @ApiConsumes('multipart/form-data')
  @Auth()
  @Put(':id')
  @ImageUpload()
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: CategoryUpdateDto,
    @UploadedFile() image: Express.Multer.File,
  ) {
    return this.service.update(id, updateDto, image);
  }
}
