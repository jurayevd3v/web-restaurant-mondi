import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/sequelize';
import * as bcrypt from 'bcrypt';
import { createHash, randomUUID } from 'crypto';
import { CookieOptions, Request, Response } from 'express';
import { Op } from 'sequelize';
import { Background } from '../background/models/background.model';
import { Category } from '../category/models/category.model';
import { sortWithZeroAtEnd } from '../common/pagination';
import { AccessPayload } from '../guards/jwt-auth.guard';
import { AdminCreateDto } from './dto/admin-create.dto';
import { AdminLoginDto } from './dto/admin-login.dto';
import { ADminUpdateDto } from './dto/admin-update.dto';
import { Admin } from './models/admin.model';
import { ADMIN, SUPER_ADMIN } from './admin-roles';
import { AuthUser } from '../decorators/current-user.decorator';

const BCRYPT_ROUNDS = 12;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const COOKIE_NAME = 'refresh_token';
/** Mavjud bo'lmagan login uchun ham bcrypt ishlaydi — javob vaqti orqali loginni aniqlab bo'lmaydi. */
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', BCRYPT_ROUNDS);

interface RefreshPayload {
  id: number;
  jti: string;
  type: 'refresh';
}

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

@Injectable()
export class AdminService {
  private readonly logger = new Logger('AdminAuth');

