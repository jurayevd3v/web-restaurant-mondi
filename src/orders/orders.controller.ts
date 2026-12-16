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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsIn } from 'class-validator';
import { COURIER, ORDER_STAFF_ROLES } from '../admin/admin-roles';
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
  UpdateOrderDto,
  UpdateOrderStatusDto,
} from './dto/order.dto';
import { OrdersService } from './orders.service';

class CourierStatusDto {
  @IsIn(['on_the_way', 'delivered'])
  status: string;
}

@ApiTags('Orders — mijoz')
@Controller('orders')
export class OrdersController {
  constructor(private readonly service: OrdersService) {}

  @ApiOperation({
    summary: 'Buyurtma berish',
    description:
      "`customer_token` kerak (POST /customer/otp/verify). Har bir buyurtma oldidan telefon qayta tasdiqlanadi. Narxlar serverda menyudan olinadi. Yetkazib berishda yozma manzil va lat/lng majburiy. Onlayn to'lov tanlansa javobda `pay_url` qaytadi.",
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
  constructor(private readonly service: OrdersService) {}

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
      "pending → preparing → ready → on_the_way → delivered (olib ketish/kafeda: ready → delivered). Istalgan bosqichda cancelled. Onlayn to'lovli buyurtma to'lanmaguncha preparing ga o'tmaydi.",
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
    summary: 'Yetkazish narxi, kuryer yoki to‘lov usulini o‘zgartirish',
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
}

@ApiTags('Orders — kuryer')
@Controller('courier/orders')
export class CourierOrdersController {
  constructor(private readonly service: OrdersService) {}

  @ApiOperation({
    summary: 'Kuryer ekrani',
    description:
      '`mine` — o‘ziga biriktirilgan, `available` — hali hech kim olmagan buyurtmalar.',
  })
  @Auth(COURIER)
  @Get()
  board(@CurrentUser() user: AuthUser) {
    return this.service.courierBoard(user);
  }

  @ApiOperation({
    summary: 'Kuryerning yakunlangan buyurtmalari (oxirgi 50 ta)',
  })
  @Auth(COURIER)
  @Get('history')
  history(@CurrentUser() user: AuthUser) {
    return this.service.courierHistory(user);
  }

  @ApiOperation({ summary: 'Bo‘sh buyurtmani o‘ziga olish' })
  @Auth(COURIER)
  @HttpCode(200)
  @Post(':id/take')
  take(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.service.courierTake(id, user);
  }

  @ApiOperation({
    summary: 'O‘z buyurtmasini «yo‘lda» yoki «yetkazildi» qilish',
  })
  @Auth(COURIER)
  @Patch(':id/status')
  setStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CourierStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.courierSetStatus(id, dto.status, user);
  }
}
