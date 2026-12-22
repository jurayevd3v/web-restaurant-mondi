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
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { Auth } from '../decorators/auth.decorator';
import { AuthUser, CurrentUser } from '../decorators/current-user.decorator';
import { AdminService } from './admin.service';
import { AdminCreateDto } from './dto/admin-create.dto';
import {
  AdminLoginDto,
  AdminLoginResendDto,
  AdminLoginVerifyDto,
} from './dto/admin-login.dto';
import { ADminUpdateDto } from './dto/admin-update.dto';
import { Admin } from './models/admin.model';
import { STAFF_ROLES } from './admin-roles';

@ApiTags('Admin')
@Controller('admin')
export class AdminController {
  constructor(private readonly service: AdminService) {}

  @ApiOperation({
    summary: 'Xodim yaratish',
    description:
      'SUPER_ADMIN istalgan rolni (SUPER_ADMIN, ADMIN, OPERATOR), ADMIN faqat OPERATOR ni yaratadi. Login — telefon raqam.',
  })
  @Auth()
  @Throttle({ long: { limit: 10, ttl: 60_000 } })
  @Post()
  async create(
    @Body() createDto: AdminCreateDto,
    @Req() req: Request,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.create(createDto, req, user);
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

  @ApiOperation({
    summary: 'Super admin: Telegram kodini tekshirish',
    description:
      '`POST /admin/login` super admin uchun `two_factor: true` va `login_token` qaytaradi. Telegramga kelgan kod shu yerga yuboriladi; javob oddiy login javobi bilan bir xil. Bitta kirishga 5 ta urinish.',
  })
  @HttpCode(HttpStatus.OK)
  @Throttle({
    short: { limit: 3, ttl: 1000 },
    long: { limit: 10, ttl: 60_000, blockDuration: 5 * 60_000 },
  })
  @Post('login/verify')
  async loginVerify(
    @Body() dto: AdminLoginVerifyDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.service.verifyLoginCode(dto, req, res);
  }

  @ApiOperation({
    summary: 'Super admin: Telegram kodini qayta yuborish',
    description: 'Daqiqada 1 marta.',
  })
  @HttpCode(HttpStatus.OK)
  @Throttle({ long: { limit: 5, ttl: 60_000 } })
  @Post('login/resend')
  async loginResend(@Body() dto: AdminLoginResendDto) {
    return this.service.resendLoginCode(dto);
  }

  @ApiOperation({ summary: 'Chiqish (barcha rollar)' })
  @HttpCode(HttpStatus.OK)
  @Auth(...STAFF_ROLES)
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.service.logout(user.id, res);
  }

  @ApiOperation({ summary: 'Refresh token (cookie orqali)' })
  @HttpCode(HttpStatus.OK)
  @Throttle({ long: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.service.refresh(req, res);
  }

  @ApiOperation({ summary: 'Refresh token (eski manzil)' })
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

  @ApiOperation({ summary: 'Joriy xodimning profili (barcha rollar)' })
  @Auth(...STAFF_ROLES)
  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    return this.service.me(user);
  }

  @ApiOperation({
    summary: "Xodimlar ro'yxati",
    description:
      "SUPER_ADMIN hammani, ADMIN o'zini hamda OPERATOR larni ko'radi.",
  })
  @Auth()
  @Get()
  async getAll(@CurrentUser() user: AuthUser) {
    return this.service.getAll(user);
  }

  @ApiOperation({ summary: "Xodim (ID bo'yicha)" })
  @Auth()
  @Get(':id')
  async getOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ): Promise<Admin> {
    return this.service.getOneFor(id, user);
  }

  @ApiOperation({
    summary: "Xodimni o'chirish",
    description:
      "SUPER_ADMIN istalgan xodimni, ADMIN faqat OPERATOR ni. O'zini va asosiy super adminni o'chirib bo'lmaydi.",
  })
  @Auth()
  @Delete(':id')
  async delete(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.delete(id, user);
  }

  @ApiOperation({
    summary: "Xodimni o'zgartirish",
    description:
      "O'z akkauntini har bir xodim o'zgartiradi (barcha rollar); boshqasini faqat uning rolini boshqara oladigan xodim. Login yoki parol o'zgarganda so'rov egasining joriy paroli (current_password) majburiy.",
  })
  @Auth(...STAFF_ROLES)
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