  constructor(
    @InjectModel(Admin) private readonly repo: typeof Admin,
    @InjectModel(Background) private readonly backgroundRepo: typeof Background,
    @InjectModel(Category) private readonly categoryRepo: typeof Category,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Yangi admin. `x-admin-secret` orqali (actor yo'q) yoki SUPER_ADMIN tomonidan.
   * Tizimda birorta SUPER_ADMIN bo'lmasa, yaratilgan admin SUPER_ADMIN bo'ladi —
   * shunda adminlarni boshqaradigan kamida bitta akkaunt doim bor.
   */
  async create(dto: AdminCreateDto, req: Request, actor?: AuthUser) {
    if (await this.repo.findOne({ where: { phone: dto.phone } })) {
      throw new ConflictException('Bunday login allaqachon mavjud');
    }
    const hasSuper = await this.repo.count({ where: { role: SUPER_ADMIN } });
    const admin = await this.repo.create({
      name: dto.name,
      phone: dto.phone,
      hashed_password: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
      role: hasSuper ? ADMIN : SUPER_ADMIN,
    });
    this.logger.warn(
      `Admin yaratildi: id=${admin.id} rol=${admin.role} kim=${actor?.id ?? 'secret'} ip=${req.ip}`,
    );
    return { message: 'Admin created', admin };
  }

  async login(dto: AdminLoginDto, req: Request, res: Response) {
    const admin = await this.repo.findOne({ where: { phone: dto.phone } });

    if (admin?.locked_until && admin.locked_until > new Date()) {
      const minutes = Math.ceil(
        (admin.locked_until.getTime() - Date.now()) / 60000,
      );
      throw new HttpException(
        `Juda ko'p noto'g'ri urinish. ${minutes} daqiqadan so'ng qayta urinib ko'ring.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const ok = await bcrypt.compare(
      dto.password,
      admin?.hashed_password || DUMMY_HASH,
    );
    if (!admin || !ok) {
      if (admin) {
        const failed = admin.failed_attempts + 1;
        const lock = failed >= MAX_FAILED_ATTEMPTS;
        await admin.update({
          failed_attempts: lock ? 0 : failed,
          locked_until: lock
            ? new Date(Date.now() + LOCK_MINUTES * 60000)
            : null,
        });
        if (lock) {
          this.logger.warn(`Login bloklandi: id=${admin.id} ip=${req.ip}`);
        }
      }
      this.logger.warn(`Login xato: ip=${req.ip}`);
      throw new UnauthorizedException("Login yoki parol noto'g'ri");
    }

    const tokens = await this.issueTokens(admin);
    await admin.update({
      hashed_refresh_token: sha256(tokens.jti),
      failed_attempts: 0,
      locked_until: null,
    });
    this.setCookie(res, tokens.refresh_token);
    this.logger.log(`Login: id=${admin.id} ip=${req.ip}`);

    const [background, categories] = await Promise.all([
      this.backgroundRepo.findAll(),
      this.categoryRepo.findAll({ include: { all: true } }),
    ]);
    categories.sort(sortWithZeroAtEnd);
    for (const category of categories) category.menu?.sort(sortWithZeroAtEnd);

    return {
      message: 'Admin logged in',
      admin,
      tokens: {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
      },
      background,
      category: categories,
    };
  }

  /** Refresh token bir martalik: har safar yangisi beriladi (rotation). */
  async refresh(req: Request, res: Response, claimedId?: number) {
    const token = req.cookies?.[COOKIE_NAME] as string | undefined;
    if (!token) throw new UnauthorizedException('Refresh token topilmadi');

    let payload: RefreshPayload;
    try {
      payload = await this.jwt.verifyAsync<RefreshPayload>(token, {
        secret: this.config.getOrThrow<string>('REFRESH_TOKEN_KEY'),
        algorithms: ['HS256'],
      });
    } catch {
      this.clearCookie(res);
      throw new UnauthorizedException("Refresh token eskirgan yoki noto'g'ri");
    }

    const admin =
      payload.type === 'refresh' && payload.jti
        ? await this.repo.findByPk(payload.id)
        : null;
    if (
      !admin ||
      !admin.hashed_refresh_token ||
      (claimedId !== undefined && claimedId !== admin.id)
    ) {
      this.clearCookie(res);
      throw new UnauthorizedException('Sessiya topilmadi. Qayta kiring');
    }

    if (admin.hashed_refresh_token !== sha256(payload.jti)) {
      // Allaqachon ishlatilgan token qayta yuborildi — o'g'irlangan bo'lishi mumkin.
      await admin.update({
        hashed_refresh_token: null,
        token_version: admin.token_version + 1,
      });
      this.clearCookie(res);
      this.logger.warn(
        `Refresh token qayta ishlatildi: id=${admin.id} ip=${req.ip}`,
      );
      throw new UnauthorizedException('Sessiya bekor qilindi. Qayta kiring');
    }

    const tokens = await this.issueTokens(admin);
    await admin.update({ hashed_refresh_token: sha256(tokens.jti) });
    this.setCookie(res, tokens.refresh_token);

    return {
      message: 'Token refreshed',
      admin,
      tokens: {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
      },
    };
  }

  /** Chiqish: refresh token va shu admin uchun berilgan barcha access tokenlar bekor bo'ladi. */
  async logout(adminId: number, res: Response) {
    await this.revokeSessions(adminId);
    this.clearCookie(res);
    return { message: 'Admin logged out' };
  }

  async getAll() {
    return this.repo.findAll({ order: [['id', 'ASC']] });
  }

  async getOne(id: number): Promise<Admin> {
    const admin = await this.repo.findByPk(id);
    if (!admin) throw new NotFoundException('Admin topilmadi');
    return admin;
  }

  /** Joriy adminning o'z profili. */
  async me(actor: AuthUser) {
    return this.getOne(actor.id);
  }

  /**
   * Boshqa adminni faqat SUPER_ADMIN o'chiradi. O'zini va boshqa
   * SUPER_ADMIN ni o'chirib bo'lmaydi (oxirgi super admin yo'qolmasligi uchun).
   */
  async delete(id: number, actor: AuthUser) {
    if (actor.role !== SUPER_ADMIN) {
      throw new ForbiddenException("Adminni faqat bosh admin o'chira oladi");
    }
    if (id === actor.id) {
      throw new BadRequestException("O'zingizni o'chira olmaysiz");
    }
    const target = await this.getOne(id);
    if (target.role === SUPER_ADMIN) {
      throw new ForbiddenException("Bosh adminni o'chirib bo'lmaydi");
    }
    await target.destroy();
    this.logger.warn(`Admin o'chirildi: id=${id} kim=${actor.id}`);
    return { message: 'Admin delete' };
  }

  /**
   * Qoidalar:
   * - har bir admin o'z ismi, logini va parolini o'zgartira oladi;
   * - boshqa adminni faqat SUPER_ADMIN o'zgartiradi, boshqa SUPER_ADMIN ni hech kim;
   * - login yoki parol o'zgarsa, so'rov yuborayotgan admin O'Z joriy parolini kiritadi
   *   (token o'g'irlangan bo'lsa ham akkauntni egallab bo'lmaydi);
   * - login yoki parol o'zgarsa, egasining barcha sessiyalari bekor bo'ladi.
   */
  async update(
    id: number,
    dto: ADminUpdateDto,
    res: Response,
    actor: AuthUser,
  ) {
    const isSelf = id === actor.id;
    if (!isSelf && actor.role !== SUPER_ADMIN) {
      throw new ForbiddenException(
        "Boshqa adminni faqat bosh admin o'zgartira oladi",
      );
    }
    const target = await this.getOne(id);
    if (!isSelf && target.role === SUPER_ADMIN) {
      throw new ForbiddenException("Boshqa bosh adminni o'zgartirib bo'lmaydi");
    }

    const loginChanged = dto.phone !== undefined && dto.phone !== target.phone;
    const passwordChanged = dto.password !== undefined;

    if (loginChanged || passwordChanged) {
      await this.verifyOwnPassword(actor.id, dto.current_password);
    }
    if (loginChanged) {
      const taken = await this.repo.findOne({
        where: { phone: dto.phone, id: { [Op.ne]: id } },
      });
      if (taken) throw new ConflictException('Bunday login allaqachon mavjud');
    }

    const changes: Partial<Admin> = {};
    if (dto.name !== undefined) changes.name = dto.name;
    if (loginChanged) changes.phone = dto.phone;
    if (passwordChanged) {
      changes.hashed_password = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
      changes.failed_attempts = 0;
      changes.locked_until = null;
    }
    if (loginChanged || passwordChanged) {
      // Egasining barcha sessiyalari bekor bo'ladi
      changes.hashed_refresh_token = null;
      changes.token_version = target.token_version + 1;
      if (isSelf) this.clearCookie(res);
      this.logger.warn(
        `Admin ${passwordChanged ? 'paroli' : 'logini'} o'zgartirildi: id=${id} kim=${actor.id}`,
      );
    }
    await target.update(changes);
    return { message: 'Admin updated', admin: target };
  }

  /** Muhim o'zgarishdan oldin so'rov egasining o'z parolini tekshiradi. */
  private async verifyOwnPassword(actorId: number, password?: string) {
    if (!password) {
      throw new BadRequestException(
        'Joriy parolingizni kiriting (current_password)',
      );
    }
    const actor = await this.repo.findByPk(actorId);
    const ok = await bcrypt.compare(
      password,
      actor?.hashed_password || DUMMY_HASH,
    );
    if (!actor || !ok) {
      throw new ForbiddenException("Joriy parol noto'g'ri");
    }
  }

  private async revokeSessions(adminId: number) {
    const admin = await this.repo.findByPk(adminId);
    if (admin) {
      await admin.update({
        hashed_refresh_token: null,
        token_version: admin.token_version + 1,
      });
    }
  }

  private async issueTokens(admin: Admin) {
    const jti = randomUUID();
    const accessPayload: AccessPayload = {
      id: admin.id,
      role: admin.role,
      tv: admin.token_version,
      type: 'access',
    };
    const refreshPayload: RefreshPayload = {
      id: admin.id,
      jti,
      type: 'refresh',
    };
    const [access_token, refresh_token] = await Promise.all([
      this.jwt.signAsync(accessPayload, {
        secret: this.config.getOrThrow<string>('ACCESS_TOKEN_KEY'),
        expiresIn: this.config.get<string>('ACCESS_TOKEN_TIME') || '12h',
        algorithm: 'HS256',
      }),
      this.jwt.signAsync(refreshPayload, {
        secret: this.config.getOrThrow<string>('REFRESH_TOKEN_KEY'),
        expiresIn: `${this.refreshDays()}d`,
        algorithm: 'HS256',
      }),
    ]);
    return { access_token, refresh_token, jti };
  }

  private refreshDays(): number {
    const days = parseInt(
      this.config.get<string>('REFRESH_TOKEN_DAYS') ?? '',
      10,
    );
    return Number.isFinite(days) && days > 0 ? days : 15;
  }

  private cookieOptions(): CookieOptions {
    const isProd = this.config.get('NODE_ENV') === 'production';
    const sameSite = (this.config.get<string>('COOKIE_SAMESITE') ||
      'strict') as 'lax' | 'strict' | 'none';
    return {
      httpOnly: true,
      secure: isProd || sameSite === 'none',
      sameSite,
      path: '/api/admin',
    };
  }

  private setCookie(res: Response, token: string) {
    res.cookie(COOKIE_NAME, token, {
      ...this.cookieOptions(),
      maxAge: this.refreshDays() * 24 * 60 * 60 * 1000,
    });
  }

  private clearCookie(res: Response) {
    res.clearCookie(COOKIE_NAME, this.cookieOptions());
  }
}
