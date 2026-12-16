/** O'zbekiston raqami yagona ko'rinishda: +998XXXXXXXXX. */
export const UZ_PHONE_REGEX = /^\+998\d{9}$/;

/**
 * "90 123 45 67", "998901234567", "+998 (90) 123-45-67" → "+998901234567".
 * O'zbekiston raqami bo'lmasa `null`.
 */
export function normalizeUzPhone(input: unknown): string | null {
  if (typeof input !== 'string' && typeof input !== 'number') return null;
  const digits = String(input).replace(/\D/g, '');
  if (digits.length === 9) return `+998${digits}`;
  if (digits.length === 12 && digits.startsWith('998')) return `+${digits}`;
  return null;
}

/** Logda raqamni to'liq ko'rsatmaslik uchun: +99890*****67. */
export function maskPhone(phone?: string | null): string {
  if (!phone || phone.length < 8) return '***';
  return `${phone.slice(0, 6)}*****${phone.slice(-2)}`;
}
