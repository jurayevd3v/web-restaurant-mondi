import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Background } from '../background/models/background.model';
import { Category } from '../category/models/category.model';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminTwoFactorService } from './admin-2fa.service';
import { AdminLoginChallenge } from './models/admin-login-challenge.model';
import { Admin } from './models/admin.model';

@Module({
  imports: [
    SequelizeModule.forFeature([
      Background,
      Category,
      Admin,
      AdminLoginChallenge,
    ]),
  ],
  controllers: [AdminController],
  providers: [AdminService, AdminTwoFactorService],
})
export class AdminModule {}
