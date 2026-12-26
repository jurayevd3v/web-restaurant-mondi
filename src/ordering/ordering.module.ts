import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Admin } from '../admin/models/admin.model';
import { OrderingController, OrderingService } from './ordering.controller';
import { OrderingState } from './ordering.model';
import { PartnerPauseService } from './partner-pause.service';
import { TezYetkazClient } from '../orders/tez-yetkaz.client';

@Module({
  imports: [SequelizeModule.forFeature([OrderingState, Admin])],
  controllers: [OrderingController],
  providers: [OrderingService, PartnerPauseService, TezYetkazClient],
  exports: [OrderingService, TezYetkazClient],
})
export class OrderingModule {}
