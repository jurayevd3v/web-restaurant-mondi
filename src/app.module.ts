import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { SequelizeModule } from '@nestjs/sequelize';
import { ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module';
import { Admin } from './admin/models/admin.model';
import { AuthCoreModule } from './auth-core/auth-core.module';
import { BackgroundModule } from './background/background.module';
import { Background } from './background/models/background.model';
import { CategoryModule } from './category/category.module';
import { Category } from './category/models/category.model';
import { CommentsModule } from './comments/comments.module';
import { Comment } from './comments/models/comment.model';
import { EmployeeModule } from './employee/employee.module';
import { Employee } from './employee/models/employee.model';
import { FilesModule } from './files/files.module';
import { AppThrottlerGuard } from './guards/app-throttler.guard';
import { MenuModule } from './menu/menu.module';
import { CustomerModule } from './customer/customer.module';
import { OrderingModule } from './ordering/ordering.module';
import { OrdersModule } from './orders/orders.module';
import { PartnersModule } from './partners/partners.module';
import { PaymentsModule } from './payments/payments.module';
import { ReservationsModule } from './reservations/reservations.module';
import { TelegramModule } from './telegram/telegram.module';
import { RealtimeModule } from './realtime/realtime.module';
import { Menu } from './menu/models/menu.model';
import { HallsModule } from './halls/halls.module';
import { TabletModule } from './tablet/tablet.module';
import { ThemeModule } from './theme/theme.module';
import { VisitsModule } from './visits/visits.module';

@Module({
  imports: [
    ConfigModule.forRoot({ envFilePath: '.env', isGlobal: true }),

    /**
     * Uch bosqichli so'rov cheklovi (har bir IP uchun):
     *  - short:  1 soniyada 20 ta   — keskin "burst" hujumlarga qarshi
     *  - medium: 10 soniyada 100 ta
     *  - long:   1 daqiqada 300 ta  — oshsa IP 5 daqiqaga bloklanadi
     * Login, admin yaratish va izoh qoldirishda bundan qattiqroq limitlar bor.
     */
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            name: 'short',
            ttl: 1000,
            limit: Number(config.get('THROTTLE_PER_SECOND')) || 20,
          },
          {
            name: 'medium',
            ttl: 10_000,
            limit: Number(config.get('THROTTLE_PER_10_SECONDS')) || 100,
          },
          {
            name: 'long',
            ttl: 60_000,
            limit: Number(config.get('THROTTLE_PER_MINUTE')) || 300,
            blockDuration:
              (Number(config.get('THROTTLE_BLOCK_MINUTES')) || 5) * 60_000,
          },
        ],
      }),
    }),

    SequelizeModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        dialect: 'postgres' as const,
        host: config.get<string>('POSTGRES_HOST', 'localhost'),
        port: Number(config.get('POSTGRES_PORT')) || 5432,
        username: config.getOrThrow<string>('POSTGRES_USER'),
        password: String(config.getOrThrow('POSTGRES_PASS')),
        database: config.getOrThrow<string>('POSTGRES_DB'),
        models: [Admin, Background, Category, Menu, Employee, Comment],
        autoLoadModels: true,
        // Faqat yo'q jadvallarni yaratadi; mavjud jadvalni o'zgartirmaydi (alter o'chiq).
        // Yangi ustunlar: src/auth-core/db-migrations.service.ts
        synchronize: true,
        sync: { alter: false, force: false },
        logging: false,
        pool: { max: 10, min: 1, acquire: 30_000, idle: 10_000 },
        dialectOptions: {
          // Bitta og'ir so'rov bazani band qilib qo'ymasligi uchun
          statement_timeout: 15_000,
          idle_in_transaction_session_timeout: 30_000,
        },
      }),
    }),

    AuthCoreModule,
    TelegramModule,
    RealtimeModule,
    CustomerModule,
    FilesModule,
    AdminModule,
    BackgroundModule,
    CategoryModule,
    MenuModule,
    EmployeeModule,
    CommentsModule,
    OrderingModule,
    OrdersModule,
    ReservationsModule,
    PaymentsModule,
    PartnersModule,
    HallsModule,
    TabletModule,
    ThemeModule,
    VisitsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: AppThrottlerGuard }],
})
export class AppModule {}
