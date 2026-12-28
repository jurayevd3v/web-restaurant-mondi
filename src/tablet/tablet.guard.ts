import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { createHash } from 'crypto';
import { Request } from 'express';
import { Tablet } from './tablet.model';

export const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

type TabletRequest = Request & { tablet?: Tablet };

@Injectable()
export class TabletGuard implements CanActivate {
  constructor(@InjectModel(Tablet) private readonly tablets: typeof Tablet) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<TabletRequest>();
    const token = /^Bearer (tab_[A-Za-z0-9_-]{43})$/.exec(
      req.headers.authorization ?? '',
    )?.[1];
    const tablet = token
      ? await this.tablets.findOne({
          where: { token_hash: hashToken(token), is_active: true },
        })
      : null;
    if (!tablet)
      throw new UnauthorizedException({
        message: 'Planshet ulanmagan. Xodim qaytadan kirishi kerak.',
        error: 'TabletUnknown',
      });
    req.tablet = tablet;
    return true;
  }
}

export const CurrentTablet = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<TabletRequest>().tablet,
);
