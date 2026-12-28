import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { OrderingModule } from '../ordering/ordering.module';
import { Menu } from '../menu/models/menu.model';
import { DispatchService } from './dispatch.service';
import { OrderDispatch } from './models/order-dispatch.model';
import { OrderItem } from './models/order-item.model';
import { OrderStatusLog } from './models/order-status-log.model';
import { Order } from './models/order.model';
import { OrdersController, StaffOrdersController } from './orders.controller';
import { CustomerReportsService } from './customer-reports.service';
import { OrdersAnalyticsService } from './orders-analytics.service';
import { OrdersService } from './orders.service';
import { TezYetkazSyncService } from './tez-yetkaz-sync.service';

@Module({
  imports: [
    OrderingModule,
    SequelizeModule.forFeature([
      Order,
      OrderItem,
      OrderStatusLog,
      OrderDispatch,
      Menu,
    ]),
  ],
  controllers: [OrdersController, StaffOrdersController],
  providers: [
    OrdersService,
    OrdersAnalyticsService,
    CustomerReportsService,
    DispatchService,
    TezYetkazSyncService,
  ],
  exports: [OrdersService, TezYetkazSyncService, SequelizeModule],
})
export class OrdersModule {}
