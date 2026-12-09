/**
 * Admin rollari.
 * - SUPER_ADMIN: menyu bilan birga boshqa adminlarni ham boshqaradi (yaratish,
 *   login/parolni tiklash, o'chirish).
 * - ADMIN: faqat menyu, xodimlar va izohlar; o'z akkauntini o'zgartira oladi.
 */
export const SUPER_ADMIN = 'SUPER_ADMIN';
export const ADMIN = 'ADMIN';

/** Menyu va boshqa umumiy bo'limlarga kira oladigan rollar. */
export const ALL_ADMIN_ROLES = [ADMIN, SUPER_ADMIN];
