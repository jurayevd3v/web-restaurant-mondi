import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Admin } from '../admin/models/admin.model';
import { HallsModule } from '../halls/halls.module';
import { OrderingModule } from '../ordering/ordering.module';
import { OrdersModule } from '../orders/orders.module';
import { Reservation } from './reservation.model';
import {
  ReservationsController,
  ReservationsService,
} from './reservations.controller';

@Module({
  imports: [
    SequelizeModule.forFeature([Reservation, Admin]),
    OrderingModule,
    OrdersModule,
    HallsModule,
  ],
  controllers: [ReservationsController],
  providers: [ReservationsService],
  exports: [ReservationsService],
})
export class ReservationsModule {}
