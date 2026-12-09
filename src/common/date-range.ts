import { BadRequestException } from '@nestjs/common';

export interface DateRange {
  start: Date;
  /** Oraliqqa kirmaydi (start <= sana < end). */
  end: Date;
}

function parseDay(day: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '');
  const date = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    : null;
  if (!date || date.getMonth() !== Number(m[2]) - 1) {
    throw new BadRequestException("Sana formati noto'g'ri (YYYY-MM-DD)");
  }
  return date;
}

const addDays = (date: Date, days: number) => {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
};

export function dayRange(day: string): DateRange {
  const start = parseDay(day);
  return { start, end: addDays(start, 1) };
}

/** Berilgan kun tushgan hafta: dushanbadan keyingi dushanbagacha. */
export function weekRange(day: string): DateRange {
  const date = parseDay(day);
  const dayOfWeek = date.getDay();
  const start = addDays(date, dayOfWeek === 0 ? -6 : 1 - dayOfWeek);
  return { start, end: addDays(start, 7) };
}

export function monthRange(month: string): DateRange {
  const m = /^(\d{4})-(\d{1,2})$/.exec(month ?? '');
  const mon = m ? Number(m[2]) : 0;
  if (!m || mon < 1 || mon > 12) {
    throw new BadRequestException("Oy formati noto'g'ri (YYYY-MM)");
  }
  const year = Number(m[1]);
  return { start: new Date(year, mon - 1, 1), end: new Date(year, mon, 1) };
}

export function yearRange(year: string): DateRange {
  if (!/^\d{4}$/.test(year ?? '')) {
    throw new BadRequestException("Yil formati noto'g'ri (YYYY)");
  }
  const y = Number(year);
  return { start: new Date(y, 0, 1), end: new Date(y + 1, 0, 1) };
}
