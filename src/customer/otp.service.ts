import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/sequelize';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { Op } from 'sequelize';
import { maskPhone } from '../common/phone';
import { TelegramContact, TelegramService } from '../telegram/telegram.service';
import { Customer } from './models/customer.model';
import { CustomerSession } from './models/customer-session.model';
import { OtpCode } from './models/otp-code.model';
import { TelegramContactLink } from './models/telegram-contact.model';

const CODE_TTL_MS = 5 * 60_000; // kod yuborilgandan keyin 5 daqiqa amal qiladi
const LINK_WAIT_MS = 10 * 60_000; // botga ulanish uchun kutish vaqti
const RESEND_COOLDOWN_MS = 60_000; // bitta raqamga daqiqada 1 ta kod
const MAX_PER_HOUR = 5; // bitta raqamga soatiga 5 ta kod
const MAX_ATTEMPTS = 5; // bitta kodga 5 ta urinish
const MAX_SESSIONS_PER_CUSTOMER = 10;

export interface CustomerTokenPayload {
  type: 'customer';
  cid: number;
  /** customer_sessions.id — sessiya bekor qilinsa token ham ishlamaydi. */
  sid: number;
}

@Injectable()
export class OtpService implements OnModuleInit {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    @InjectModel(OtpCode) private readonly otps: typeof OtpCode,
    @InjectModel(Customer) private readonly customers: typeof Customer,
    @InjectModel(TelegramContactLink)
    private readonly links: typeof TelegramContactLink,
    @InjectModel(CustomerSession)
    private readonly sessions: typeof CustomerSession,
    private readonly telegram: TelegramService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    this.telegram.onContact((contact) => this.handleContact(contact));
  }

  /** Faqat lokal ishlab chiqishda: kod javobda qaytadi (Telegram botsiz sinash uchun). */
  private get devEcho(): boolean {
    return (
      this.config.get('NODE_ENV') !== 'production' &&
      this.config.get('OTP_DEV_ECHO') === 'true'
    );
  }

  private key(): string {
    return this.config.getOrThrow<string>('CUSTOMER_TOKEN_KEY');
  }

  private hash(phone: string, code: string): string {
    return createHmac('sha256', this.key())
      .update(`${phone}:${code}`)
      .digest('hex');
  }

  private newCode(): string {
    return String(randomInt(0, 100_000)).padStart(5, '0');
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

  /**
   * Kod so'rash. Raqam botga ulangan bo'lsa kod darhol Telegramga boradi;
   * ulanmagan bo'lsa mijoz botni ochib kontaktini ulashadi va kod o'shanda yuboriladi.
   */
  async request(phone: string, ip: string) {
    if (!this.telegram.enabled && !this.devEcho) {
      throw new ServiceUnavailableException(
        'Telefonni tasdiqlash xizmati vaqtincha ishlamayapti',
      );
    }

    const since = new Date(Date.now() - 60 * 60_000);
    const recent = await this.otps.findAll({
      where: { phone, createdAt: { [Op.gt]: since } },
      attributes: ['id', 'createdAt'],
      order: [['id', 'DESC']],
      limit: MAX_PER_HOUR,
    });
    const last = recent[0];
    if (last) {
      const wait = RESEND_COOLDOWN_MS - (Date.now() - last.createdAt.getTime());
      if (wait > 0) {
        const s = Math.ceil(wait / 1000);
        this.tooMany(
          `Kodni ${s} soniyadan so'ng qayta so'rashingiz mumkin.`,
          s,
        );
      }
    }
    if (recent.length >= MAX_PER_HOUR) {
      const oldest = recent[recent.length - 1];
      const s = Math.ceil(
        (oldest.createdAt.getTime() + 60 * 60_000 - Date.now()) / 1000,
      );
      this.tooMany(
        "Juda ko'p urinish. Keyinroq qayta urinib ko'ring.",
        Math.max(s, 60),
      );
    }

    const link = await this.links.findByPk(phone);
    if (link || this.devEcho) {
      const code = this.newCode();
      const sent = this.devEcho
        ? true
        : await this.telegram.sendMessage(link.chat_id, this.codeText(code));
      if (sent) {
        await this.otps.create({
          phone,
          ip,
          code_hash: this.hash(phone, code),
          sent_at: new Date(),
          expires_at: new Date(Date.now() + CODE_TTL_MS),
        });
        return {
          status: 'sent' as const,
          expires_in: CODE_TTL_MS / 1000,
          bot_url: this.telegram.botUrl,
          ...(this.devEcho ? { dev_code: code } : {}),
        };
      }
      // Bot bloklangan yoki chat yo'q — qayta ulanish kerak
    }

    await this.otps.create({
      phone,
      ip,
      code_hash: null,
      expires_at: new Date(Date.now() + LINK_WAIT_MS),
    });
    return {
      status: 'telegram_required' as const,
      expires_in: LINK_WAIT_MS / 1000,
      bot_url: this.telegram.botUrl,
    };
  }

  private codeText(code: string): string {
    return `Mondi Cafe tasdiqlash kodi: ${code}\n\nKod 5 daqiqa amal qiladi. Uni hech kimga bermang — xodimlarimiz kodni so'ramaydi.`;
  }

  /** Mijoz botda o'z kontaktini ulashdi: raqam ↔ chat bog'lanadi, kutayotgan kod yuboriladi. */
  private async handleContact(contact: TelegramContact): Promise<string> {
    await this.linkContact(contact);

    const pending = await this.otps.findOne({
      where: {
        phone: contact.phone,
        code_hash: null,
        verified_at: null,
        expires_at: { [Op.gt]: new Date() },
      },
      order: [['id', 'DESC']],
    });
    if (!pending) {
      return 'Raqamingiz tasdiqlandi ✅\n\nEndi saytga kirishda tasdiqlash kodi shu yerga keladi.';
    }
    const code = this.newCode();
    await pending.update({
      code_hash: this.hash(contact.phone, code),
      sent_at: new Date(),
      expires_at: new Date(Date.now() + CODE_TTL_MS),
      attempts: 0,
    });
    return `Raqamingiz tasdiqlandi ✅\n\n${this.codeText(code)}`;
  }

  /** Raqam ↔ Telegram akkaunti bog'lanishini yozadi (raqamni Telegram tasdiqlagan). */
  private async linkContact(contact: TelegramContact) {
    // Raqam boshqa Telegram akkauntga o'tgan bo'lsa (egasi almashgan), avvalgi
    // egasining saytdagi barcha kirishlari bekor qilinadi
    const previous = await this.links.findByPk(contact.phone);
    if (previous && previous.user_id !== contact.userId) {
      const owner = await this.customers.findOne({
        where: { phone: contact.phone },
      });
      if (owner) await this.revokeAll(owner.id);
      this.logger.warn(
        `Raqam boshqa Telegram akkauntga o'tdi: ${maskPhone(contact.phone)} — sessiyalar bekor qilindi`,
      );
    }
    await this.links.upsert({
      phone: contact.phone,
      chat_id: contact.chatId,
      user_id: contact.userId,
      username: contact.username,
      first_name: contact.firstName,
    });
    this.logger.log(`Telegram ulandi: ${maskPhone(contact.phone)}`);
  }

  /** Kodni tekshiradi, shu qurilma uchun sessiya ochadi va mijoz tokenini beradi. */
  async verify(
    phone: string,
    code: string,
    meta: { ip?: string; userAgent?: string } = {},
  ) {
    const otp = await this.otps.findOne({
      where: {
        phone,
        code_hash: { [Op.ne]: null },
        verified_at: null,
        expires_at: { [Op.gt]: new Date() },
      },
      order: [['id', 'DESC']],
    });
    if (!otp) {
      throw new BadRequestException(
        "Kod topilmadi yoki muddati tugagan. Yangi kod so'rang.",
      );
    }
    if (otp.attempts >= MAX_ATTEMPTS) {
      throw new BadRequestException("Urinishlar tugadi. Yangi kod so'rang.");
    }
    // Avval urinish sanaladi — parallel so'rovlar bilan limitni aylanib o'tib bo'lmaydi
    const used = otp.attempts + 1;
    await this.otps.increment('attempts', { where: { id: otp.id } });

    const expected = Buffer.from(otp.code_hash, 'hex');
    const given = Buffer.from(this.hash(phone, code), 'hex');
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      const left = MAX_ATTEMPTS - used;
      throw new BadRequestException(
        left > 0
          ? `Kod noto'g'ri. Yana ${left} ta urinish qoldi.`
          : "Kod noto'g'ri. Urinishlar tugadi, yangi kod so'rang.",
      );
    }

    const [updated] = await this.otps.update(
      { verified_at: new Date() },
      { where: { id: otp.id, verified_at: null } },
    );
    if (!updated)
      throw new BadRequestException(
        "Kod allaqachon ishlatilgan. Yangi kod so'rang.",
      );

    return this.enter(phone, meta);
  }

  /**
   * Telegram orqali kirish: raqamni Telegramning o'zi tasdiqlagan, kod kerak emas.
   * Shaxsiy chatda chat_id foydalanuvchi ID siga teng.
   */
  async loginWithTelegram(
    user: Omit<TelegramContact, 'chatId' | 'userId'> & {
      userId: string | null;
    },
    meta: { ip?: string; userAgent?: string } = {},
  ) {
    if (user.userId) {
      await this.linkContact({
        ...user,
        userId: user.userId,
        chatId: user.userId,
      });
    }
    return this.enter(user.phone, meta);
  }

  /** Raqam tasdiqlangan: mijozni topadi yoki yaratadi va sessiya ochadi. */
  private async enter(
    phone: string,
    meta: { ip?: string; userAgent?: string },
  ) {
    const [customer] = await this.customers.findOrCreate({
      where: { phone },
      defaults: { phone },
    });
    if (customer.is_blocked) {
      throw new ForbiddenException(
        "Buyurtma berish imkoniyati cheklangan. Kafe bilan bog'laning.",
      );
    }

    return this.openSession(customer, meta);
  }

  /** Sessiya muddati, kun (CUSTOMER_SESSION_DAYS, standart 30). */
  private sessionDays(): number {
    const days = parseInt(
      this.config.get<string>('CUSTOMER_SESSION_DAYS') ?? '',
      10,
    );
    return Number.isFinite(days) && days >= 1 && days <= 365 ? days : 30;
  }

  private async sign(customerId: number, sessionId: number): Promise<string> {
    const payload: CustomerTokenPayload = {
      type: 'customer',
      cid: customerId,
      sid: sessionId,
    };
    return this.jwt.signAsync(payload, {
      secret: this.key(),
      expiresIn: `${this.sessionDays()}d`,
      algorithm: 'HS256',
    });
  }

  private async openSession(
    customer: Customer,
    meta: { ip?: string; userAgent?: string },
  ) {
    const days = this.sessionDays();
    const session = await this.sessions.create({
      customer_id: customer.id,
      expires_at: new Date(Date.now() + days * 24 * 60 * 60_000),
      last_used_at: new Date(),
      ip: meta.ip ?? null,
      user_agent: meta.userAgent?.slice(0, 255) ?? null,
    });

    // Bitta mijozga cheklangan faol kirishlar: eng eskilari yopiladi
    const extra = await this.sessions.findAll({
      where: {
        customer_id: customer.id,
        revoked_at: null,
        expires_at: { [Op.gt]: new Date() },
      },
      attributes: ['id'],
      order: [['id', 'DESC']],
      offset: MAX_SESSIONS_PER_CUSTOMER,
      limit: 100,
    });
    if (extra.length) {
      await this.sessions.update(
        { revoked_at: new Date() },
        { where: { id: extra.map((x) => x.id) } },
      );
    }

    return {
      customer_token: await this.sign(customer.id, session.id),
      expires_in: days * 24 * 60 * 60,
      customer: {
        id: customer.id,
        phone: customer.phone,
        full_name: customer.full_name,
      },
    };
  }

  /**
   * Sessiyani uzaytiradi (sayt ochilganda chaqiriladi): muddat bugundan yana
   * CUSTOMER_SESSION_DAYS kunga suriladi va yangi token beriladi.
   */
  async refresh(customerId: number, sessionId: number) {
    const days = this.sessionDays();
    await this.sessions.update(
      {
        expires_at: new Date(Date.now() + days * 24 * 60 * 60_000),
        last_used_at: new Date(),
      },
      { where: { id: sessionId, customer_id: customerId, revoked_at: null } },
    );
    return {
      customer_token: await this.sign(customerId, sessionId),
      expires_in: days * 24 * 60 * 60,
    };
  }

  /** Bitta kirishni yopadi (faqat o'ziniki). */
  async revoke(customerId: number, sessionId: number): Promise<boolean> {
    const [updated] = await this.sessions.update(
      { revoked_at: new Date() },
      { where: { id: sessionId, customer_id: customerId, revoked_at: null } },
    );
    return updated === 1;
  }

  /** Mijozning barcha qurilmalardagi kirishlarini yopadi. */
  async revokeAll(customerId: number, exceptSessionId?: number) {
    await this.sessions.update(
      { revoked_at: new Date() },
      {
        where: {
          customer_id: customerId,
          revoked_at: null,
          ...(exceptSessionId ? { id: { [Op.ne]: exceptSessionId } } : {}),
        },
      },
    );
  }

  listSessions(customerId: number) {
    return this.sessions.findAll({
      where: {
        customer_id: customerId,
        revoked_at: null,
        expires_at: { [Op.gt]: new Date() },
      },
      attributes: [
        'id',
        'user_agent',
        'last_used_at',
        'createdAt',
        'expires_at',
      ],
      order: [['last_used_at', 'DESC']],
    });
  }

  /** Mijozga Telegram orqali xabar (raqam botga ulangan bo'lsa). Kutilmaydi. */
  notifyCustomer(phone: string, text: string) {
    void this.links
      .findByPk(phone)
      .then((link) =>
        link ? this.telegram.sendMessage(link.chat_id, text) : false,
      )
      .catch(() => undefined);
  }
}
