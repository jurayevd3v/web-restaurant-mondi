import { Controller, Get, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SequelizeModule } from '@nestjs/sequelize';
import { OrdersModule } from '../orders/orders.module';
import { ClickController } from './click.controller';
import { paymeConfig, clickConfig } from './payment-config';
import { PaymentTransaction } from './payment-transaction.model';
import { PaymeController } from './payme.controller';

@ApiTags('Payments')
@Controller('payments')
class PaymentMethodsController {
  constructor(private readonly config: ConfigService) {}

  @ApiOperation({
    summary: 'Mavjud to‘lov usullari',
    description:
      "Payme / Click kalitlari .env ga yozilgan bo'lsa `true` — sayt shunga qarab tugmalarni ko'rsatadi.",
  })
  @Get('methods')
  methods() {
    return {
      cash: true,
      card_on_delivery: true,
      payme: !!paymeConfig(this.config),
      click: !!clickConfig(this.config),
    };
  }
}

@Module({
  imports: [SequelizeModule.forFeature([PaymentTransaction]), OrdersModule],
  controllers: [PaymentMethodsController, PaymeController, ClickController],
})
export class PaymentsModule {}
