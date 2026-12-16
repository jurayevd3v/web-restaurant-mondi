import { Global, Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CustomerAuthGuard } from './customer-auth.guard';
import { CustomerController } from './customer.controller';
import { Customer } from './models/customer.model';
import { OtpCode } from './models/otp-code.model';
import { TelegramContactLink } from './models/telegram-contact.model';
import { OtpService } from './otp.service';

/** Mijoz, telefonni tasdiqlash (OTP) va mijoz tokeni guard'i — buyurtma va bron modullari uchun. */
@Global()
@Module({
  imports: [
    SequelizeModule.forFeature([Customer, OtpCode, TelegramContactLink]),
  ],
  controllers: [CustomerController],
  providers: [OtpService, CustomerAuthGuard],
  exports: [OtpService, CustomerAuthGuard, SequelizeModule],
})
export class CustomerModule {}
