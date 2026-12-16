import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Menu } from '../menu/models/menu.model';
import { OrderItem } from './models/order-item.model';
import { OrderStatusLog } from './models/order-status-log.model';
import { Order } from './models/order.model';
import {
  CourierOrdersController,
  OrdersController,
  StaffOrdersController,
} from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [
    SequelizeModule.forFeature([Order, OrderItem, OrderStatusLog, Menu]),
  ],
  controllers: [
    OrdersController,
    StaffOrdersController,
    CourierOrdersController,
  ],
  providers: [OrdersService],
  exports: [OrdersService, SequelizeModule],
})
export class OrdersModule {}
