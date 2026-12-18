import { INestApplicationContext, Logger } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { ServerOptions } from 'socket.io';

/** Socket.IO sozlamalari: HTTP bilan bir xil CORS ro'yxati va kichik xabar hajmi. */
export class AppIoAdapter extends IoAdapter {
  private readonly corsLogger = new Logger('SocketCORS');

  constructor(
    app: INestApplicationContext,
    private readonly allowedOrigins: string[],
    private readonly isProd: boolean,
  ) {
    super(app);
  }

  createIOServer(port: number, options?: ServerOptions) {
    return super.createIOServer(port, {
      ...options,
      path: '/socket.io',
      serveClient: false,
      // Mijozdan xabar kutilmaydi — katta paket yuborib xotirani to'ldirib bo'lmaydi
      maxHttpBufferSize: 10_000,
      connectTimeout: 10_000,
      pingInterval: 25_000,
      pingTimeout: 20_000,
      cors: {
        origin: (origin, callback) => {
          if (!origin) return callback(null, true);
          if (
            this.allowedOrigins.includes(origin) ||
            (!this.isProd && this.allowedOrigins.length === 0)
          ) {
            return callback(null, true);
          }
          this.corsLogger.warn(`Bloklangan origin: ${origin}`);
          callback(null, false);
        },
        credentials: true,
      },
    } as ServerOptions);
  }
}
