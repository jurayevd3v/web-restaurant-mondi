import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ReservationsModule } from '../reservations/reservations.module';
import { TabletController, TabletService } from './tablet.controller';
import { TabletGuard } from './tablet.guard';
import { Tablet } from './tablet.model';

@Module({
  imports: [SequelizeModule.forFeature([Tablet]), ReservationsModule],
  controllers: [TabletController],
  providers: [TabletService, TabletGuard],
})
export class TabletModule {}
