/**
 * Xodim rollari.
 * - SUPER_ADMIN: hammasi. Asosiy (root) super admin logini va paroli .env da turadi.
 * - ADMIN: menyu, xodimlar ro'yxati, izohlar, buyurtmalar; OPERATOR yaratadi.
 * - OPERATOR: tushgan buyurtma va bronlarni ko'radi, tasdiqlaydi, holatini o'zgartiradi.
 * Kuryer roli yo'q: yetkazib berish to'liq Tez Yetkazda.
 */
export const SUPER_ADMIN = 'SUPER_ADMIN';
export const ADMIN = 'ADMIN';
export const OPERATOR = 'OPERATOR';

export const STAFF_ROLES = [SUPER_ADMIN, ADMIN, OPERATOR];

/** Menyu, kategoriya, fon, xodimlar va izohlarni boshqaradigan rollar. */
export const ALL_ADMIN_ROLES = [ADMIN, SUPER_ADMIN];

/** Buyurtma va bronlar bilan ishlaydigan rollar. */
export const ORDER_STAFF_ROLES = [OPERATOR, ADMIN, SUPER_ADMIN];

/**
 * Kim qaysi rolni boshqara oladi (yaratish, o'zgartirish, o'chirish).
 * SUPER_ADMIN bekor qilingan eski rollarni (COURIER) ham ko'radi va o'chira oladi.
 */
export function canManageRole(actorRole: string, targetRole: string): boolean {
  if (actorRole === SUPER_ADMIN) return true;
  return actorRole === ADMIN && targetRole === OPERATOR;
}
