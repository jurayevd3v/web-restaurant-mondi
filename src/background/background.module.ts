import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { FilesModule } from '../files/files.module';
import { BackgroundController } from './background.controller';
import { BackgroundService } from './background.service';
import { Background } from './models/background.model';

@Module({
  imports: [SequelizeModule.forFeature([Background]), FilesModule],
  controllers: [BackgroundController],
  providers: [BackgroundService],
})
export class BackgroundModule {}
