import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  createHash,
  createHmac,
  createPublicKey,
  JsonWebKey,
  randomBytes,
  timingSafeEqual,
} from 'crypto';
import { normalizeUzPhone } from '../common/phone';
import { OtpService } from './otp.service';

const DEFAULT_OAUTH = 'https://oauth.telegram.org';
const DEFAULT_REDIRECT = 'https://mondicafe.uz/auth/telegram';
/** `telegram:bot_access` — buyurtma holati haqidagi xabarlar botdan borishi uchun. */
const SCOPE = 'openid profile phone telegram:bot_access';
const STATE_TTL_MS = 15 * 60_000;
const KEYS_TTL_MS = 60 * 60_000;
/** Telegram telefon ruxsatini faqat shu imzolar bilan beradi. */
const ALGORITHMS = ['RS256', 'ES256'] as const;

type Jwk = JsonWebKey & { kid?: string };

interface IdToken {
  aud: string | number | (string | number)[];
  id?: number | string;
  name?: string;
  given_name?: string;
  preferred_username?: string;
  phone_number?: string;
  phone_number_verified?: boolean;
}

/**
 * «Telegram orqali kirish» (OpenID Connect): mijoz Telegramda bir marta «Kirish»
 * ni bosadi, raqamini Telegramning o'zi tasdiqlab beradi, kod yozilmaydi.
 * https://core.telegram.org/bots/telegram-login
 * TELEGRAM_LOGIN_CLIENT_ID/SECRET bo'sh bo'lsa o'chiq, kod bilan kirish qolaveradi.
 */
@Injectable()
export class TelegramLoginService {
  private readonly logger = new Logger(TelegramLoginService.name);
  private keys: { list: Jwk[]; at: number } = { list: [], at: 0 };

  constructor(
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
    private readonly otp: OtpService,
  ) {}

  private env(name: string): string {
    return (this.config.get<string>(name) ?? '').trim();
  }

  private get oauth(): string {
    return (this.env('TELEGRAM_OAUTH_URL') || DEFAULT_OAUTH).replace(/\/$/, '');
  }

  private get redirectUri(): string {
    return this.env('TELEGRAM_LOGIN_REDIRECT_URI') || DEFAULT_REDIRECT;
  }

  get enabled(): boolean {
    return !!(
      this.env('TELEGRAM_LOGIN_CLIENT_ID') &&
      this.env('TELEGRAM_LOGIN_CLIENT_SECRET')
    );
  }

  private assertEnabled() {
    if (!this.enabled) {
      throw new ServiceUnavailableException(
        'Telegram orqali kirish hozircha yoqilmagan',
      );
    }
  }

  private sign(purpose: string, value: string): string {
    return createHmac(
      'sha256',
      this.config.getOrThrow<string>('CUSTOMER_TOKEN_KEY'),
    )
      .update(`tg-login:${purpose}:${value}`)
      .digest('base64url');
  }

  /** `state` o'zi imzolangan, PKCE kaliti esa undan hisoblanadi — bazada saqlash shart emas. */
  start() {
    this.assertEnabled();
    const body = `${Date.now().toString(36)}.${randomBytes(18).toString('base64url')}`;
    const state = `${body}.${this.sign('state', body)}`;
    const query = new URLSearchParams({
      client_id: this.env('TELEGRAM_LOGIN_CLIENT_ID'),
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: SCOPE,
      state,
      code_challenge: createHash('sha256')
        .update(this.sign('pkce', state))
        .digest('base64url'),
      code_challenge_method: 'S256',
    });
    return {
      url: `${this.oauth}/auth?${query.toString()}`,
      state,
      expires_in: STATE_TTL_MS / 1000,
    };
  }

  private assertState(state: string) {
    const cut = state.lastIndexOf('.');
    const body = state.slice(0, Math.max(cut, 0));
    const given = Buffer.from(state.slice(cut + 1));
    const expected = Buffer.from(this.sign('state', body));
    const age = Date.now() - parseInt(body.split('.')[0], 36);
    if (
      given.length !== expected.length ||
      !timingSafeEqual(given, expected) ||
      !(age >= 0 && age <= STATE_TTL_MS)
    ) {
      throw new BadRequestException(
        "Kirish muddati tugagan. Qaytadan urinib ko'ring.",
      );
    }
  }

