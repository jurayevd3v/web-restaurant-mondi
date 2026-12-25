import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleInit,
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
import { Menu } from '../menu/models/menu.model';
import { sortWithZeroAtEnd } from '../common/pagination';
import { AccessPayload } from '../guards/jwt-auth.guard';
import { AdminCreateDto } from './dto/admin-create.dto';
import {
  AdminLoginDto,
  AdminLoginResendDto,
  AdminLoginVerifyDto,
} from './dto/admin-login.dto';
import { AdminTwoFactorService } from './admin-2fa.service';
import { ADminUpdateDto } from './dto/admin-update.dto';
import { Admin } from './models/admin.model';
import { canManageRole, SUPER_ADMIN } from './admin-roles';
import { normalizeUzPhone } from '../common/phone';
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
export class AdminService implements OnModuleInit {
  private readonly logger = new Logger('AdminAuth');

  constructor(
    @InjectModel(Admin) private readonly repo: typeof Admin,
    @InjectModel(Background) private readonly backgroundRepo: typeof Background,
    @InjectModel(Category) private readonly categoryRepo: typeof Category,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly twoFactor: AdminTwoFactorService,
  ) {}

  /**
   * Asosiy (root) super admin .env dan: SUPER_ADMIN_PHONE va SUPER_ADMIN_PASSWORD.
   * Har ishga tushishda akkaunt borligi, roli va paroli .env ga mosligi tekshiriladi —
   * parolni almashtirish uchun .env ni o'zgartirib, ilovani qayta ishga tushirish kifoya.
   */
  async onModuleInit() {
    const phone = this.rootPhone();
    const password = this.config.get<string>('SUPER_ADMIN_PASSWORD');
    if (!phone || !password) {
      this.logger.warn(
        'SUPER_ADMIN_PHONE / SUPER_ADMIN_PASSWORD sozlanmagan — root super admin yaratilmadi',
      );
      return;
    }
    const root = await this.repo.findOne({ where: { phone } });
    if (!root) {
      await this.repo.create({
        name: 'Super Admin',
        phone,
        hashed_password: await bcrypt.hash(password, BCRYPT_ROUNDS),
        role: SUPER_ADMIN,
      });
      this.logger.warn("Root super admin .env bo'yicha yaratildi");
      return;
    }
    const changes: Partial<Admin> = {};
    if (root.role !== SUPER_ADMIN) changes.role = SUPER_ADMIN;
    if (!root.is_active) changes.is_active = true;
    if (!(await bcrypt.compare(password, root.hashed_password || DUMMY_HASH))) {
      changes.hashed_password = await bcrypt.hash(password, BCRYPT_ROUNDS);
      changes.hashed_refresh_token = null;
      changes.token_version = root.token_version + 1;
      changes.failed_attempts = 0;
      changes.locked_until = null;
      this.logger.warn("Root super admin paroli .env bo'yicha yangilandi");
    }
    if (Object.keys(changes).length) await root.update(changes);
  }

  /** .env dagi root super admin telefoni (yagona ko'rinishda) yoki null. */
  private rootPhone(): string | null {
    return normalizeUzPhone(this.config.get<string>('SUPER_ADMIN_PHONE'));
  }

  private isRoot(admin: Admin): boolean {
    const phone = this.rootPhone();
    return !!phone && admin.phone === phone;
  }

  /** Yangi xodim. Kim qaysi rolni yarata olishi: admin-roles.ts → canManageRole. */
  async create(dto: AdminCreateDto, req: Request, actor: AuthUser) {
    if (!canManageRole(actor.role, dto.role)) {
      throw new ForbiddenException(
        `Sizda ${dto.role} rolidagi xodim yaratish huquqi yo'q`,
      );
    }
    if (await this.repo.findOne({ where: { phone: dto.phone } })) {
      throw new ConflictException(
        'Bunday telefon raqamli xodim allaqachon mavjud',
      );
    }
    const admin = await this.repo.create({
      name: dto.name,
      phone: dto.phone,
      hashed_password: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
      role: dto.role,
    });
    this.logger.warn(
      `Xodim yaratildi: id=${admin.id} rol=${admin.role} kim=${actor.id} ip=${req.ip}`,
    );
    return { message: 'Admin created', admin };
  }

  async login(dto: AdminLoginDto, req: Request, res: Response) {
    // Login — telefon raqam; eski (email) loginlar ham ishlayveradi
    const login = normalizeUzPhone(dto.phone) ?? dto.phone;
    const admin = await this.repo.findOne({ where: { phone: login } });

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

    if (!admin.is_active) {
      throw new ForbiddenException(
        'Akkaunt bloklangan. Administratorga murojaat qiling',
      );
    }

    if (this.twoFactor.required(admin)) {
      // Super admin: parol to'g'ri, lekin token faqat Telegram koddan keyin
      if (admin.failed_attempts || admin.locked_until) {
        await admin.update({ failed_attempts: 0, locked_until: null });
      }
      return this.twoFactor.start(admin, req.ip ?? '');
    }

    return this.completeLogin(admin, req, res);
  }

  /** Super admin: Telegramdan kelgan kodni tekshirib, tokenlarni beradi. */
  async verifyLoginCode(dto: AdminLoginVerifyDto, req: Request, res: Response) {
    const admin = await this.twoFactor.verify(dto.login_token, dto.code);
    return this.completeLogin(admin, req, res);
  }

