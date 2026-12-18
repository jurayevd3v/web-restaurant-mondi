import { Injectable } from '@nestjs/common';
import { OrderSource, OrderStatus, OrderType } from '../orders/order.constants';
import {
  courierRoom,
  RealtimeGateway,
  ROOM_COURIERS,
  ROOM_ORDERS,
} from './realtime.gateway';

interface OrderLike {
  id: number;
  status: string;
  type: string;
  source: string;
  total: number;
  payment_method: string;
  payment_status: string;
  courier_id: number | null;
  customer_name: string;
  scheduled_at: Date | null;
}

interface ReservationLike {
  id: number;
  status: string;
  reserved_at: Date;
  guests: number;
  customer_name: string;
}

/**
 * Buyurtma va bron o'zgarishlarini xodimlarga socket orqali yetkazadi.
 * Xabar — qisqa signal: panel uni olgach kerakli ro'yxatni REST orqali yangilaydi.
 * Kuryerlarga mijoz ma'lumoti yuborilmaydi (faqat buyurtma raqami va holati).
 */
@Injectable()
export class RealtimeService {
  constructor(private readonly gateway: RealtimeGateway) {}

  /**
   * @param event 'order:new' — operator ko'rishi kerak bo'lgan yangi buyurtma (ovozli signal);
   *              'order:updated' — mavjud buyurtma o'zgardi.
   * @param previousCourierId kuryer almashgan bo'lsa — avvalgisiga ham xabar boradi.
   */
  order(
    event: 'order:new' | 'order:updated',
    order: OrderLike,
    reason: string,
    previousCourierId?: number | null,
  ) {
    this.gateway.emit(ROOM_ORDERS, event, {
      id: order.id,
      status: order.status,
      type: order.type,
      source: order.source,
      total: order.total,
      payment_method: order.payment_method,
      payment_status: order.payment_status,
      courier_id: order.courier_id,
      customer_name: order.customer_name,
      scheduled_at: order.scheduled_at,
      reason,
    });

    if (order.type !== OrderType.DELIVERY || order.source !== OrderSource.SITE)
      return;
    const signal = { id: order.id, status: order.status, reason };
    if (order.courier_id)
      this.gateway.emit(courierRoom(order.courier_id), 'courier:order', signal);
    if (previousCourierId && previousCourierId !== order.courier_id) {
      this.gateway.emit(courierRoom(previousCourierId), 'courier:order', {
        ...signal,
        reason: 'unassigned',
      });
    }
    // Bo'sh buyurtmalar ro'yxati o'zgargan bo'lishi mumkin: paydo bo'ldi, olindi yoki bekor qilindi
    const inKitchen =
      order.status === OrderStatus.PREPARING ||
      order.status === OrderStatus.READY;
    if (
      inKitchen ||
      reason === 'cancelled' ||
      previousCourierId !== undefined
    ) {
      this.gateway.emit(ROOM_COURIERS, 'courier:available', {
        id: order.id,
        status: order.status,
        available: inKitchen && !order.courier_id,
      });
    }
  }

  reservation(
    event: 'reservation:new' | 'reservation:updated',
    r: ReservationLike,
  ) {
    this.gateway.emit(ROOM_ORDERS, event, {
      id: r.id,
      status: r.status,
      reserved_at: r.reserved_at,
      guests: r.guests,
      customer_name: r.customer_name,
    });
  }
}
