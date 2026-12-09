import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { SequelizeModule } from '@nestjs/sequelize';
import { Admin } from '../admin/models/admin.model';
import { AdminSecretGuard } from '../guards/admin-secret.guard';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../guards/optional-jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { DbMigrationsService } from './db-migrations.service';

/** Guardlar va ularga kerakli JwtService / Admin modeli — barcha modullar uchun bitta joyda. */
@Global()
@Module({
  imports: [JwtModule.register({}), SequelizeModule.forFeature([Admin])],
  providers: [
    JwtAuthGuard,
    OptionalJwtAuthGuard,
    RolesGuard,
    AdminSecretGuard,
    DbMigrationsService,
  ],
  exports: [
    JwtModule,
    SequelizeModule,
    JwtAuthGuard,
    OptionalJwtAuthGuard,
    RolesGuard,
    AdminSecretGuard,
  ],
})
export class AuthCoreModule {}
