const ROUND_TO = 100;

/**
 * Mijoz to'laydigan narx (so'm): chegirma ayrilib, 100 so'mgacha pastga yaxlitlanadi.
 * Sayt, buyurtma va hisobot shu bitta hisobdan foydalanadi. Narx noto'g'ri yozilgan bo'lsa — null.
 */
export function finalPrice(
  price: string | number,
  discount?: string | number | null,
): number | null {
  const full = Number(String(price ?? '').replace(/\s/g, ''));
  if (!Number.isInteger(full) || full <= 0) return null;
  const raw = String(discount ?? '').trim();
  const percent = /^\d{1,2}$/.test(raw) ? Number(raw) : 0;
  if (!percent) return full;
  const exact = Math.floor((full * (100 - percent)) / 100);
  return Math.floor(exact / ROUND_TO) * ROUND_TO || Math.max(exact, 1);
}
