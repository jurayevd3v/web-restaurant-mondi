import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { HallsModule } from '../halls/halls.module';
import { OrdersModule } from '../orders/orders.module';
import { Reservation } from './reservation.model';
import {
  ReservationsController,
  ReservationsService,
} from './reservations.controller';

@Module({
  imports: [
    SequelizeModule.forFeature([Reservation]),
    OrdersModule,
    HallsModule,
  ],
  controllers: [ReservationsController],
  providers: [ReservationsService],
})
export class ReservationsModule {}
