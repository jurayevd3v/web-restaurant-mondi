import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module';
import {
  TezYetkazController,
  TezYetkazSignatureGuard,
} from './tez-yetkaz.controller';

@Module({
  imports: [OrdersModule],
  controllers: [TezYetkazController],
  providers: [TezYetkazSignatureGuard],
})
export class PartnersModule {}
