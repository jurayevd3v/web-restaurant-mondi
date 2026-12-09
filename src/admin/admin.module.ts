import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Background } from '../background/models/background.model';
import { Category } from '../category/models/category.model';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [SequelizeModule.forFeature([Background, Category])],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
