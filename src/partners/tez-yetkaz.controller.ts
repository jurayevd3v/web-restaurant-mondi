import {
  CanActivate,
  Controller,
  ExecutionContext,
  HttpCode,
  Injectable,
  NotFoundException,
  Post,
  RawBodyRequest,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { createHmac, timingSafeEqual } from 'crypto';
import { Request } from 'express';
import { TezYetkazSyncService } from '../orders/tez-yetkaz-sync.service';

/**
 * `X-Yolda-Signature: sha256=<HMAC-SHA256(secret, xom tana)>`.
 * Secret .env da yo'q bo'lsa webhook butunlay yopiq (404).
 */
@Injectable()
export class TezYetkazSignatureGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const secret = (
      this.config.get<string>('TEZ_YETKAZ_WEBHOOK_SECRET') ?? ''
    ).trim();
    if (secret.length < 16) throw new NotFoundException();
    const req = context.switchToHttp().getRequest<RawBodyRequest<Request>>();
    const expected = Buffer.from(
      `sha256=${createHmac('sha256', secret)
        .update(req.rawBody ?? '')
        .digest('hex')}`,
    );
    const got = Buffer.from(String(req.headers['x-yolda-signature'] ?? ''));
    if (
      !req.rawBody?.length ||
      got.length !== expected.length ||
      !timingSafeEqual(got, expected)
    ) {
      throw new UnauthorizedException("Imzo noto'g'ri");
    }
    return true;
  }
}

@ApiTags('Partners — Tez Yetkaz')
@UseGuards(TezYetkazSignatureGuard)
@Controller('partners/tez-yetkaz')
export class TezYetkazController {
  constructor(private readonly sync: TezYetkazSyncService) {}

  // Tana DTO siz o'qiladi: ular yangi maydon qo'shsa webhook 400 bo'lib qolmasin
  @ApiOperation({
    summary: 'Tez Yetkaz webhook: buyurtma holati o‘zgardi',
    description:
      'Imzo majburiy. Takror yoki eskirgan hodisa xavfsiz: 200 va `applied: false`.',
  })
  @HttpCode(200)
  @Post('webhook')
  webhook(@Req() req: Request) {
    return this.sync.webhook(req.body as Record<string, unknown>);
  }
}
