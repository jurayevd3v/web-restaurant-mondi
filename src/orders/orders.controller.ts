import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ORDER_STAFF_ROLES } from '../admin/admin-roles';
import {
  AuthCustomer,
  CurrentCustomer,
  CustomerAuthGuard,
} from '../customer/customer-auth.guard';
import { Auth } from '../decorators/auth.decorator';
import { AuthUser, CurrentUser } from '../decorators/current-user.decorator';
import {
  CancelOrderDto,
  CreateOrderDto,
  DeliveryQuoteDto,
  UpdateOrderDto,
  UpdateOrderStatusDto,
} from './dto/order.dto';
import { CustomerReportsService } from './customer-reports.service';
import { OrdersAnalyticsService } from './orders-analytics.service';
import { OrdersService } from './orders.service';

@ApiTags('Orders — mijoz')
@Controller('orders')
export class OrdersController {
  constructor(private readonly service: OrdersService) {}

  @ApiOperation({
    summary: 'Buyurtma berish',
    description:
      "`customer_token` kerak (POST /customer/otp/verify). Narxlar serverda menyudan olinadi. Yetkazib berishda saqlangan manzil (`address_id`) yoki yozma manzil va lat/lng majburiy. Onlayn to'lov tanlansa javobda `pay_url` qaytadi.",
  })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Throttle({ long: { limit: 20, ttl: 60_000, blockDuration: 60_000 } })
  @Post()
  async create(
    @Body() dto: CreateOrderDto,
    @CurrentCustomer() customer: AuthCustomer,
  ) {
    const order = await this.service.createFromSite(customer, dto);
    return {
      message: 'Order created',
      order: await this.service.myOrder(order.id, customer),
    };
  }

  @ApiOperation({
    summary: 'Yetkazish narxi (savat uchun, tokensiz)',
    description:
      "Narxni Tez Yetkaz masofaga qarab belgilaydi. `exact: false` — hozircha taxminiy. `payment_methods` — yetkazib berishda mumkin bo'lgan to'lov usullari.",
  })
  @Throttle({ long: { limit: 20, ttl: 60_000, blockDuration: 60_000 } })
  @Get('delivery-quote')
  quote(@Query() query: DeliveryQuoteDto) {
    return this.service.quoteForSite(query.lat, query.lng);
  }

  @ApiOperation({ summary: 'Mening buyurtmalarim (oxirgi 50 ta)' })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('my')
  my(@CurrentCustomer() customer: AuthCustomer) {
    return this.service.myOrders(customer);
  }

  @ApiOperation({ summary: 'Mening buyurtmam (faqat o‘ziniki)' })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @Get('my/:id')
  myOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentCustomer() customer: AuthCustomer,
  ) {
    return this.service.myOrder(id, customer);
  }

  @ApiOperation({
    summary: 'Buyurtmani bekor qilish',
    description: "Faqat «kutilmoqda» holatida va to'lanmagan bo'lsa.",
  })
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard)
  @HttpCode(200)
  @Post('my/:id/cancel')
  cancel(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelOrderDto,
    @CurrentCustomer() customer: AuthCustomer,
  ) {
    return this.service.cancelMine(id, customer, dto.reason);
  }

  @ApiOperation({
    summary: 'Buyurtma holatini kuzatish (tokensiz)',
    description:
      "Buyurtma yaratilganda qaytgan `track_token` bo'yicha. Kalit 48 belgili tasodifiy qator — taxmin qilib bo'lmaydi.",
  })
  @Throttle({ long: { limit: 60, ttl: 60_000 } })
  @Get('track/:token')
  track(@Param('token') token: string) {
    return this.service.track(token);
  }
}

@ApiTags('Orders — xodimlar')
@Controller('staff/orders')
export class StaffOrdersController {
  constructor(
    private readonly service: OrdersService,
    private readonly reports: OrdersAnalyticsService,
    private readonly customerReports: CustomerReportsService,
  ) {}

  @ApiOperation({
    summary: 'Buyurtmalar ro‘yxati',
    description:
      'Filtrlar: status (vergul bilan), type, source, from, to (ISO sana), phone, page. OPERATOR, ADMIN, SUPER_ADMIN.',
  })
  @Auth(...ORDER_STAFF_ROLES)
  @Get()
  list(
    @Query('page') page?: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('source') source?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('phone') phone?: string,
  ) {
    return this.service.list({ page, status, type, source, from, to, phone });
  }

