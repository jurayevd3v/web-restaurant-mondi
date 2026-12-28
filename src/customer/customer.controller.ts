import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { InjectModel } from '@nestjs/sequelize';
import { Throttle } from '@nestjs/throttler';
import {
  IsBoolean,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Request } from 'express';
import { Op } from 'sequelize';
import { ORDER_STAFF_ROLES } from '../admin/admin-roles';
import { PAGE_SIZE, paginated, toPage } from '../common/pagination';
import { Auth } from '../decorators/auth.decorator';
import { TelegramService } from '../telegram/telegram.service';
import {
  AuthCustomer,
  CurrentCustomer,
  CustomerAuthGuard,
} from './customer-auth.guard';
import { CustomerHistoryService } from './customer-history.service';
import { OtpRequestDto, OtpVerifyDto, TelegramLoginDto } from './dto/otp.dto';
import { CustomerAddress } from './models/customer-address.model';
import { Customer } from './models/customer.model';
import { TelegramContactLink } from './models/telegram-contact.model';
import { OtpService } from './otp.service';
import { TelegramLoginService } from './telegram-login.service';

class CustomerBlockDto {
  @IsBoolean()
  is_blocked: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

class UpdateProfileDto {
  @ApiProperty({ example: 'Ali Valiyev' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  full_name: string;
}

class AddressDto {
  @ApiProperty({ example: 'Uy', description: 'Manzil nomi' })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  title: string;

  @ApiProperty({ example: 'Guliston sh., 4-mikrorayon, 12-uy, 5-xonadon' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  address: string;

  @ApiProperty({ example: 40.495 })
  @IsLatitude()
  lat: number;

  @ApiProperty({ example: 68.79 })
  @IsLongitude()
  lng: number;
}

class LogoutDto {
  @ApiPropertyOptional({ description: 'true — barcha qurilmalardan chiqish' })
  @IsOptional()
  @IsBoolean()
  all?: boolean;
}

const MAX_ADDRESSES = 10;

@ApiTags('Customer')
@Controller('customer')
export class CustomerController {
  constructor(
    private readonly otp: OtpService,
    private readonly telegram: TelegramService,
    private readonly telegramLogin: TelegramLoginService,
    private readonly histories: CustomerHistoryService,
    @InjectModel(Customer) private readonly customers: typeof Customer,
    @InjectModel(CustomerAddress)
    private readonly addresses: typeof CustomerAddress,
    @InjectModel(TelegramContactLink)
    private readonly links: typeof TelegramContactLink,
  ) {}

  @ApiOperation({
    summary: 'Telefonni tasdiqlash kodini so‘rash (Telegram bot orqali)',
    description:
      "Javob: `status: sent` — 5 xonali kod mijozning Telegramiga yuborildi; `status: telegram_required` — mijoz `bot_url` dagi botni ochib «Raqamni yuborish» tugmasini bosishi kerak, kod o'sha zahoti botga keladi. Bitta raqamga daqiqada 1 ta, soatiga 5 ta kod.",
  })
  @Throttle({
    medium: { limit: 5, ttl: 10_000 },
    long: { limit: 10, ttl: 60_000, blockDuration: 10 * 60_000 },
  })
  @HttpCode(200)
  @Post('otp/request')
  request(@Body() dto: OtpRequestDto, @Req() req: Request) {
    return this.otp.request(dto.phone, req.ip);
  }

  @ApiOperation({
    summary: 'Kodni tekshirish',
    description:
      "To'g'ri bo'lsa shu qurilma uchun sessiya ochiladi va `customer_token` (30 kun) qaytadi. Shu token bilan buyurtma, bron va profil ishlaydi — har safar kod so'ralmaydi. Bitta kodga 5 ta urinish.",
  })
  @Throttle({
    medium: { limit: 5, ttl: 10_000 },
    long: { limit: 15, ttl: 60_000, blockDuration: 10 * 60_000 },
  })
  @HttpCode(200)
  @Post('otp/verify')
  verify(@Body() dto: OtpVerifyDto, @Req() req: Request) {
    return this.otp.verify(dto.phone, dto.code, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @ApiOperation({ summary: 'Tasdiqlash boti havolasi' })
  @Get('telegram')
  telegramInfo() {
    return {
      enabled: this.telegram.enabled,
      bot_url: this.telegram.botUrl,
      login_enabled: this.telegramLogin.enabled,
    };
  }

  @ApiOperation({
    summary: 'Telegram orqali kirish: 1-qadam',
    description:
      "Javobdagi `url` ni shu oynada oching, `state` ni sessionStorage'da saqlang. Telegram mijozni saytga `code` va `state` bilan qaytaradi.",
  })
  @Throttle({
    medium: { limit: 5, ttl: 10_000 },
    long: { limit: 15, ttl: 60_000 },
  })
  @HttpCode(200)
  @Post('telegram/start')
  telegramStart() {
    return this.telegramLogin.start();
  }

  @ApiOperation({
    summary: 'Telegram orqali kirish: 2-qadam',
    description:
      "Javob `otp/verify` niki bilan bir xil, qo'shimcha `telegram_name` — ism maydonini to'ldirib qo'yish uchun.",
  })
  @Throttle({
    medium: { limit: 5, ttl: 10_000 },
    long: { limit: 15, ttl: 60_000 },
  })
  @HttpCode(200)
  @Post('telegram/finish')
  telegramFinish(@Body() dto: TelegramLoginDto, @Req() req: Request) {
    return this.telegramLogin.finish(dto.code, dto.state, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  // ---------- Profil ----------

  @ApiOperation({
    summary: "Mening profilim: ma'lumotlar va saqlangan manzillar",
  })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('me')
  async me(@CurrentCustomer() customer: AuthCustomer) {
    const [addresses, link, row] = await Promise.all([
      this.addresses.findAll({
        where: { customer_id: customer.id },
        attributes: ['id', 'title', 'address', 'lat', 'lng'],
        order: [['id', 'ASC']],
      }),
      this.links.findByPk(customer.phone, { attributes: ['username'] }),
      this.customers.findByPk(customer.id, { attributes: ['createdAt'] }),
    ]);
    return {
      id: customer.id,
      phone: customer.phone,
      full_name: customer.full_name,
      phone_verified: true,
      telegram_username: link?.username ?? null,
      addresses,
      created_at: row?.createdAt ?? null,
    };
  }

  @ApiOperation({ summary: "F.I.O. ni o'zgartirish" })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Put('me')
  async updateMe(
    @CurrentCustomer() customer: AuthCustomer,
    @Body() dto: UpdateProfileDto,
  ) {
    await this.customers.update(
      { full_name: dto.full_name.trim() },
      { where: { id: customer.id } },
    );
    return this.me({ ...customer, full_name: dto.full_name.trim() });
  }

  @ApiOperation({
    summary: 'Sessiyani uzaytirish',
    description:
      'Sayt ochilganda chaqiring: muddat yana 30 kunga suriladi va yangi `customer_token` qaytadi.',
  })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Throttle({ long: { limit: 20, ttl: 60_000 } })
  @HttpCode(200)
  @Post('session/refresh')
  refresh(@CurrentCustomer() customer: AuthCustomer) {
    return this.otp.refresh(customer.id, customer.sessionId);
  }

  @ApiOperation({
    summary: 'Chiqish',
    description: '`all: true` — barcha qurilmalardan chiqish.',
  })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @HttpCode(200)
  @Post('logout')
  async logout(
    @CurrentCustomer() customer: AuthCustomer,
    @Body() dto: LogoutDto,
  ) {
    if (dto.all) await this.otp.revokeAll(customer.id);
    else await this.otp.revoke(customer.id, customer.sessionId);
    return { message: 'Logged out' };
  }

  @ApiOperation({ summary: 'Kirilgan qurilmalar' })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('sessions')
  async sessions(@CurrentCustomer() customer: AuthCustomer) {
    const rows = await this.otp.listSessions(customer.id);
    return rows.map((s) => ({
      id: s.id,
      user_agent: s.user_agent,
      last_used_at: s.last_used_at,
      created_at: s.createdAt,
      current: s.id === customer.sessionId,
    }));
  }

  @ApiOperation({
    summary: "Bitta qurilmadagi kirishni yopish (faqat o'ziniki)",
  })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Delete('sessions/:id')
  async revokeSession(
    @Param('id', ParseIntPipe) id: number,
    @CurrentCustomer() customer: AuthCustomer,
  ) {
    if (!(await this.otp.revoke(customer.id, id))) {
      throw new NotFoundException('Sessiya topilmadi');
    }
    return { message: 'Session closed' };
  }

  // ---------- Saqlangan manzillar ----------

  @ApiOperation({ summary: "Manzil qo'shish (ko'pi bilan 10 ta)" })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Post('addresses')
  async addAddress(
    @CurrentCustomer() customer: AuthCustomer,
    @Body() dto: AddressDto,
  ) {
    const count = await this.addresses.count({
      where: { customer_id: customer.id },
    });
    if (count >= MAX_ADDRESSES) {
      throw new BadRequestException(
        `Ko'pi bilan ${MAX_ADDRESSES} ta manzil saqlash mumkin`,
      );
    }
    const row = await this.addresses.create({
      customer_id: customer.id,
      title: dto.title.trim(),
      address: dto.address.trim(),
      lat: dto.lat,
      lng: dto.lng,
    });
    return {
      id: row.id,
      title: row.title,
      address: row.address,
      lat: row.lat,
      lng: row.lng,
    };
  }

  @ApiOperation({ summary: "Manzilni o'zgartirish (faqat o'ziniki)" })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Put('addresses/:id')
  async updateAddress(
    @Param('id', ParseIntPipe) id: number,
    @CurrentCustomer() customer: AuthCustomer,
    @Body() dto: AddressDto,
  ) {
    const row = await this.addresses.findOne({
      where: { id, customer_id: customer.id },
    });
    if (!row) throw new NotFoundException('Manzil topilmadi');
    await row.update({
      title: dto.title.trim(),
      address: dto.address.trim(),
      lat: dto.lat,
      lng: dto.lng,
    });
    return {
      id: row.id,
      title: row.title,
      address: row.address,
      lat: row.lat,
      lng: row.lng,
    };
  }

  @ApiOperation({ summary: "Manzilni o'chirish (faqat o'ziniki)" })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Delete('addresses/:id')
  async deleteAddress(
    @Param('id', ParseIntPipe) id: number,
    @CurrentCustomer() customer: AuthCustomer,
  ) {
    const deleted = await this.addresses.destroy({
      where: { id, customer_id: customer.id },
    });
    if (!deleted) throw new NotFoundException('Manzil topilmadi');
    return { message: 'Address deleted' };
  }

  // ---------- Xodimlar uchun ----------

  @ApiOperation({
    summary: 'Mijozlar ro‘yxati (telefon yoki ism bo‘yicha qidiruv)',
  })
  @Auth(...ORDER_STAFF_ROLES)
  @Get()
  async list(@Query('page') page: string, @Query('q') q?: string) {
    const p = toPage(page);
    const term = (q ?? '')
      .trim()
      .slice(0, 50)
      .replace(/[%_\\]/g, '');
    const { rows, count } = await this.customers.findAndCountAll({
      where: term
        ? {
            [Op.or]: [
              { phone: { [Op.like]: `%${term}%` } },
              { full_name: { [Op.iLike]: `%${term}%` } },
            ],
          }
        : {},
      order: [['id', 'DESC']],
      offset: (p - 1) * PAGE_SIZE,
      limit: PAGE_SIZE,
    });
    return paginated('Customers retrieved successfully', rows, p, count);
  }

  @ApiOperation({
    summary: 'Mijozning butun tarixi: buyurtmalar va bronlar birga',
    description:
      'Yangisi tepada. `kind`: delivery, pickup, dine_in, booking (bo‘sh — hammasi). `summary` — har turdan nechta va yetkazilgan buyurtmalar summasi. OPERATOR, ADMIN, SUPER_ADMIN.',
  })
  @Auth(...ORDER_STAFF_ROLES)
  @Get(':id/history')
  history(
    @Param('id', ParseIntPipe) id: number,
    @Query('page') page?: string,
    @Query('kind') kind?: string,
  ) {
    return this.histories.history(id, page, kind);
  }

  @ApiOperation({
    summary: 'Mijozni bloklash / blokdan chiqarish',
    description:
      'Soxta buyurtma bergan mijoz boshqa buyurtma bera olmaydi. ADMIN va SUPER_ADMIN.',
  })
  @Auth()
  @Put(':id/block')
  async block(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CustomerBlockDto,
  ) {
    const customer = await this.customers.findByPk(id);
    if (!customer) throw new NotFoundException('Mijoz topilmadi');
    if (dto.is_blocked) await this.otp.revokeAll(customer.id);
    await customer.update({
      is_blocked: dto.is_blocked,
      block_reason: dto.is_blocked ? dto.reason ?? null : null,
    });
    return { message: 'Customer updated', customer };
  }
}
