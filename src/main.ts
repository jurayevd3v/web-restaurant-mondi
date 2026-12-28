import { setDefaultResultOrder } from 'dns';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as cookieParser from 'cookie-parser';
import { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { Server } from 'http';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'net';
import { extname } from 'path';
import { AppModule } from './app.module';
import { UPLOAD_ROOT } from './files/files.service';
import { AllExceptionsFilter } from './filters/all-exceptions.filter';
import { originChecker } from './common/cors';
import { AppIoAdapter } from './realtime/io.adapter';
import { setupSwagger } from './swagger';

// Tashqi so'rovlar (Telegram) uchun avval IPv4: serverda IPv6 chiqishi ishlamasligi mumkin
setDefaultResultOrder('ipv4first');
// Node IPv4 ga atigi 250 ms beradi, keyin IPv6 ga o'tadi va so'rov yiqiladi: sekin tarmoqda kod va kirish yo'qolmasin
setDefaultAutoSelectFamilyAttemptTimeout(5000);

const logger = new Logger('Bootstrap');

/** Zaif yoki unutilgan sozlamalar bilan ishga tushib ketmaslik uchun. */
function assertConfig(config: ConfigService, isProd: boolean) {
  const access = config.get<string>('ACCESS_TOKEN_KEY') ?? '';
  const refresh = config.get<string>('REFRESH_TOKEN_KEY') ?? '';
  const customerKey = config.get<string>('CUSTOMER_TOKEN_KEY') ?? '';
  const rootPassword = config.get<string>('SUPER_ADMIN_PASSWORD') ?? '';
  const problems: string[] = [];
  if (access.length < 32)
    problems.push("ACCESS_TOKEN_KEY kamida 32 belgi bo'lishi kerak");
  if (refresh.length < 32)
    problems.push("REFRESH_TOKEN_KEY kamida 32 belgi bo'lishi kerak");
  if (customerKey.length < 32)
    problems.push("CUSTOMER_TOKEN_KEY kamida 32 belgi bo'lishi kerak");
  if (new Set([access, refresh, customerKey]).size < 3)
    problems.push(
      'ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY va CUSTOMER_TOKEN_KEY bir-biridan farq qilishi kerak',
    );
  if (isProd) {
    if (!config.get<string>('SUPER_ADMIN_PHONE') || !rootPassword)
      problems.push(
        'Production rejimida SUPER_ADMIN_PHONE va SUPER_ADMIN_PASSWORD majburiy',
      );
    else if (
      rootPassword.length < 10 ||
      !/[A-Za-z]/.test(rootPassword) ||
      !/\d/.test(rootPassword)
    )
      problems.push(
        "SUPER_ADMIN_PASSWORD kamida 10 belgi, harf va raqam bo'lishi kerak",
      );
    if (config.get('OTP_DEV_ECHO') === 'true')
      problems.push('OTP_DEV_ECHO production rejimida yoqilmasligi kerak');
  }
  if (isProd && !config.get<string>('ALLOWED_ORIGINS'))
    problems.push('Production rejimida ALLOWED_ORIGINS majburiy');
  if (problems.length)
    throw new Error(`.env sozlamalarida xato:\n - ${problems.join('\n - ')}`);
}

/** Eski yuklangan fayllar uchun kengaytma → Content-Type (nosniff bilan to'g'ri ko'rinishi uchun). */
const IMAGE_TYPES: Record<string, string> = {
  '.jfif': 'image/jpeg',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.avif': 'image/avif',
};

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn', 'log'],
    bodyParser: false,
    rawBody: true, // Tez Yetkaz webhook imzosi xom tana bo'yicha tekshiriladi
  });

  const config = app.get(ConfigService);
  const port = Number(config.get('API_PORT')) || 9999;
  const isProd = config.get('NODE_ENV') === 'production';
  assertConfig(config, isProd);

  // nginx ortida haqiqiy mijoz IP sini olish uchun. Qiymat — oldidagi proksilar soni.
  app.set('trust proxy', Number(config.get('TRUST_PROXY') ?? 1));
  app.disable('x-powered-by');

  // --- Xavfsizlik sarlavhalari ---
  app.use(
    helmet({
      contentSecurityPolicy: false, // JSON API; Swagger UI inline skript ishlatadi
      crossOriginResourcePolicy: { policy: 'cross-origin' }, // rasmlar boshqa domendagi saytda ko'rinishi uchun
      hsts: isProd ? { maxAge: 31_536_000, includeSubDomains: true } : false,
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );

  // --- So'rov tanasi hajmi cheklovi (katta JSON bilan xotirani to'ldirishga qarshi) ---
  // Payme so'rovlari `text/json` turida keladi
  app.useBodyParser('json', {
    limit: '100kb',
    type: ['application/json', 'text/json'],
  });
  app.useBodyParser('urlencoded', {
    limit: '50kb',
    extended: false,
    parameterLimit: 50,
  });
  app.use(cookieParser());

  // --- CORS: faqat ruxsat etilgan domenlar ---
  const allowedOrigins = (config.get<string>('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
  const allowLocalhost = config.get<string>('CORS_ALLOW_LOCALHOST') === 'true';
  const originAllowed = originChecker(allowedOrigins, isProd, allowLocalhost);
  logger.log(
    `Ruxsat etilgan originlar: ${allowedOrigins.length ? allowedOrigins.join(', ') : isProd ? '-' : 'hammasi (dev)'}${allowLocalhost ? ' + localhost' : ''}`,
  );
  app.useWebSocketAdapter(new AppIoAdapter(app, originAllowed));
  const corsLogger = new Logger('CORS');
  app.enableCors({
    origin: (origin, callback) => {
      // Origin yo'q — brauzerdan tashqari mijozlar (mobil ilova, server)
      if (originAllowed(origin)) return callback(null, true);
      corsLogger.warn(`Bloklangan origin: ${origin}`);
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['Retry-After'],
    maxAge: 86_400,
  });

  // --- Yuklangan rasmlar: avvalgidek ildizdan beriladi (https://.../<fayl nomi>) ---
  app.useStaticAssets(UPLOAD_ROOT, {
    index: false,
    dotfiles: 'deny',
    redirect: false,
    maxAge: '30d',
    immutable: true,
    setHeaders: (res: Response, path: string) => {
      const type = IMAGE_TYPES[extname(path).toLowerCase()];
      if (type) res.setHeader('Content-Type', type);
      // Rasm o'rniga HTML/skript yuklangan bo'lsa ham brauzerda bajarilmaydi
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    },
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true, // DTO da yo'q maydon yuborilsa — 400
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  // --- So'rovlar jurnali (IP — req.ip, sarlavhadan emas) ---
  const http = new Logger('HTTP');
  app.use((req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();
    res.on('finish', () => {
      if (!req.originalUrl.startsWith('/api/')) return;
      const line = `${req.method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${Date.now() - start}ms ip=${req.ip}`;
      if (res.statusCode >= 500) http.error(line);
      else if ([401, 403, 429].includes(res.statusCode)) http.warn(line);
      else if (!isProd || req.method !== 'GET') http.log(line);
    });
    next();
  });

  // --- Swagger: production da standart yopiq ---
  const swaggerEnabled = !isProd || config.get('SWAGGER_ENABLED') === 'true';
  if (swaggerEnabled) {
    const user = config.get<string>('SWAGGER_USER');
    const password = config.get<string>('SWAGGER_PASSWORD');
    if (isProd && !(user && password)) {
      logger.warn(
        "SWAGGER_USER / SWAGGER_PASSWORD bo'sh — production da Swagger ochilmaydi",
      );
    } else {
      setupSwagger(app, { user, password });
      logger.log(`Swagger: http://localhost:${port}/api/docs`);
    }
  }

  app.enableShutdownHooks();
  // Prod'da faqat 127.0.0.1 — API ga faqat nginx orqali kiriladi. Docker ichida API_HOST=0.0.0.0.
  const host =
    config.get<string>('API_HOST') || (isProd ? '127.0.0.1' : '0.0.0.0');
  await app.listen(port, host);

  // --- Sekin ulanish (Slowloris) hujumlariga qarshi taymerlar ---
  const server = app.getHttpServer() as Server;
  server.headersTimeout = 15_000;
  server.requestTimeout = 120_000;
  server.keepAliveTimeout = 65_000; // nginx keepalive (60s) dan biroz ko'p
  server.maxHeadersCount = 100;

  logger.log(
    `Mondi API [${isProd ? 'production' : 'development'}] http://${host}:${port}/api`,
  );
}

bootstrap().catch((err: unknown) => {
  logger.error(
    err instanceof Error ? err.message : err,
    err instanceof Error ? err.stack : undefined,
  );
  process.exit(1);
});
