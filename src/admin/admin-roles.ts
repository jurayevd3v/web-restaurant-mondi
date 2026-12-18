/**
 * Xodim rollari.
 * - SUPER_ADMIN: hammasi. Asosiy (root) super admin logini va paroli .env da turadi.
 * - ADMIN: menyu, xodimlar ro'yxati, izohlar, buyurtmalar; OPERATOR va COURIER yaratadi.
 * - OPERATOR: tushgan buyurtma va bronlarni ko'radi, tasdiqlaydi, holatini o'zgartiradi.
 * - COURIER: faqat o'ziga biriktirilgan buyurtmalarni ko'radi va yetkazadi.
 */
export const SUPER_ADMIN = 'SUPER_ADMIN';
export const ADMIN = 'ADMIN';
export const OPERATOR = 'OPERATOR';
export const COURIER = 'COURIER';

export const STAFF_ROLES = [SUPER_ADMIN, ADMIN, OPERATOR, COURIER];

/** Menyu, kategoriya, fon, xodimlar va izohlarni boshqaradigan rollar. */
export const ALL_ADMIN_ROLES = [ADMIN, SUPER_ADMIN];

/** Buyurtma va bronlar bilan ishlaydigan rollar. */
export const ORDER_STAFF_ROLES = [OPERATOR, ADMIN, SUPER_ADMIN];

/** Kim qaysi rolni boshqara oladi (yaratish, o'zgartirish, o'chirish). */
const MANAGEABLE: Record<string, string[]> = {
  [SUPER_ADMIN]: [SUPER_ADMIN, ADMIN, OPERATOR, COURIER],
  [ADMIN]: [OPERATOR, COURIER],
};

export function canManageRole(actorRole: string, targetRole: string): boolean {
  return (MANAGEABLE[actorRole] ?? []).includes(targetRole);
}
