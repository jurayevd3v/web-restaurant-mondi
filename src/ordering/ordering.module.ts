import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Admin } from '../admin/models/admin.model';
import { OrderingController, OrderingService } from './ordering.controller';
import { OrderingState } from './ordering.model';

@Module({
  imports: [SequelizeModule.forFeature([OrderingState, Admin])],
  controllers: [OrderingController],
  providers: [OrderingService],
  exports: [OrderingService],
})
export class OrderingModule {}
