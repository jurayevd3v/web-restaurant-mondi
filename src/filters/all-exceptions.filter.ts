import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

/**
 * 429 da qancha kutish kerakligi (soniya). Throttler bloklaganda javobga
 * `Retry-After-short|medium|long` sarlavhasini qo'yadi; akkaunt bloki esa
 * vaqtni xabarning o'zida ("N daqiqadan so'ng") beradi.
 */
function retryAfterSeconds(
  res: Response,
  message: string | string[],
): number | undefined {
  let seconds = 0;
  for (const [key, value] of Object.entries(res.getHeaders())) {
    if (!key.toLowerCase().startsWith('retry-after')) continue;
    const n = Number(value);
    if (Number.isFinite(n) && n > seconds) seconds = n;
  }
  if (!seconds && typeof message === 'string') {
    const m = /(\d+)\s*daqiqa/.exec(message);
    if (m) seconds = Number(m[1]) * 60;
  }
  return seconds > 0 ? Math.ceil(seconds) : undefined;
}

function waitText(seconds: number): string {
  return seconds < 60
    ? `${seconds} soniyadan`
    : `${Math.ceil(seconds / 60)} daqiqadan`;
}

/**
 * Barcha xatolarni yagona formatga keltiradi va ichki tafsilotlarni
 * (stack trace, SQL matni) tashqariga chiqarmaydi.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Serverda ichki xatolik yuz berdi';
    let error = 'Internal Server Error';
    let explicitRetryAfter: number | undefined;

    const name = (exception as { name?: string })?.name ?? '';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
        error = exception.name;
      } else {
        const b = body as {
          message?: string | string[];
          error?: string;
          retry_after?: number;
        };
        if (typeof b.retry_after === 'number')
          explicitRetryAfter = b.retry_after;
        message = b.message ?? exception.message;
        error = b.error ?? exception.name;
      }
      if (exception.name === 'ThrottlerException') {
        message =
          "Juda ko'p so'rov yuborildi. Birozdan so'ng qayta urinib ko'ring.";
        error = 'Too Many Requests';
      }
    } else if (name === 'SequelizeUniqueConstraintError') {
      status = HttpStatus.CONFLICT;
      message = 'Bunday qiymatli yozuv allaqachon mavjud';
      error = 'Conflict';
    } else if (name === 'SequelizeForeignKeyConstraintError') {
      status = HttpStatus.CONFLICT;
      message =
        "Bog'langan yozuv topilmadi yoki bu yozuvga boshqa ma'lumotlar bog'langan";
      error = 'Conflict';
    } else if (name === 'PayloadTooLargeError') {
      status = HttpStatus.PAYLOAD_TOO_LARGE;
      message = "So'rov hajmi juda katta";
      error = 'Payload Too Large';
    } else if (name === 'SyntaxError' || name === 'BadRequestError') {
      status = HttpStatus.BAD_REQUEST;
      message = "So'rov formati noto'g'ri";
      error = 'Bad Request';
    }

    if (status >= 500) {
      this.logger.error(
        `${req.method} ${req.originalUrl}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    // 429: kutish vaqtini frontend o'qiy oladigan qilib beramiz —
    // body da `retry_after` (soniya) va standart `Retry-After` sarlavhasi
    let retryAfter: number | undefined;
    if (status === Number(HttpStatus.TOO_MANY_REQUESTS)) {
      retryAfter = explicitRetryAfter ?? retryAfterSeconds(res, message);
      if (retryAfter && !res.headersSent) {
        res.setHeader('Retry-After', String(retryAfter));
        if (name === 'ThrottlerException') {
          message = `Juda ko'p so'rov yuborildi. ${waitText(retryAfter)} so'ng qayta urinib ko'ring.`;
        }
      }
    }

    if (res.headersSent) return;
    res.status(status).json({
      statusCode: status,
      error,
      message,
      ...(retryAfter ? { retry_after: retryAfter } : {}),
      path: req.originalUrl,
      timestamp: new Date().toISOString(),
    });
  }
}