  @ApiOperation({
    summary: 'Tugallanmagan buyurtmalar (operator ekrani)',
    description: 'Har 5–10 soniyada so‘rab turish uchun yengil ro‘yxat.',
  })
  @Auth(...ORDER_STAFF_ROLES)
  @Get('active')
  active() {
    return this.service.active();
  }

  @ApiOperation({
    summary: 'Hisobot: buyurtmalar soni va tushum (ADMIN, SUPER_ADMIN)',
  })
  @Auth()
  @Get('stats')
  stats(@Query('from') from?: string, @Query('to') to?: string) {
    return this.service.stats(from, to);
  }

  @ApiOperation({
    summary: 'Kengaytirilgan statistika (ADMIN, SUPER_ADMIN)',
    description:
      "O'rtacha chek, oldingi davr bilan taqqoslash, kunlik grafik, soat va hafta kunlari, top taomlar, bosqichlar tezligi, yangi/qaytgan mijozlar. `type`: delivery, pickup, dine_in.",
  })
  @Auth()
  @Get('analytics')
  analytics(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('type') type?: string,
  ) {
    return this.reports.analytics(from, to, type);
  }

  @ApiOperation({
    summary:
      'Mijozlar hisoboti: kim, nima, qanday, qayerdan (ADMIN, SUPER_ADMIN)',
    description:
      '`sort`: spent (standart), orders, last. `q` — ism yoki telefon. `type`: delivery, pickup, dine_in. Sahifada 10 ta mijoz.',
  })
  @Auth()
  @Get('analytics/customers')
  customerReport(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('type') type?: string,
    @Query('q') q?: string,
    @Query('sort') sort?: string,
    @Query('page') page?: string,
  ) {
    return this.customerReports.customers({ from, to, type, q, sort, page });
  }

  @ApiOperation({
    summary: 'Kafega kelgan mehmonlar, kunma-kun (ADMIN, SUPER_ADMIN)',
    description:
      "Operator «Mehmon o'tirdi» yoki «Mehmon keldi» ni bosgan stollar bo'yicha hisoblanadi.",
  })
  @Auth()
  @Get('analytics/guests')
  guestReport(@Query('from') from?: string, @Query('to') to?: string) {
    return this.customerReports.guests(from, to);
  }

  @ApiOperation({
    summary: 'Excel uchun CSV (ADMIN, SUPER_ADMIN)',
    description:
      "`kind`: orders (buyurtmalar) yoki dishes (taomlar). Mijozning shaxsiy ma'lumotlari faylga kirmaydi.",
  })
  @Auth()
  @Get('export')
  async export(
    @Query('kind') kind?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('type') type?: string,
  ) {
    return new StreamableFile(await this.reports.csv(kind, from, to, type), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="mondi-${kind || 'orders'}.csv"`,
    });
  }

  @ApiOperation({
    summary: 'Buyurtma (tarixi va mumkin bo‘lgan keyingi holatlar bilan)',
  })
  @Auth(...ORDER_STAFF_ROLES)
  @Get(':id')
  getOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.getForStaff(id);
  }

  @ApiOperation({
    summary: 'Holatni o‘zgartirish',
    description:
      "pending → preparing → ready → on_the_way → delivered (olib ketish/kafeda: ready → delivered). Istalgan bosqichda cancelled. Yetkazib berish buyurtmasi preparing ga o'tganda Tez Yetkazga avtomatik yuboriladi. Onlayn to'lovli buyurtma to'lanmaguncha preparing ga o'tmaydi.",
  })
  @Auth(...ORDER_STAFF_ROLES)
  @Patch(':id/status')
  setStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.setStatus(id, dto, user);
  }

  @ApiOperation({
    summary: 'Yetkazish narxi yoki to‘lov usulini o‘zgartirish',
  })
  @Auth(...ORDER_STAFF_ROLES)
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOrderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.update(id, dto, user);
  }

  @ApiOperation({
    summary: 'Tez Yetkazga qayta yuborish',
    description:
      'Avtomatik yuborish muvaffaqiyatsiz bo‘lganda (`dispatch.status`: failed yoki not_configured).',
  })
  @Auth(...ORDER_STAFF_ROLES)
  @HttpCode(200)
  @Post(':id/dispatch')
  dispatch(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.redispatch(id, user);
  }
}
