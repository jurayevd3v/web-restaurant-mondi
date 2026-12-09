import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../decorators/current-user.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';

/**
 * Ochiq endpointlar uchun: yaroqli admin tokeni bo'lsa `req.user` ni to'ldiradi,
 * bo'lmasa so'rovni mehmon sifatida o'tkazadi. Servis shunga qarab maxfiy
 * maydonlarni (telefon, tug'ilgan kun) beradi yoki yashiradi.
 */
@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  constructor(private readonly jwtGuard: JwtAuthGuard) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    req.user = undefined;
    if (req.headers.authorization) {
      try {
        req.user = await this.jwtGuard.authenticate(req);
      } catch {
        // yaroqsiz token — mehmon
      }
    }
    return true;
  }
}
