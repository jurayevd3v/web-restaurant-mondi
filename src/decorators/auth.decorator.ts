import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { ALL_ADMIN_ROLES } from '../admin/admin-roles';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from './roles-auth-decorator';

/**
 * Faqat tizimga kirgan admin uchun: token tekshiriladi, keyin rol.
 * Rol berilmasa — har qanday admin (ADMIN yoki SUPER_ADMIN).
 */
export function Auth(...roles: string[]) {
  return applyDecorators(
    Roles(...(roles.length ? roles : ALL_ADMIN_ROLES)),
    UseGuards(JwtAuthGuard, RolesGuard),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: "Token yo'q yoki yaroqsiz" }),
  );
}
