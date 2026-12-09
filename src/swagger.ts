import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { createHash, timingSafeEqual } from 'crypto';
import { NextFunction, Request, Response } from 'express';

const digest = (v: string) => createHash('sha256').update(v).digest();
const safeEqual = (a: string, b: string) =>
  timingSafeEqual(digest(a), digest(b));

/** Swagger UI. Login va parol berilsa, Basic auth bilan yopiladi. */
export function setupSwagger(
  app: INestApplication,
  opts: { user?: string; password?: string },
) {
  if (opts.user && opts.password) {
    app.use(
      ['/api/docs', '/api/docs-json'],
      (req: Request, res: Response, next: NextFunction) => {
        const [scheme, encoded] = (req.headers.authorization ?? '').split(' ');
        const decoded =
          scheme === 'Basic' && encoded
            ? Buffer.from(encoded, 'base64').toString()
            : '';
        const index = decoded.indexOf(':');
        const ok =
          index > 0 &&
          safeEqual(decoded.slice(0, index), opts.user) &&
          safeEqual(decoded.slice(index + 1), opts.password);
        if (ok) return next();
        res.setHeader('WWW-Authenticate', 'Basic realm="API docs"');
        res.status(401).send('Unauthorized');
      },
    );
  }

  const config = new DocumentBuilder()
    .setTitle('Mondi API')
    .setDescription('Mondi restoran menyusi API hujjati')
    .setVersion('1.0.0')
    .addBearerAuth()
    .addApiKey(
      { type: 'apiKey', name: 'x-admin-secret', in: 'header' },
      'admin-secret',
    )
    .build();
  SwaggerModule.setup(
    'api/docs',
    app,
    SwaggerModule.createDocument(app, config),
  );
}
