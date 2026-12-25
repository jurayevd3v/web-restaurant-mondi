/** Buyurtma holatlari. */
export const OrderStatus = {
  /** Kutilmoqda: kafe taomlar borligini hali tasdiqlamagan (yoki onlayn to'lov kutilmoqda). */
  PENDING: 'pending',
  /** Kafe tasdiqladi, tayyorlanmoqda. Yetkazib berish buyurtmasi shu paytda Tez Yetkazga ketadi. */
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

/** Tez Yetkazdan keladigan holatlar, jarayon tartibida. */
const PARTNER_FLOW: string[] = [
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.ON_THE_WAY,
  OrderStatus.DELIVERED,
];

/**
 * Hamkor oraliq holatni tashlab ketishi mumkin (preparing → on_the_way). Orqaga faqat bitta
 * yo'l bor: kuryer yo'lda almashtirilsa on_the_way → ready.
 */
export function partnerNextStatuses(status: string): string[] {
  const at = PARTNER_FLOW.indexOf(status);
  if (at === -1 || status === OrderStatus.DELIVERED) return [];
  return [
    ...PARTNER_FLOW.slice(at + 1),
    ...(status === OrderStatus.ON_THE_WAY ? [OrderStatus.READY] : []),
    OrderStatus.CANCELLED,
  ];
}

/** Mijozga ko'rinadigan kuryer bosqichi. */
export const DELIVERY_LABEL_UZ: Record<string, string> = {
  new: 'Kuryer kutilmoqda',
  assigned: "Kuryer restoranga yo'lda",
  onway: "Kuryer sizga yo'lda",
  delivered: 'Yetkazildi',
  cancelled: 'Bekor qilindi',
};

export const STATUS_LABEL_UZ: Record<string, string> = {
  pending: 'Kutilmoqda',
  preparing: 'Tasdiqlandi, tayyorlanmoqda',
  ready: 'Tayyor',
  on_the_way: "Jo'natildi — kuryer yo'lda",
  delivered: 'Yetkazildi',
  cancelled: 'Bekor qilindi',
};
