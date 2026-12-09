import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Category } from '../category/models/category.model';
import { FilesModule } from '../files/files.module';
import { MenuController } from './menu.controller';
import { MenuService } from './menu.service';
import { Menu } from './models/menu.model';

@Module({
  imports: [SequelizeModule.forFeature([Menu, Category]), FilesModule],
  controllers: [MenuController],
  providers: [MenuService],
})
export class MenuModule {}
