import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { OrdersModule } from '../orders/orders.module';
import { Reservation } from './reservation.model';
import {
  ReservationsController,
  ReservationsService,
} from './reservations.controller';

@Module({
  imports: [SequelizeModule.forFeature([Reservation]), OrdersModule],
  controllers: [ReservationsController],
  providers: [ReservationsService],
})
export class ReservationsModule {}
