import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * So'rovlar IP bo'yicha cheklanadi. `trust proxy` sozlangani uchun `req.ip`
 * nginx ortidagi haqiqiy mijoz IP sini beradi (X-Forwarded-For ni qo'lda
 * o'qimaymiz — uni soxtalashtirish oson).
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    return req.ip || req.socket?.remoteAddress || 'unknown';
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType<string>() !== 'http') return true;
    return super.canActivate(context);
  }
}
