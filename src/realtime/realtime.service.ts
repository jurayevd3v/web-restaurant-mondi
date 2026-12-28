import { Injectable } from '@nestjs/common';
import { RealtimeGateway, ROOM_ORDERS } from './realtime.gateway';

interface OrderLike {
  id: number;
  status: string;
  type: string;
  source: string;
  total: number;
  payment_method: string;
  payment_status: string;
  customer_name: string;
  scheduled_at: Date | null;
}

interface ReservationLike {
  id: number;
  status: string;
  reserved_at: Date;
  table_id: number | null;
  guests: number;
  customer_name: string;
  source: 'site' | 'staff' | 'tablet';
}

/**
 * Buyurtma va bron o'zgarishlarini xodimlarga socket orqali yetkazadi.
 * Xabar — qisqa signal: panel uni olgach kerakli ro'yxatni REST orqali yangilaydi.
 */
@Injectable()
export class RealtimeService {
  constructor(private readonly gateway: RealtimeGateway) {}

  /**
   * @param event 'order:new' — operator ko'rishi kerak bo'lgan yangi buyurtma (ovozli signal);
   *              'order:updated' — mavjud buyurtma o'zgardi.
   */
  order(
    event: 'order:new' | 'order:updated',
    order: OrderLike,
    reason: string,
  ) {
    this.gateway.emit(ROOM_ORDERS, event, {
      id: order.id,
      status: order.status,
      type: order.type,
      source: order.source,
      total: order.total,
      payment_method: order.payment_method,
      payment_status: order.payment_status,
      customer_name: order.customer_name,
      scheduled_at: order.scheduled_at,
      reason,
    });
  }

  /** Zal rejasi o'zgardi — ochiq paneldagi ikkinchi admin rejani yangilaydi. */
  hall(hallId: number) {
    this.gateway.emit(ROOM_ORDERS, 'hall:updated', { hall_id: hallId });
  }

  /** Yetkazish, olib ketish, zal yoki bron qabul qilish yopildi/ochildi. */
  ordering() {
    this.gateway.emit(ROOM_ORDERS, 'ordering:updated', {});
  }

  reservation(
    event: 'reservation:new' | 'reservation:updated',
    r: ReservationLike,
  ) {
    this.gateway.emit(ROOM_ORDERS, event, {
      id: r.id,
      status: r.status,
      reserved_at: r.reserved_at,
      table_id: r.table_id,
      guests: r.guests,
      customer_name: r.customer_name,
      source: r.source,
    });
  }
}
