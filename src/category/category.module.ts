import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { FilesModule } from '../files/files.module';
import { Menu } from '../menu/models/menu.model';
import { CategoryController } from './category.controller';
import { CategoryService } from './category.service';
import { Category } from './models/category.model';

@Module({
  imports: [SequelizeModule.forFeature([Category, Menu]), FilesModule],
  controllers: [CategoryController],
  providers: [CategoryService],
})
export class CategoryModule {}
