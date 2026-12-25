/** Kafe vaqt mintaqasi: Toshkent, UTC+5 (yozgi vaqt yo'q). */
const TZ_OFFSET_MIN = 5 * 60;

function parseHm(value: string | undefined, fallback: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((value ?? '').trim());
  if (!m) return fallback;
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  return minutes >= 0 && minutes <= 24 * 60 ? minutes : fallback;
}

/** Berilgan lahzaning Toshkent vaqti bo'yicha kun ichidagi daqiqasi (0..1439). */
export function tashkentMinutes(date: Date): number {
  const utc = date.getUTCHours() * 60 + date.getUTCMinutes();
  return (utc + TZ_OFFSET_MIN) % (24 * 60);
}

/**
 * Ish vaqti ichidami. `open`/`close` — "07:00" / "24:00" ko'rinishida.
 * Yopilish ochilishdan kichik bo'lsa (masalan 07:00–02:00), yarim tundan o'tadi deb olinadi.
 */
export function isWithinWorkHours(
  date: Date,
  open?: string,
  close?: string,
): boolean {
  const from = parseHm(open, 7 * 60);
  const to = parseHm(close, 24 * 60);
  const now = tashkentMinutes(date);
  return from <= to ? now >= from && now < to : now >= from || now < to;
}

/** Ikki nuqta orasidagi masofa, km (haversine). */
export function distanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Filtr sanasini lahzaga aylantiradi. Faqat sana ("2026-12-19") kelsa — Toshkent
 * vaqti bo'yicha o'sha kunning boshi; `endOfDay` bo'lsa keyingi kunning boshi
 * (ya'ni `to` kuni ham oraliqqa kiradi). To'liq vaqt (ISO 8601) o'zgarmaydi.
 * Noto'g'ri qiymat — null.
 */
export function parseFilterDate(value: unknown, endOfDay = false): Date | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const v = value.trim();
  const m = DATE_ONLY.exec(v);
  if (m) {
    const start = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00+05:00`);
    if (Number.isNaN(start.getTime())) return null;
    return endOfDay ? new Date(start.getTime() + 24 * 60 * 60_000) : start;
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Toshkent vaqti, o'qish uchun: "26.12 19:30". */
export function formatTashkent(date: Date): string {
  const iso = new Date(date.getTime() + TZ_OFFSET_MIN * 60_000).toISOString();
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)} ${iso.slice(11, 16)}`;
}
