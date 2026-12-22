import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'crypto';
import { Op } from 'sequelize';
import { maskPhone } from '../common/phone';
import { TelegramContactLink } from '../customer/models/telegram-contact.model';
import { TelegramContact, TelegramService } from '../telegram/telegram.service';
import { SUPER_ADMIN } from './admin-roles';
import { AdminLoginChallenge } from './models/admin-login-challenge.model';
import { Admin } from './models/admin.model';

const CODE_TTL_MS = 5 * 60_000; // kod yuborilgandan keyin 5 daqiqa
const LINK_WAIT_MS = 10 * 60_000; // raqam botga ulanmagan bo'lsa kutish
const MAX_LIFE_MS = 15 * 60_000; // bitta kirish urinishining umumiy muddati
const RESEND_COOLDOWN_MS = 60_000;
const MAX_ATTEMPTS = 5; // bitta kirish urinishiga 5 ta kod kiritish
const MAX_PER_HOUR = 10; // bitta adminga soatiga 10 ta kirish urinishi

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

/**
 * Super admin uchun ikkinchi bosqich: parol to'g'ri bo'lsa ham token darhol
 * berilmaydi — Telegram botga (admin raqami ulangan chatga) kod yuboriladi.
 * Qolgan rollar faqat parol bilan kiradi.
 */
@Injectable()
export class AdminTwoFactorService implements OnModuleInit {
  private readonly logger = new Logger('AdminAuth');

  constructor(
    @InjectModel(AdminLoginChallenge)
    private readonly challenges: typeof AdminLoginChallenge,
    @InjectModel(Admin) private readonly admins: typeof Admin,
    @InjectModel(TelegramContactLink)
    private readonly links: typeof TelegramContactLink,
    private readonly telegram: TelegramService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    this.telegram.onContactLinked((c) => this.onLinked(c));
  }

  /** Shu admin uchun Telegram kod kerakmi. SUPER_ADMIN_TELEGRAM_2FA=false — o'chiradi. */
  required(admin: Admin): boolean {
    return (
      admin.role === SUPER_ADMIN &&
      this.config.get<string>('SUPER_ADMIN_TELEGRAM_2FA') !== 'false'
    );
  }

  /** Faqat lokal sinov: kod javobda qaytadi. Production'da hech qachon. */
  private get devEcho(): boolean {
    return (
      this.config.get('NODE_ENV') !== 'production' &&
      this.config.get('OTP_DEV_ECHO') === 'true'
    );
  }

  private hash(id: number, code: string): string {
    return createHmac(
      'sha256',
      this.config.getOrThrow<string>('REFRESH_TOKEN_KEY'),
    )
      .update(`admin-2fa:${id}:${code}`)
      .digest('hex');
  }

