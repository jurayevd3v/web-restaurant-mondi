import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { Auth } from '../decorators/auth.decorator';
import { AuthUser, CurrentUser } from '../decorators/current-user.decorator';
import { AdminSecretGuard } from '../guards/admin-secret.guard';
import { AdminService } from './admin.service';
import { AdminCreateDto } from './dto/admin-create.dto';
import { AdminLoginDto } from './dto/admin-login.dto';
import { ADminUpdateDto } from './dto/admin-update.dto';
import { Admin } from './models/admin.model';
import { SUPER_ADMIN } from './admin-roles';

@ApiTags('Admin')
@Controller('admin')
export class AdminController {
  constructor(private readonly service: AdminService) {}

  @ApiOperation({
    summary: 'Admin create (bosh admin tokeni bilan)',
    description:
      'Faqat SUPER_ADMIN. Yangi akkaunt ADMIN roli bilan yaratiladi.',
  })
  @Auth(SUPER_ADMIN)
  @Throttle({ long: { limit: 10, ttl: 60_000 } })
  @Post()
  async createBySuper(
    @Body() createDto: AdminCreateDto,
    @Req() req: Request,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.create(createDto, req, user);
  }

  @ApiOperation({
    summary: 'Admin create (x-admin-secret bilan)',
    description:
      "Birinchi adminni yaratish uchun. Tizimda bosh admin bo'lmasa, yaratilgan admin SUPER_ADMIN bo'ladi. ADMIN_CREATE_SECRET bo'sh bo'lsa endpoint yopiq (404).",
  })
  @ApiSecurity('admin-secret')
  @Throttle({ long: { limit: 5, ttl: 60_000, blockDuration: 15 * 60_000 } })
  @UseGuards(AdminSecretGuard)
  @Post('create')
  async create(@Body() createDto: AdminCreateDto, @Req() req: Request) {
    return this.service.create(createDto, req);
  }

  @ApiOperation({
    summary: 'Admin login',
    description:
      "Bitta IP dan daqiqasiga 10 ta urinish; bitta akkauntga ketma-ket 5 ta noto'g'ri parol — 15 daqiqa blok.",
  })
  @Throttle({
    short: { limit: 3, ttl: 1000 },
    long: { limit: 10, ttl: 60_000, blockDuration: 5 * 60_000 },
  })
  @Post('login')
  async login(
    @Body() loginDto: AdminLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.service.login(loginDto, req, res);
  }

  @ApiOperation({ summary: 'Admin logout' })
  @HttpCode(HttpStatus.OK)
  @Auth()
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.service.logout(user.id, res);
  }

  @ApiOperation({ summary: 'Admin refresh token (cookie orqali)' })
  @HttpCode(HttpStatus.OK)
  @Throttle({ long: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.service.refresh(req, res);
  }

  @ApiOperation({ summary: 'Admin refresh token (eski manzil)' })
  @HttpCode(HttpStatus.OK)
  @Throttle({ long: { limit: 30, ttl: 60_000 } })
  @Post('refresh/:id')
  async refreshById(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.service.refresh(req, res, id);
  }

  @ApiOperation({ summary: 'Joriy adminning profili' })
  @Auth()
  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    return this.service.me(user);
  }

  @ApiOperation({ summary: 'Admin view all' })
  @Auth()
  @Get()
  async getAll() {
    return this.service.getAll();
  }

  @ApiOperation({ summary: 'Admin view by ID' })
  @Auth()
  @Get(':id')
  async getOne(@Param('id', ParseIntPipe) id: number): Promise<Admin> {
    return this.service.getOne(id);
  }

  @ApiOperation({
    summary: 'Admin delete by ID',
    description:
      "Faqat SUPER_ADMIN. O'zini va boshqa bosh adminni o'chirib bo'lmaydi.",
  })
  @Auth(SUPER_ADMIN)
  @Delete(':id')
  async delete(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.delete(id, user);
  }

  @ApiOperation({
    summary: 'Admin update by ID',
    description:
      "O'z akkauntini har bir admin o'zgartiradi; boshqa adminni faqat SUPER_ADMIN. Login yoki parol o'zgarganda so'rov egasining joriy paroli (current_password) majburiy va egasining sessiyalari bekor bo'ladi.",
  })
  @Auth()
  @Throttle({ long: { limit: 10, ttl: 60_000 } })
  @Put(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: ADminUpdateDto,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.service.update(id, updateDto, res, user);
  }
}
