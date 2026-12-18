import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/sequelize';
import { Request } from 'express';
import { Admin } from '../admin/models/admin.model';
import { AuthUser } from '../decorators/current-user.decorator';

export interface AccessPayload {
  id: number;
  role: string;
  /** token_version: parol o'zgarsa yoki logout qilinsa eski tokenlar bekor bo'ladi */
  tv: number;
  type: 'access';
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @InjectModel(Admin) private readonly admins: typeof Admin,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    req.user = await this.authenticate(req);
    return true;
  }

  /** Tokenni tekshiradi va adminni bazadan yuklaydi. Xato bo'lsa 401. */
  async authenticate(req: Request): Promise<AuthUser> {
    const header = req.headers.authorization;
    if (!header) throw new UnauthorizedException('Avtorizatsiyadan o‘tilmagan');

    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException("Token formati noto'g'ri");
    }

    let payload: AccessPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessPayload>(token, {
        secret: this.config.getOrThrow<string>('ACCESS_TOKEN_KEY'),
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException("Token noto'g'ri yoki muddati tugagan");
    }
    if (payload.type !== 'access') {
      throw new UnauthorizedException("Token turi noto'g'ri");
    }

    const admin = await this.admins.findByPk(payload.id, {
      attributes: ['id', 'role', 'phone', 'token_version', 'is_active'],
    });
    if (!admin || !admin.is_active || admin.token_version !== payload.tv) {
      throw new UnauthorizedException('Sessiya bekor qilingan. Qayta kiring');
    }
    return {
      id: admin.id,
      role: admin.role,
      phone: admin.phone,
      tv: admin.token_version,
    };
  }
}
