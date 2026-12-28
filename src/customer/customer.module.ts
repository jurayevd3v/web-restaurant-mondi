import { Global, Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CustomerAuthGuard } from './customer-auth.guard';
import { CustomerHistoryService } from './customer-history.service';
import { CustomerController } from './customer.controller';
import { CustomerAddress } from './models/customer-address.model';
import { CustomerSession } from './models/customer-session.model';
import { Customer } from './models/customer.model';
import { OtpCode } from './models/otp-code.model';
import { TelegramContactLink } from './models/telegram-contact.model';
import { OtpService } from './otp.service';
import { TelegramLoginService } from './telegram-login.service';

/** Mijoz, telefonni tasdiqlash (OTP) va mijoz tokeni guard'i — buyurtma va bron modullari uchun. */
@Global()
@Module({
  imports: [
    SequelizeModule.forFeature([
      Customer,
      OtpCode,
      TelegramContactLink,
      CustomerSession,
      CustomerAddress,
    ]),
  ],
  controllers: [CustomerController],
  providers: [
    OtpService,
    TelegramLoginService,
    CustomerAuthGuard,
    CustomerHistoryService,
  ],
  exports: [OtpService, CustomerAuthGuard, SequelizeModule],
})
export class CustomerModule {}