  async finish(
    code: string,
    state: string,
    meta: { ip?: string; userAgent?: string },
  ) {
    this.assertEnabled();
    this.assertState(state);
    const user = await this.verify(await this.exchange(code, state));

    const phone = normalizeUzPhone(user.phone_number);
    if (!user.phone_number || user.phone_number_verified === false) {
      throw new BadRequestException(
        'Telegram raqamingizni bermadi. «Ruxsat berish» ni bosing yoki kod bilan kiring.',
      );
    }
    if (!phone) {
      throw new BadRequestException(
        "Hozircha faqat O'zbekiston raqamlari (+998) qabul qilinadi.",
      );
    }
    const session = await this.otp.loginWithTelegram(
      {
        phone,
        userId: user.id ? String(user.id) : null,
        username: user.preferred_username?.slice(0, 64) ?? null,
        firstName: (user.given_name ?? user.name)?.slice(0, 128) ?? null,
      },
      meta,
    );
    return { ...session, telegram_name: user.name?.slice(0, 150) ?? null };
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.oauth}${path}`, {
        ...init,
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
    } catch (e) {
      const { name, cause } = e as Error & { cause?: { code?: string } };
      this.logger.warn(`Telegram ${path}: ${name} ${cause?.code ?? ''}`);
      throw new ServiceUnavailableException(
        "Telegram javob bermadi. Birozdan keyin urinib ko'ring.",
      );
    }
    const json = (await res.json().catch(() => ({}))) as T & {
      error?: string;
    };
    // Telegram xatoni 200 holati bilan ham qaytaradi: {"error":"invalid_grant"}
    if (!res.ok || json.error) {
      // Kod va kalitlar logga tushmaydi, faqat xato turi
      this.logger.warn(
        `Telegram ${path}: ${res.status} ${String(json.error ?? '').slice(0, 60)}`,
      );
      if (res.status >= 500 || json.error === 'invalid_client') {
        throw new ServiceUnavailableException(
          'Telegram orqali kirish vaqtincha ishlamayapti. Kod bilan kiring.',
        );
      }
      throw new BadRequestException(
        "Telegram kirishni tasdiqlamadi. Qaytadan urinib ko'ring.",
      );
    }
    return json;
  }

  private async exchange(code: string, state: string): Promise<string> {
    const id = this.env('TELEGRAM_LOGIN_CLIENT_ID');
    const secret = this.env('TELEGRAM_LOGIN_CLIENT_SECRET');
    const { id_token } = await this.request<{ id_token?: string }>('/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: this.redirectUri,
        client_id: id,
        code_verifier: this.sign('pkce', state),
      }),
    });
    return id_token ?? '';
  }

  private async key(kid?: string): Promise<Jwk | undefined> {
    const find = () =>
      this.keys.list.find((k) => k.kid === kid) ??
      (!kid && this.keys.list.length === 1 ? this.keys.list[0] : undefined);
    if (Date.now() - this.keys.at < KEYS_TTL_MS) {
      const cached = find();
      if (cached) return cached;
    }
    const { keys } = await this.request<{ keys?: Jwk[] }>(
      '/.well-known/jwks.json',
    );
    this.keys = { list: keys ?? [], at: Date.now() };
    return find();
  }

  private async verify(token: string): Promise<IdToken> {
    const header = this.jwt.decode<{
      header?: { kid?: string };
    } | null>(token, { complete: true })?.header;
    const jwk = header && (await this.key(header.kid));
    try {
      if (!jwk) throw new Error('kalit topilmadi');
      const claims = await this.jwt.verifyAsync<IdToken>(token, {
        publicKey: createPublicKey({ key: jwk, format: 'jwk' }).export({
          type: 'spki',
          format: 'pem',
        }),
        algorithms: [...ALGORITHMS],
        issuer: this.oauth,
        clockTolerance: 60,
      });
      const mine = this.env('TELEGRAM_LOGIN_CLIENT_ID');
      if (![claims.aud].flat().some((a) => String(a) === mine)) {
        throw new Error('aud mos emas');
      }
      return claims;
    } catch (e) {
      this.logger.warn(`Telegram id_token rad etildi: ${(e as Error).message}`);
      throw new BadRequestException(
        "Telegram kirishni tasdiqlamadi. Qaytadan urinib ko'ring.",
      );
    }
  }
}