  private tooMany(message: string, seconds: number): never {
    throw new HttpException(
      {
        statusCode: 429,
        error: 'Too Many Requests',
        message,
        retry_after: seconds,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  /** Parol to'g'ri bo'lgach: kirish urinishini ochadi va kodni yuboradi. */
  async start(admin: Admin, ip: string) {
    if (!this.telegram.enabled && !this.devEcho) {
      throw new ServiceUnavailableException(
        "Telegram bot ishlamayapti — super admin kodini yuborib bo'lmaydi",
      );
    }
    const since = new Date(Date.now() - 60 * 60_000);
    const recent = await this.challenges.findAll({
      where: { admin_id: admin.id, createdAt: { [Op.gt]: since } },
      attributes: ['id', 'createdAt'],
      order: [['id', 'ASC']],
    });
    if (recent.length >= MAX_PER_HOUR) {
      const s = Math.ceil(
        (recent[0].createdAt.getTime() + 60 * 60_000 - Date.now()) / 1000,
      );
      this.tooMany(
        "Juda ko'p kirish urinishi. Keyinroq qayta urinib ko'ring.",
        Math.max(s, 60),
      );
    }

    // Avvalgi ochiq urinishlar yopiladi — amalda faqat oxirgisi ishlaydi
    await this.challenges.update(
      { expires_at: new Date() },
      {
        where: {
          admin_id: admin.id,
          used_at: null,
          expires_at: { [Op.gt]: new Date() },
        },
      },
    );

    const loginToken = randomBytes(32).toString('base64url');
    const challenge = await this.challenges.create({
      admin_id: admin.id,
      token_hash: sha256(loginToken),
      expires_at: new Date(Date.now() + LINK_WAIT_MS),
      ip: ip?.slice(0, 64) ?? null,
    });
    const code = await this.send(challenge, admin);
    this.logger.log(
      `Super admin parol bosqichi o'tdi, Telegram kod ${code ? 'yuborildi' : 'kutilmoqda'}: id=${admin.id} ip=${ip}`,
    );
    return this.view(challenge, admin, loginToken, code);
  }

  /** Kodni qayta yuborish (daqiqada 1 marta). */
  async resend(loginToken: string) {
    const challenge = await this.open(loginToken);
    const admin = await this.admins.findByPk(challenge.admin_id);
    if (!admin || !admin.is_active) {
      throw new BadRequestException('Kirish muddati tugagan. Qaytadan kiring.');
    }
    const last = (challenge.sent_at ?? challenge.createdAt).getTime();
    const wait = RESEND_COOLDOWN_MS - (Date.now() - last);
    if (wait > 0 && challenge.sent_at) {
      const s = Math.ceil(wait / 1000);
      this.tooMany(`Kodni ${s} soniyadan so'ng qayta so'rashingiz mumkin.`, s);
    }
    const code = await this.send(challenge, admin);
    return this.view(challenge, admin, loginToken, code);
  }

  /** Kodni tekshiradi. To'g'ri bo'lsa admin qaytadi (token AdminService beradi). */
  async verify(loginToken: string, code: string): Promise<Admin> {
    const challenge = await this.open(loginToken);
    if (!challenge.code_hash) {
      throw new BadRequestException(
        'Kod hali yuborilmagan. Telegram botda raqamingizni ulashing.',
      );
    }
    if (challenge.attempts >= MAX_ATTEMPTS) {
      throw new BadRequestException('Urinishlar tugadi. Qaytadan kiring.');
    }
    // Avval urinish sanaladi — parallel so'rovlar bilan limitni aylanib o'tib bo'lmaydi
    await this.challenges.increment('attempts', {
      where: { id: challenge.id },
    });
    const used = challenge.attempts + 1;

    const expected = Buffer.from(challenge.code_hash, 'hex');
    const given = Buffer.from(this.hash(challenge.id, code), 'hex');
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      const left = MAX_ATTEMPTS - used;
      this.logger.warn(
        `Super admin kodi noto'g'ri: id=${challenge.admin_id} qoldi=${left}`,
      );
      throw new BadRequestException(
        left > 0
          ? `Kod noto'g'ri. Yana ${left} ta urinish qoldi.`
          : "Kod noto'g'ri. Urinishlar tugadi, qaytadan kiring.",
      );
    }

    const [updated] = await this.challenges.update(
      { used_at: new Date() },
      { where: { id: challenge.id, used_at: null } },
    );
    if (!updated) {
      throw new BadRequestException(
        'Kod allaqachon ishlatilgan. Qaytadan kiring.',
      );
    }
    const admin = await this.admins.findByPk(challenge.admin_id);
    if (!admin || !admin.is_active || !this.required(admin)) {
      throw new BadRequestException('Kirish muddati tugagan. Qaytadan kiring.');
    }
    return admin;
  }

  private async open(loginToken: string): Promise<AdminLoginChallenge> {
    const challenge = await this.challenges.findOne({
      where: {
        token_hash: sha256(loginToken),
        used_at: null,
        expires_at: { [Op.gt]: new Date() },
      },
    });
    if (!challenge) {
      throw new BadRequestException(
        'Kirish muddati tugagan yoki kod ishlatilgan. Qaytadan kiring.',
      );
    }
    return challenge;
  }

  /** Raqam botga ulangan bo'lsa yangi kod yuboradi; kod (yoki null) qaytadi. */
  private async send(
    challenge: AdminLoginChallenge,
    admin: Admin,
  ): Promise<string | null> {
    const link = await this.links.findByPk(admin.phone);
    if (!link && !this.devEcho) return null;
    const cap = challenge.createdAt.getTime() + MAX_LIFE_MS;
    if (Date.now() >= cap) {
      throw new BadRequestException('Kirish muddati tugagan. Qaytadan kiring.');
    }
    const code = String(randomInt(0, 100_000)).padStart(5, '0');
    const sent = this.devEcho
      ? true
      : await this.telegram.sendMessage(
          link!.chat_id,
          this.codeText(code, challenge.ip),
        );
    if (!sent) return null;
    await challenge.update({
      code_hash: this.hash(challenge.id, code),
      sent_at: new Date(),
      expires_at: new Date(Math.min(Date.now() + CODE_TTL_MS, cap)),
    });
    return code;
  }

  private codeText(code: string, ip: string | null): string {
    return (
      `Mondi admin panelga kirish kodi: ${code}\n\n` +
      `IP: ${ip ?? "noma'lum"}\nKod 5 daqiqa amal qiladi. Uni hech kimga bermang.\n\n` +
      "Agar hozir kirishga siz urinmagan bo'lsangiz, parolingiz boshqa odamda — darhol almashtiring."
    );
  }

  /** Admin botda raqamini endi ulashgan bo'lsa — kutayotgan kirish uchun kodni yuboradi. */
  private async onLinked(contact: TelegramContact) {
    const admin = await this.admins.findOne({
      where: { phone: contact.phone, is_active: true },
    });
    if (!admin || !this.required(admin)) return;
    const pending = await this.challenges.findOne({
      where: {
        admin_id: admin.id,
        code_hash: null,
        used_at: null,
        expires_at: { [Op.gt]: new Date() },
      },
      order: [['id', 'DESC']],
    });
    if (pending) await this.send(pending, admin);
  }

  private view(
    challenge: AdminLoginChallenge,
    admin: Admin,
    loginToken: string,
    code: string | null,
  ) {
    return {
      message: 'Telegram code required',
      two_factor: true as const,
      status: code ? ('code_sent' as const) : ('telegram_required' as const),
      login_token: loginToken,
      phone: maskPhone(admin.phone),
      expires_in: Math.max(
        0,
        Math.round((challenge.expires_at.getTime() - Date.now()) / 1000),
      ),
      resend_in: code ? RESEND_COOLDOWN_MS / 1000 : 0,
      bot_url: this.telegram.botUrl,
      ...(this.devEcho && code ? { dev_code: code } : {}),
    };
  }
}
