/** Buyurtma holatlari. */
export const OrderStatus = {
  /** Kutilmoqda: operator hali tasdiqlamagan (yoki onlayn to'lov kutilmoqda). */
  PENDING: 'pending',
  /** Oshxonada tayyorlanmoqda. */
  PREPARING: 'preparing',
  /** Tayyor: kuryerni yoki mijozni kutmoqda. */
  READY: 'ready',
  /** Jo'natildi: kuryer yo'lda (faqat yetkazib berish). */
  ON_THE_WAY: 'on_the_way',
  /** Yetib bordi / mijozga topshirildi — buyurtma yopildi. */
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
} as const;
export type OrderStatusValue = (typeof OrderStatus)[keyof typeof OrderStatus];
export const ORDER_STATUSES = Object.values(OrderStatus);
export const ACTIVE_STATUSES: string[] = [
  OrderStatus.PENDING,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.ON_THE_WAY,
];

export const OrderType = {
  DELIVERY: 'delivery',
  PICKUP: 'pickup',
  DINE_IN: 'dine_in',
} as const;
export const ORDER_TYPES = Object.values(OrderType);

export const PaymentMethod = {
  CASH: 'cash',
  CARD_ON_DELIVERY: 'card_on_delivery',
  PAYME: 'payme',
  CLICK: 'click',
} as const;
export const PAYMENT_METHODS = Object.values(PaymentMethod);
export const ONLINE_METHODS: string[] = [
  PaymentMethod.PAYME,
  PaymentMethod.CLICK,
];

export const PaymentStatus = {
  UNPAID: 'unpaid',
  PAID: 'paid',
  /** To'langan buyurtma bekor qilindi — pulni provayder kabinetidan qaytarish kerak. */
  REFUND_REQUIRED: 'refund_required',
  REFUNDED: 'refunded',
} as const;

export const OrderSource = {
  SITE: 'site',
  TEZ_YETKAZ: 'tez_yetkaz',
} as const;

/** Ruxsat etilgan o'tishlar. Yetkazib berish va olib ketish/kafeda yo'li farq qiladi. */
export function nextStatuses(status: string, type: string): string[] {
  const delivery = type === OrderType.DELIVERY;
  switch (status) {
    case OrderStatus.PENDING:
      return [OrderStatus.PREPARING, OrderStatus.CANCELLED];
    case OrderStatus.PREPARING:
      return [OrderStatus.READY, OrderStatus.CANCELLED];
    case OrderStatus.READY:
      return [
        delivery ? OrderStatus.ON_THE_WAY : OrderStatus.DELIVERED,
        OrderStatus.CANCELLED,
      ];
    case OrderStatus.ON_THE_WAY:
      return [OrderStatus.DELIVERED, OrderStatus.CANCELLED];
    default:
      return [];
  }
}

export const STATUS_LABEL_UZ: Record<string, string> = {
  pending: 'Kutilmoqda',
  preparing: 'Oshxonada tayyorlanmoqda',
  ready: 'Tayyor',
  on_the_way: "Jo'natildi — kuryer yo'lda",
  delivered: 'Yetkazildi',
  cancelled: 'Bekor qilindi',
};