  resendLoginCode(dto: AdminLoginResendDto) {
    return this.twoFactor.resend(dto.login_token);
  }

  private async completeLogin(admin: Admin, req: Request, res: Response) {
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
      this.categoryRepo.findAll({
        where: { is_archived: false },
        include: [
          { model: Menu, where: { is_archived: false }, required: false },
        ],
      }),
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
      !admin.is_active ||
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

  /** SUPER_ADMIN hammani, ADMIN o'zi boshqaradigan rollarni va o'zini ko'radi. */
  async getAll(actor: AuthUser) {
    const admins = await this.repo.findAll({ order: [['id', 'ASC']] });
    return admins.filter(
      (a) => a.id === actor.id || canManageRole(actor.role, a.role),
    );
  }

  async getOne(id: number): Promise<Admin> {
    const admin = await this.repo.findByPk(id);
    if (!admin) throw new NotFoundException('Xodim topilmadi');
    return admin;
  }

  /** O'zini yoki o'zi boshqara oladigan rolni ko'radi; aks holda 404 (borligini bildirmaydi). */
  async getOneFor(id: number, actor: AuthUser): Promise<Admin> {
    const admin = await this.getOne(id);
    if (admin.id !== actor.id && !canManageRole(actor.role, admin.role)) {
      throw new NotFoundException('Xodim topilmadi');
    }
    return admin;
  }

  /** Joriy xodimning o'z profili. */
  async me(actor: AuthUser) {
    return this.getOne(actor.id);
  }

  /**
   * O'chirish: faqat o'zi boshqara oladigan roldagi xodimni. O'zini va root bosh
   * adminni (.env) o'chirib bo'lmaydi.
   */
  async delete(id: number, actor: AuthUser) {
    if (id === actor.id) {
      throw new BadRequestException("O'zingizni o'chira olmaysiz");
    }
    const target = await this.getOneFor(id, actor);
    if (this.isRoot(target)) {
      throw new ForbiddenException("Asosiy super adminni o'chirib bo'lmaydi");
    }
    await target.destroy();
    this.logger.warn(
      `Xodim o'chirildi: id=${id} rol=${target.role} kim=${actor.id}`,
    );
    return { message: 'Admin delete' };
  }

  /**
   * Qoidalar:
   * - har bir xodim o'z ismi, logini va parolini o'zgartira oladi;
   * - boshqa xodimni faqat uning rolini boshqara oladigan xodim o'zgartiradi
   *   (SUPER_ADMIN → hamma, ADMIN → OPERATOR);
   * - root super admin logini va paroli faqat .env orqali o'zgaradi;
   * - login yoki parol o'zgarsa, so'rov yuborayotgan xodim O'Z joriy parolini kiritadi
   *   (token o'g'irlangan bo'lsa ham akkauntni egallab bo'lmaydi);
   * - login/parol o'zgarsa yoki akkaunt bloklansa, egasining sessiyalari bekor bo'ladi.
   */
  async update(
    id: number,
    dto: ADminUpdateDto,
    res: Response,
    actor: AuthUser,
  ) {
    const isSelf = id === actor.id;
    const target = isSelf
      ? await this.getOne(id)
      : await this.getOneFor(id, actor);

    const loginChanged = dto.phone !== undefined && dto.phone !== target.phone;
    const passwordChanged = dto.password !== undefined;
    const activeChanged =
      dto.is_active !== undefined && dto.is_active !== target.is_active;

    if (this.isRoot(target)) {
      if (!isSelf) {
        throw new ForbiddenException(
          "Asosiy super adminni o'zgartirib bo'lmaydi",
        );
      }
      if (loginChanged || passwordChanged) {
        throw new BadRequestException(
          "Asosiy super admin logini va paroli serverdagi .env orqali o'zgartiriladi",
        );
      }
    }
    if (activeChanged && isSelf) {
      throw new BadRequestException("O'zingizni bloklay olmaysiz");
    }

    if (loginChanged || passwordChanged) {
      await this.verifyOwnPassword(actor.id, dto.current_password);
    }
    if (loginChanged) {
      const taken = await this.repo.findOne({
        where: { phone: dto.phone, id: { [Op.ne]: id } },
      });
      if (taken) {
        throw new ConflictException(
          'Bunday telefon raqamli xodim allaqachon mavjud',
        );
      }
    }

    const changes: Partial<Admin> = {};
    if (dto.name !== undefined) changes.name = dto.name;
    if (loginChanged) changes.phone = dto.phone;
    if (activeChanged) changes.is_active = dto.is_active;
    if (passwordChanged) {
      changes.hashed_password = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
      changes.failed_attempts = 0;
      changes.locked_until = null;
    }
    if (loginChanged || passwordChanged || (activeChanged && !dto.is_active)) {
      // Egasining barcha sessiyalari bekor bo'ladi
      changes.hashed_refresh_token = null;
      changes.token_version = target.token_version + 1;
      if (isSelf) this.clearCookie(res);
      this.logger.warn(
        `Xodim akkaunti o'zgartirildi (login/parol/blok): id=${id} kim=${actor.id}`,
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
