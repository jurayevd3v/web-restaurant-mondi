import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/sequelize';
import { CustomerSession } from './models/customer-session.model';
import { Customer } from './models/customer.model';
import { CustomerTokenPayload } from './otp.service';

export interface AuthCustomer {
  id: number;
  phone: string;
  full_name: string | null;
  /** Joriy kirish (customer_sessions.id). */
  sessionId: number;
}

const TOUCH_INTERVAL_MS = 60 * 60_000;

/**
 * Mijoz tokeni: telefon Telegram kodi bilan tasdiqlangach beriladi. Har so'rovda
 * bazadagi sessiya tekshiriladi — chiqish, bloklash yoki raqam egasi almashgach
 * token darhol ishlamay qoladi. Xodim tokeni bu yerda ishlamaydi va aksincha.
 */
@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @InjectModel(CustomerSession)
    private readonly sessions: typeof CustomerSession,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Tizimga kiring');
    }
    let payload: CustomerTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<CustomerTokenPayload>(token, {
        secret: this.config.getOrThrow<string>('CUSTOMER_TOKEN_KEY'),
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException('Sessiya muddati tugagan. Qayta kiring');
    }
    if (payload.type !== 'customer' || !payload.cid || !payload.sid) {
      throw new UnauthorizedException('Sessiya muddati tugagan. Qayta kiring');
    }
    const session = await this.sessions.findOne({
      where: { id: payload.sid, customer_id: payload.cid },
      include: [{ model: Customer }],
    });
    if (
      !session ||
      !session.customer ||
      session.revoked_at ||
      session.expires_at <= new Date()
    ) {
      throw new UnauthorizedException('Sessiya yopilgan. Qayta kiring');
    }
    const customer = session.customer;
    if (customer.is_blocked) {
      throw new ForbiddenException(
        "Buyurtma berish imkoniyati cheklangan. Kafe bilan bog'laning.",
      );
    }
    // "Oxirgi faollik" soatiga bir martadan ko'p yozilmaydi
    if (Date.now() - session.last_used_at.getTime() > TOUCH_INTERVAL_MS) {
      void this.sessions
        .update({ last_used_at: new Date() }, { where: { id: session.id } })
        .catch(() => undefined);
    }
    req.customer = {
      id: customer.id,
      phone: customer.phone,
      full_name: customer.full_name,
      sessionId: session.id,
    } satisfies AuthCustomer;
    return true;
  }
}

export const CurrentCustomer = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthCustomer =>
    ctx.switchToHttp().getRequest().customer,
);
