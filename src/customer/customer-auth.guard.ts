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
import { Customer } from './models/customer.model';
import { CustomerTokenPayload } from './otp.service';

export interface AuthCustomer {
  id: number;
  phone: string;
  full_name: string | null;
  /** Shu sessiyani ochgan tasdiq (otp_codes.id). */
  otpId: number;
}

/**
 * Mijoz tokeni: telefon OTP bilan tasdiqlangach beriladi, 30 daqiqa amal qiladi.
 * Xodim tokeni bu yerda ishlamaydi (boshqa kalit va `type`), va aksincha.
 */
@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @InjectModel(Customer) private readonly customers: typeof Customer,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Telefon raqamingizni tasdiqlang');
    }
    let payload: CustomerTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<CustomerTokenPayload>(token, {
        secret: this.config.getOrThrow<string>('CUSTOMER_TOKEN_KEY'),
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException(
        'Sessiya muddati tugagan. Telefonni qayta tasdiqlang',
      );
    }
    if (payload.type !== 'customer' || !payload.cid || !payload.oid) {
      throw new UnauthorizedException("Token turi noto'g'ri");
    }
    const customer = await this.customers.findByPk(payload.cid);
    if (!customer) throw new UnauthorizedException('Mijoz topilmadi');
    if (customer.is_blocked) {
      throw new ForbiddenException(
        "Buyurtma berish imkoniyati cheklangan. Kafe bilan bog'laning.",
      );
    }
    req.customer = {
      id: customer.id,
      phone: customer.phone,
      full_name: customer.full_name,
      otpId: payload.oid,
    } satisfies AuthCustomer;
    return true;
  }
}

export const CurrentCustomer = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthCustomer =>
    ctx.switchToHttp().getRequest().customer,
);
