import { Logger, OnModuleDestroy } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { OnGatewayInit, WebSocketGateway } from '@nestjs/websockets';
import { Request } from 'express';
import { Namespace, Socket } from 'socket.io';
import { COURIER, ORDER_STAFF_ROLES } from '../admin/admin-roles';
import { Admin } from '../admin/models/admin.model';
import { AuthUser } from '../decorators/current-user.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';

/** Operator, admin va super admin: barcha buyurtma va bronlar. */
export const ROOM_ORDERS = 'orders';
/** Barcha kuryerlar: bo'sh buyurtmalar ro'yxati o'zgardi. */
export const ROOM_COURIERS = 'couriers';
export const courierRoom = (id: number) => `courier:${id}`;
const userRoom = (id: number) => `user:${id}`;

const MAX_SOCKETS_PER_USER = 5;
const REVALIDATE_MS = 60_000;

/**
 * Xodimlar uchun real-time kanal (Socket.IO, namespace `/staff`).
 * Ulanishda xodimning access tokeni tekshiriladi (HTTP so'rovlardagi bilan bir xil:
 * imzo, token turi, bazadagi token_version va is_active). Mijozdan hech qanday
 * xabar qabul qilinmaydi — kanal faqat serverdan xodimga.
 */
@WebSocketGateway({ namespace: '/staff' })
export class RealtimeGateway implements OnGatewayInit, OnModuleDestroy {
  private readonly logger = new Logger('Realtime');
  private nsp?: Namespace;
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly auth: JwtAuthGuard,
    @InjectModel(Admin) private readonly admins: typeof Admin,
  ) {}

  afterInit(nsp: Namespace) {
    this.nsp = nsp;

    // Token tekshiruvi ulanishdan OLDIN: yaroqsiz token bilan socket ochilmaydi
    nsp.use(async (socket, next) => {
      try {
        const raw =
          socket.handshake.auth?.token ??
          socket.handshake.headers.authorization;
        const token =
          typeof raw === 'string' ? raw.replace(/^Bearer\s+/i, '') : '';
        if (!token) throw new Error('no token');
        const user = await this.auth.authenticate({
          headers: { authorization: `Bearer ${token}` },
        } as Request);
        socket.data.user = user;
        next();
      } catch {
        next(new Error('unauthorized'));
      }
    });

    nsp.on('connection', (socket) => void this.onConnect(socket));

    // Chiqish, parol o'zgarishi yoki bloklashdan keyin ochiq socketlar ham uziladi
    this.timer = setInterval(() => void this.revalidate(), REVALIDATE_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async onConnect(socket: Socket) {
    const user = socket.data.user as AuthUser;
    await socket.join(userRoom(user.id));
    if (ORDER_STAFF_ROLES.includes(user.role)) await socket.join(ROOM_ORDERS);
    if (user.role === COURIER) {
      await socket.join(ROOM_COURIERS);
      await socket.join(courierRoom(user.id));
    }

    // Bitta xodimga cheklangan ulanish: eng eskisi uziladi
    const mine = await this.nsp.in(userRoom(user.id)).fetchSockets();
    if (mine.length > MAX_SOCKETS_PER_USER) {
      mine
        .sort((a, b) => a.handshake.issued - b.handshake.issued)
        .slice(0, mine.length - MAX_SOCKETS_PER_USER)
        .forEach((s) => s.disconnect(true));
    }
    socket.emit('ready', { id: user.id, role: user.role });
    this.logger.log(
      `Ulandi: xodim=${user.id} rol=${user.role} ip=${socket.handshake.address}`,
    );
  }

  private async revalidate() {
    if (!this.nsp) return;
    const sockets = await this.nsp.fetchSockets();
    if (!sockets.length) return;
    const ids = [...new Set(sockets.map((s) => (s.data.user as AuthUser).id))];
    const rows = await this.admins.findAll({
      where: { id: ids },
      attributes: ['id', 'role', 'is_active', 'token_version'],
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const s of sockets) {
      const user = s.data.user as AuthUser & { tv?: number };
      const row = byId.get(user.id);
      if (
        !row ||
        !row.is_active ||
        row.role !== user.role ||
        row.token_version !== user.tv
      ) {
        s.emit('session:expired');
        s.disconnect(true);
      }
    }
  }

  /** Xonaga hodisa yuboradi (socket server hali tayyor bo'lmasa jim o'tadi). */
  emit(room: string, event: string, payload: unknown) {
    this.nsp?.to(room).emit(event, payload);
  }
}
