import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module';
import { TezYetkazController, TezYetkazGuard } from './tez-yetkaz.controller';

@Module({
  imports: [OrdersModule],
  controllers: [TezYetkazController],
  providers: [TezYetkazGuard],
})
export class PartnersModule {}
