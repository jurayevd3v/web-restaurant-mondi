import { BadRequestException, Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { formatTashkent, parseFilterDate } from '../common/work-hours';
import {
  ONLINE_METHODS,
  ORDER_TYPES,
  STATUS_LABEL_UZ,
} from './order.constants';

const DAY_MS = 24 * 60 * 60_000;
const MAX_DAYS = 366;
const TOP_LIMIT = 20;
/** Shu daqiqadan oshsa — kechikkan. */
const NORM_MIN: Record<string, number> = { accept: 5, prepare: 20 };

const TYPE_LABEL: Record<string, string> = {
  delivery: 'Yetkazib berish',
  pickup: 'Olib ketish',
  dine_in: 'Kafeda',
};
const METHOD_LABEL: Record<string, string> = {
  cash: 'Naqd',
  card_on_delivery: 'Karta (joyida)',
  payme: 'Payme',
  click: 'Click',
};
const PAYMENT_LABEL: Record<string, string> = {
  unpaid: "To'lanmagan",
  paid: "To'langan",
  refund_required: 'Qaytarish kerak',
  refunded: 'Qaytarilgan',
};

interface Period {
  from: Date;
  to: Date;
  type: string | null;
}

export interface Summary {
  orders_total: number;
  delivered_count: number;
  cancelled_count: number;
  items_revenue: number;
  average_check: number;
}

/** Excel "=", "+", "-", "@" bilan boshlangan matnni formula deb bajaradi — oldiga ' qo'yiladi. */
function csvCell(value: string | number | null): string {
  if (typeof value === 'number') return String(value);
  let v = value ?? '';
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[";\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Hisobot (faqat o'qiydi): kunlik tushum, top taomlar, tezlik va Excel uchun fayl. */
@Injectable()
export class OrdersAnalyticsService {
  constructor(private readonly sequelize: Sequelize) {}

  private select<T extends object>(sql: string, p: Period) {
    return this.sequelize.query<T>(sql, {
      type: QueryTypes.SELECT,
      replacements: { ...p, online: ONLINE_METHODS },
    });
  }

  /** Sanalar `stats` dagi kabi: Toshkent kuni, ikkalasi ham kiradi; berilmasa — oxirgi 30 kun. */
  private period(fromRaw?: string, toRaw?: string, type?: string): Period {
    const to = toRaw ? parseFilterDate(toRaw, true) : new Date();
    const from = fromRaw
      ? parseFilterDate(fromRaw)
      : to && new Date(to.getTime() - 30 * DAY_MS);
    if (!from || !to || from >= to) {
      throw new BadRequestException(["Sana noto'g'ri"]);
    }
    if (to.getTime() - from.getTime() > MAX_DAYS * DAY_MS) {
      throw new BadRequestException(['Davr 1 yildan oshmasin']);
    }
    if (type && !(ORDER_TYPES as string[]).includes(type)) {
      throw new BadRequestException(["Buyurtma turi noto'g'ri"]);
    }
    return { from, to, type: type || null };
  }

  private readonly inPeriod = `o."createdAt" >= :from AND o."createdAt" < :to
    AND (CAST(:type AS TEXT) IS NULL OR o."type" = :type)`;

  private async summary(p: Period): Promise<Summary> {
    const [r] = await this.select<Record<string, string>>(
      `SELECT COUNT(*) AS "all",
              COUNT(*) FILTER (WHERE o."status" = 'delivered') AS "done",
              COUNT(*) FILTER (WHERE o."status" = 'cancelled') AS "cancelled",
              COALESCE(SUM(o."items_total") FILTER (WHERE o."status" = 'delivered'), 0) AS "items"
         FROM "orders" o WHERE ${this.inPeriod}`,
      p,
    );
    const done = Number(r.done);
    const items = Number(r.items);
    return {
      orders_total: Number(r.all),
      delivered_count: done,
      cancelled_count: Number(r.cancelled),
      items_revenue: items,
      average_check: done ? Math.round(items / done) : 0,
    };
  }

  /** Har kun uchun bitta qator, buyurtmasiz kunlar ham (nol bilan). */
  private async daily(p: Period) {
    const rows = await this.select<Record<string, string>>(
      `WITH "days" AS (
         SELECT generate_series(
           (CAST(:from AS TIMESTAMPTZ) AT TIME ZONE 'Asia/Tashkent')::date,
           ((CAST(:to AS TIMESTAMPTZ) - INTERVAL '1 millisecond') AT TIME ZONE 'Asia/Tashkent')::date,
           INTERVAL '1 day')::date AS "day"),
       "found" AS (
         SELECT (o."createdAt" AT TIME ZONE 'Asia/Tashkent')::date AS "day",
                o."status", o."items_total"
           FROM "orders" o WHERE ${this.inPeriod})
       SELECT to_char(d."day", 'YYYY-MM-DD') AS "date",
              COUNT(f."day") AS "orders",
              COUNT(*) FILTER (WHERE f."status" = 'delivered') AS "delivered",
              COUNT(*) FILTER (WHERE f."status" = 'cancelled') AS "cancelled",
              COALESCE(SUM(f."items_total") FILTER (WHERE f."status" = 'delivered'), 0) AS "items"
         FROM "days" d LEFT JOIN "found" f ON f."day" = d."day"
        GROUP BY d."day" ORDER BY d."day"`,
      p,
    );
    return rows.map((r) => ({
      date: r.date,
      orders: Number(r.orders),
      delivered: Number(r.delivered),
      cancelled: Number(r.cancelled),
      items_revenue: Number(r.items),
    }));
  }

  /** Buyurtma qaysi soat va hafta kunida ko'p tushadi (barcha holatlar). */
  private async activity(p: Period) {
    const rows = await this.select<{ h: number; d: number; n: string }>(
      `SELECT EXTRACT(HOUR FROM o."createdAt" AT TIME ZONE 'Asia/Tashkent')::int AS "h",
              EXTRACT(ISODOW FROM o."createdAt" AT TIME ZONE 'Asia/Tashkent')::int AS "d",
              COUNT(*) AS "n"
         FROM "orders" o WHERE ${this.inPeriod} GROUP BY 1, 2`,
      p,
    );
    const total = (list: typeof rows) =>
      list.reduce((s, r) => s + Number(r.n), 0);
    return {
      hours: Array.from({ length: 24 }, (_, hour) => ({
        hour,
        orders: total(rows.filter((r) => r.h === hour)),
      })),
      weekdays: Array.from({ length: 7 }, (_, i) => ({
        weekday: i + 1,
        orders: total(rows.filter((r) => r.d === i + 1)),
      })),
    };
  }

  /** Yetkazilgan buyurtmalardagi taomlar. Menyudan o'chirilgan taom nomi bo'yicha guruhlanadi. */
  private async dishes(p: Period, limit: number | null) {
    const rows = await this.select<Record<string, string | null>>(
      `SELECT MAX(i."menu_id") AS "menu_id",
              (ARRAY_AGG(i."name" ORDER BY i."id" DESC))[1] AS "name",
              SUM(i."quantity") AS "quantity",
              COUNT(DISTINCT i."order_id") AS "orders",
              SUM(CAST(i."price" AS BIGINT) * i."quantity") AS "revenue"
         FROM "order_items" i JOIN "orders" o ON o."id" = i."order_id"
        WHERE o."status" = 'delivered' AND ${this.inPeriod}
        GROUP BY COALESCE(i."menu_id"::text, 'n:' || i."name")
        ORDER BY SUM(i."quantity") DESC, 5 DESC, 2
        ${limit ? `LIMIT ${limit}` : ''}`,
      p,
    );
    return rows.map((r) => ({
      menu_id: r.menu_id === null ? null : Number(r.menu_id),
      name: r.name ?? '',
      quantity: Number(r.quantity),
      orders: Number(r.orders),
      revenue: Number(r.revenue),
    }));
  }

  /**
   * Bosqichlar davomiyligi, daqiqada. Oldindan belgilangan vaqtga berilgan buyurtmalar kirmaydi:
   * ular ataylab kutadi. Onlayn to'lovda qabul qilish vaqti to'langan paytdan boshlanadi.
   */
  private async speed(p: Period) {
    const rows = await this.select<Record<string, string | null>>(
      `WITH "t" AS (
         SELECT o."type", o."createdAt" AS "created",
                CASE WHEN o."payment_method" IN (:online)
                     THEN COALESCE(o."paid_at", o."createdAt") ELSE o."createdAt" END AS "start",
                MIN(l."createdAt") FILTER (WHERE l."status" = 'preparing') AS "preparing",
                MIN(l."createdAt") FILTER (WHERE l."status" = 'ready') AS "ready",
                MIN(l."createdAt") FILTER (WHERE l."status" = 'on_the_way') AS "sent",
                MIN(l."createdAt") FILTER (WHERE l."status" = 'delivered') AS "done"
           FROM "orders" o JOIN "order_status_logs" l ON l."order_id" = o."id"
          WHERE o."scheduled_at" IS NULL AND ${this.inPeriod}
          GROUP BY o."id"),
       "s" AS (
         SELECT v."stage", EXTRACT(EPOCH FROM v."len") / 60 AS "min"
           FROM "t" CROSS JOIN LATERAL (VALUES
             ('accept', "preparing" - "start"),
             ('prepare', "ready" - "preparing"),
             ('courier_wait', CASE WHEN "type" = 'delivery' THEN "sent" - "ready" END),
             ('delivery', CASE WHEN "type" = 'delivery' THEN "done" - "sent" END),
             ('pickup_wait', CASE WHEN "type" <> 'delivery' THEN "done" - "ready" END),
             ('full', "done" - "created")
           ) AS v("stage", "len")
          WHERE v."len" >= INTERVAL '0')
       SELECT "stage", COUNT(*) AS "count", AVG("min") AS "avg",
              PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY "min") AS "median",
              COUNT(*) FILTER (WHERE "min" > CASE "stage"
                WHEN 'accept' THEN ${NORM_MIN.accept}
                WHEN 'prepare' THEN ${NORM_MIN.prepare} END) AS "late"
         FROM "s" GROUP BY "stage"`,
      p,
    );
    const round = (v: string | null) => Math.round(Number(v) * 10) / 10;
    return [
      'accept',
      'prepare',
      'courier_wait',
      'delivery',
      'pickup_wait',
      'full',
    ].map((stage) => {
      const r = rows.find((x) => x.stage === stage);
      const norm = NORM_MIN[stage] ?? null;
      return {
        stage,
        count: Number(r?.count ?? 0),
        median_min: r ? round(r.median) : null,
        avg_min: r ? round(r.avg) : null,
        norm_min: norm,
        late_count: norm === null ? null : Number(r?.late ?? 0),
      };
    });
  }

  /** Buyurtmasi yetkazilgan mijozlar; `returning` — oldin ham olgan yoki shu davrda 2+ marta olgan. */
  private async customers(p: Period) {
    const [r] = await this.select<Record<string, string>>(
      `SELECT COUNT(*) AS "total", COUNT(*) FILTER (WHERE "n" > 1 OR "before") AS "returning"
         FROM (SELECT COUNT(*) AS "n",
                      EXISTS (SELECT 1 FROM "orders" b
                               WHERE b."customer_id" = o."customer_id"
                                 AND b."status" = 'delivered' AND b."createdAt" < :from) AS "before"
                 FROM "orders" o
                WHERE o."status" = 'delivered' AND o."customer_id" IS NOT NULL AND ${this.inPeriod}
                GROUP BY o."customer_id") c`,
      p,
    );
    const total = Number(r.total);
    const returning = Number(r.returning);
    return { total, new: total - returning, returning };
  }

  async analytics(fromRaw?: string, toRaw?: string, type?: string) {
    const p = this.period(fromRaw, toRaw, type);
    const before: Period = {
      ...p,
      from: new Date(2 * p.from.getTime() - p.to.getTime()),
      to: p.from,
    };
    const [summary, previous, daily, activity, top_dishes, speed, customers] =
      await Promise.all([
        this.summary(p),
        this.summary(before),
        this.daily(p),
        this.activity(p),
        this.dishes(p, TOP_LIMIT),
        this.speed(p),
        this.customers(p),
      ]);
    return {
      ...p,
      summary,
      previous,
      daily,
      ...activity,
      top_dishes,
      speed,
      customers,
    };
  }

  /**
   * Excel uchun CSV: `;` bilan ajratilgan, BOM bilan (aks holda Excel kirillchani buzadi).
   * Mijoz ismi, telefoni va manzili ataylab yo'q: fayl qo'ldan qo'lga o'tadi.
   */
  async csv(
    kind: string | undefined,
    fromRaw?: string,
    toRaw?: string,
    type?: string,
  ): Promise<Buffer> {
    const p = this.period(fromRaw, toRaw, type);
    let table: (string | number | null)[][];
    if (kind === 'dishes') {
      table = [
        ['Taom', 'Soni', 'Buyurtmalar', "Tushum, so'm"],
        ...(await this.dishes(p, null)).map((d) => [
          d.name,
          d.quantity,
          d.orders,
          d.revenue,
        ]),
      ];
    } else if (!kind || kind === 'orders') {
      const rows = await this.select<{
        id: number;
        createdAt: Date;
        type: string;
        status: string;
        payment_method: string;
        payment_status: string;
        items: string | null;
        items_total: number;
        delivery_fee: number;
        total: number;
        cancel_reason: string | null;
      }>(
        `SELECT o."id", o."createdAt", o."type", o."status", o."payment_method",
                o."payment_status", o."items_total", o."delivery_fee", o."total", o."cancel_reason",
                (SELECT STRING_AGG(i."name" || ' x' || i."quantity", ', ' ORDER BY i."id")
                   FROM "order_items" i WHERE i."order_id" = o."id") AS "items"
           FROM "orders" o WHERE ${this.inPeriod} ORDER BY o."id"`,
        p,
      );
      table = [
        [
          'Raqam',
          'Sana',
          'Vaqt',
          'Turi',
          'Holati',
          "To'lov usuli",
          "To'lov holati",
          'Taomlar',
          "Taomlar, so'm",
          "Yetkazish, so'm",
          "Jami, so'm",
          'Bekor qilish sababi',
        ],
        ...rows.map((o) => {
          const [day, time] = formatTashkent(o.createdAt).split(' ');
          const year = new Date(
            o.createdAt.getTime() + 5 * 60 * 60_000,
          ).getUTCFullYear();
          return [
            o.id,
            `${day}.${year}`,
            time,
            TYPE_LABEL[o.type] ?? o.type,
            STATUS_LABEL_UZ[o.status] ?? o.status,
            METHOD_LABEL[o.payment_method] ?? o.payment_method,
            PAYMENT_LABEL[o.payment_status] ?? o.payment_status,
            o.items,
            o.items_total,
            o.delivery_fee,
            o.total,
            o.cancel_reason,
          ];
        }),
      ];
    } else {
      throw new BadRequestException(['kind: orders yoki dishes']);
    }
    return Buffer.from(
      '\uFEFF' + table.map((r) => r.map(csvCell).join(';')).join('\r\n'),
      'utf8',
    );
  }
}
