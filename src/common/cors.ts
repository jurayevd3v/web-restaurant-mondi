const LOCALHOST = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;

/**
 * Brauzer so'rovining Origin'ini tekshiradi (HTTP va Socket.IO uchun bitta qoida).
 * - Origin yo'q (mobil ilova, server, curl) — ruxsat.
 * - ALLOWED_ORIGINS ro'yxatida bor — ruxsat.
 * - CORS_ALLOW_LOCALHOST=true — istalgan portdagi localhost / 127.0.0.1 (lokal sinov uchun).
 * - Dev rejimda ro'yxat bo'sh bo'lsa — hammasi.
 */
export function originChecker(
  allowed: string[],
  isProd: boolean,
  allowLocalhost: boolean,
): (origin: string | undefined) => boolean {
  return (origin) =>
    !origin ||
    allowed.includes(origin) ||
    (allowLocalhost && LOCALHOST.test(origin)) ||
    (!isProd && allowed.length === 0);
}
