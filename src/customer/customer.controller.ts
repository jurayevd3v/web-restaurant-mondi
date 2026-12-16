import {
  Body,
  Controller,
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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/sequelize';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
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
import { OtpRequestDto, OtpVerifyDto } from './dto/otp.dto';
import { Customer } from './models/customer.model';
import { OtpService } from './otp.service';

class CustomerBlockDto {
  @IsBoolean()
  is_blocked: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

@ApiTags('Customer')
@Controller('customer')
export class CustomerController {
  constructor(
    private readonly otp: OtpService,
    private readonly telegram: TelegramService,
    @InjectModel(Customer) private readonly customers: typeof Customer,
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
      "To'g'ri bo'lsa `customer_token` (30 daqiqa) qaytadi. Bitta tasdiq bitta buyurtma yoki bitta bron uchun ishlatiladi — keyingi buyurtma oldidan telefon qayta tasdiqlanadi. Bitta kodga 5 ta urinish.",
  })
  @Throttle({
    medium: { limit: 5, ttl: 10_000 },
    long: { limit: 15, ttl: 60_000, blockDuration: 10 * 60_000 },
  })
  @HttpCode(200)
  @Post('otp/verify')
  verify(@Body() dto: OtpVerifyDto) {
    return this.otp.verify(dto.phone, dto.code);
  }

  @ApiOperation({ summary: 'Tasdiqlash boti havolasi' })
  @Get('telegram')
  telegramInfo() {
    return { enabled: this.telegram.enabled, bot_url: this.telegram.botUrl };
  }

  @ApiOperation({ summary: 'Joriy mijoz (customer_token bilan)' })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('me')
  me(@CurrentCustomer() customer: AuthCustomer) {
    return {
      id: customer.id,
      phone: customer.phone,
      full_name: customer.full_name,
    };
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
    await customer.update({
      is_blocked: dto.is_blocked,
      block_reason: dto.is_blocked ? dto.reason ?? null : null,
    });
    return { message: 'Customer updated', customer };
  }
}
