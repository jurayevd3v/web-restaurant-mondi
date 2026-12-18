import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface AuthUser {
  id: number;
  role: string;
  phone: string;
  /** Token berilgan paytdagi token_version (ochiq socketlarni qayta tekshirish uchun). */
  tv?: number;
}

/** Guard `req.user` ga yozgan adminni beradi; ochiq endpointda `undefined`. */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser | undefined =>
    ctx.switchToHttp().getRequest().user,
);
