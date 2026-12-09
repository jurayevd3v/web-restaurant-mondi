import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'crypto';

const digest = (v: string) => createHash('sha256').update(v).digest();

/**
 * Yangi admin yaratish faqat `x-admin-secret` sarlavhasi bilan.
 * ADMIN_CREATE_SECRET sozlanmagan (yoki 16 belgidan qisqa) bo'lsa endpoint butunlay yopiq.
 */
@Injectable()
export class AdminSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('ADMIN_CREATE_SECRET') ?? '';
    if (expected.length < 16) throw new NotFoundException();

    const given = context.switchToHttp().getRequest().headers['x-admin-secret'];
    if (
      typeof given !== 'string' ||
      !timingSafeEqual(digest(given), digest(expected))
    ) {
      throw new UnauthorizedException("Maxfiy kalit noto'g'ri");
    }
    return true;
  }
}
