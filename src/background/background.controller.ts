import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UploadedFile,
} from '@nestjs/common';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '../decorators/auth.decorator';
import { ImageUpload } from '../files/image-upload';
import { BackgroundService } from './background.service';
import { BackgroundCreateDto } from './dto/background-create.dto';
import { Background } from './models/background.model';

@ApiTags('Background')
@Controller('background')
export class BackgroundController {
  constructor(private readonly service: BackgroundService) {}

  @ApiOperation({ summary: 'Background create' })
  @ApiConsumes('multipart/form-data')
  @Auth()
  @Post()
  @ImageUpload()
  async create(
    @Body() _dto: BackgroundCreateDto,
    @UploadedFile() image: Express.Multer.File,
  ) {
    return this.service.create(image);
  }

  @ApiOperation({ summary: 'Background view all' })
  @Get()
  async getAll() {
    return this.service.getAll();
  }

  @ApiOperation({ summary: 'Background view by ID' })
  @Get(':id')
  async getOne(@Param('id', ParseIntPipe) id: number): Promise<Background> {
    return this.service.getOne(id);
  }

  @ApiOperation({ summary: 'Background delete by ID' })
  @Auth()
  @Delete(':id')
  async delOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.delOne(id);
  }
}
