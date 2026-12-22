import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Reservation } from '../reservations/reservation.model';
import { HallsController, StaffHallsController } from './halls.controller';
import { Hall, HallItem } from './hall.model';
import { HallsService } from './halls.service';

@Module({
  imports: [SequelizeModule.forFeature([Hall, HallItem, Reservation])],
  controllers: [HallsController, StaffHallsController],
  providers: [HallsService],
  exports: [HallsService, SequelizeModule],
})
export class HallsModule {}
