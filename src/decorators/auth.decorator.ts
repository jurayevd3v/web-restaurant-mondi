import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from './roles-auth-decorator';

/** Faqat tizimga kirgan admin uchun: token tekshiriladi, keyin rol. */
export function Auth(...roles: string[]) {
  return applyDecorators(
    Roles(...(roles.length ? roles : ['ADMIN'])),
    UseGuards(JwtAuthGuard, RolesGuard),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: "Token yo'q yoki yaroqsiz" }),
  );
}
