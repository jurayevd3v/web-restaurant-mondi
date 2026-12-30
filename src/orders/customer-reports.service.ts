import { BadRequestException, Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { PAGE_SIZE, paginated, toPage } from '../common/pagination';
import { OrdersAnalyticsService, Period } from './orders-analytics.service';

const TOP_DISHES = 5;
const PLACES_LIMIT = 20;
/** Yaqin manzillar bitta joy hisoblanadi: ~500 metrlik katak. */
const PLACE_STEP = 0.005;

const SORTS: Record<string, string> = {
  spent: '"spent" DESC, "orders" DESC',
  orders: '"orders" DESC, "spent" DESC',
  last: '"last_order_at" DESC',
};

/** Akkauntsiz buyurtmada mijoz telefoni bo'yicha taniladi. */
const WHO = `COALESCE(o."customer_id"::text, o."customer_phone")`;
const IN_PERIOD = `o."createdAt" >= :from AND o."createdAt" < :to
  AND (CAST(:type AS TEXT) IS NULL OR o."type" = :type)`;

type CountRow = { key: string; orders: string; revenue: string };

type CustomerRow = {
  who: string;
  customer_id: number | null;
  full_name: string;
  phone: string;
  orders: string;
  delivered: string;
  cancelled: string;
  spent: string;
  delivery: string;
  pickup: string;
  dine_in: string;
  first_order_at: Date;
  last_order_at: Date;
  last_address: string | null;
  payment_method: string;
};

type GuestTotals = {
  parties: string;
  guests: string;
  booking: string;
  booking_guests: string;
  walk_in: string;
  walk_in_guests: string;
  no_show: string;
  estimated: string;
};

/** Mehmon keldi: stolga o'tirgan yoki o'tirib ketgan. */
const CAME = `r."status" IN ('seated', 'completed')`;
/** Bronsiz kelgan: xodim yozuvni mehmon o'tirgan paytning o'zida ochgan. */
const WALK_IN = `(r."created_by" IS NOT NULL
  AND ABS(EXTRACT(EPOCH FROM r."reserved_at" - r."createdAt")) < 120)`;
/** Kelgan odam soni; sanalmagan bo'lsa bron yoki stoldagi son (taxminiy). */
const PEOPLE = `COALESCE(r."guests_came", r."guests")`;
const GUEST_COLUMNS = `
  COUNT(*) FILTER (WHERE ${CAME}) AS "parties",
  COALESCE(SUM(${PEOPLE}) FILTER (WHERE ${CAME}), 0) AS "guests",
  COUNT(*) FILTER (WHERE ${CAME} AND NOT ${WALK_IN}) AS "booking",
  COALESCE(SUM(${PEOPLE}) FILTER (WHERE ${CAME} AND NOT ${WALK_IN}), 0) AS "booking_guests",
  COUNT(*) FILTER (WHERE ${CAME} AND ${WALK_IN}) AS "walk_in",
  COALESCE(SUM(${PEOPLE}) FILTER (WHERE ${CAME} AND ${WALK_IN}), 0) AS "walk_in_guests",
  COUNT(*) FILTER (WHERE r."status" = 'no_show') AS "no_show",
  COUNT(*) FILTER (WHERE ${CAME} AND r."guests_came" IS NULL) AS "estimated"`;

/** O'tirish vaqti (daqiqa). Undan qisqasi — xato bosilgan, uzuni — bo'shatish unutilgan: o'rtachaga kirmaydi. */
const STAY_MIN = 5;
const STAY_MAX = 6 * 60;
const STAY = `(EXTRACT(EPOCH FROM r."left_at" - r."seated_at") / 60)`;
const STAY_OK = `(r."status" = 'completed' AND ${STAY} BETWEEN ${STAY_MIN} AND ${STAY_MAX})`;

const numbers = <T extends object>(row: T) =>
  Object.fromEntries(
    Object.entries(row).map(([k, v]) => [k, Number(v)]),
  ) as Record<keyof T, number>;

/** Hisobot (faqat o'qiydi): kim, nima, qanday va qayerdan buyurtma qilgani, kafega necha kishi kelgani. */
@Injectable()
export class CustomerReportsService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly analytics: OrdersAnalyticsService,
  ) {}

  private select<T extends object>(
    sql: string,
    replacements: Record<string, unknown>,
  ) {
    return this.sequelize.query<T>(sql, {
      type: QueryTypes.SELECT,
      replacements,
    });
  }

  async customers(query: {
    from?: string;
    to?: string;
    type?: string;
    q?: string;
    sort?: string;
    page?: string;
  }) {
    const p = this.analytics.period(query.from, query.to, query.type);
    const sort = SORTS[query.sort || 'spent'];
    if (!sort) {
      throw new BadRequestException([
        `sort: ${Object.keys(SORTS).join(', ')} dan biri`,
      ]);
    }
    const page = toPage(query.page);
    const q = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
    const digits = /^[\d\s()+-]+$/.test(q) ? q.replace(/\D/g, '') : '';
    const like = (v: string) => `%${v.replace(/[\\%_]/g, '\\$&')}%`;
    const params = {
      ...p,
      name: q ? like(q) : null,
      digits: digits.length >= 3 ? like(digits) : null,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    };
    const grouped = `
      SELECT ${WHO} AS "who", MAX(o."customer_id") AS "customer_id",
             (ARRAY_AGG(o."customer_name" ORDER BY o."id" DESC))[1] AS "full_name",
             (ARRAY_AGG(o."customer_phone" ORDER BY o."id" DESC))[1] AS "phone",
             COUNT(*) AS "orders",
             COUNT(*) FILTER (WHERE o."status" = 'delivered') AS "delivered",
             COUNT(*) FILTER (WHERE o."status" = 'cancelled') AS "cancelled",
             COALESCE(SUM(o."items_total") FILTER (WHERE o."status" = 'delivered'), 0) AS "spent",
             COUNT(*) FILTER (WHERE o."type" = 'delivery') AS "delivery",
             COUNT(*) FILTER (WHERE o."type" = 'pickup') AS "pickup",
             COUNT(*) FILTER (WHERE o."type" = 'dine_in') AS "dine_in",
             MIN(o."createdAt") AS "first_order_at", MAX(o."createdAt") AS "last_order_at",
             (ARRAY_AGG(o."address" ORDER BY o."id" DESC) FILTER (WHERE o."address" IS NOT NULL))[1] AS "last_address",
             MODE() WITHIN GROUP (ORDER BY o."payment_method") AS "payment_method"
        FROM "orders" o WHERE ${IN_PERIOD}
       GROUP BY 1`;
    const found = `(CAST(:name AS TEXT) IS NULL OR "full_name" ILIKE :name
      OR (CAST(:digits AS TEXT) IS NOT NULL AND "phone" LIKE :digits))`;

    const [[{ count }], rows, types, payments, places] = await Promise.all([
      this.select<{ count: string }>(
        `SELECT COUNT(*) AS "count" FROM (${grouped}) g WHERE ${found}`,
        params,
      ),
      this.select<CustomerRow>(
        `SELECT * FROM (${grouped}) g WHERE ${found}
          ORDER BY ${sort}, "who" LIMIT :limit OFFSET :offset`,
        params,
      ),
      this.share('type', p),
      this.share('payment_method', p),
      this.places(p),
    ]);
    const dishes = await this.dishesOf(
      rows.map((r) => r.who),
      p,
    );

    return paginated(
      'Customer report retrieved successfully',
      rows.map((r) => {
        const delivered = Number(r.delivered);
        const spent = Number(r.spent);
        return {
          customer_id: r.customer_id,
          full_name: r.full_name,
          phone: r.phone,
          orders: Number(r.orders),
          delivered,
          cancelled: Number(r.cancelled),
          spent,
          average_check: delivered ? Math.round(spent / delivered) : 0,
          types: {
            delivery: Number(r.delivery),
            pickup: Number(r.pickup),
            dine_in: Number(r.dine_in),
          },
          payment_method: r.payment_method,
          last_address: r.last_address,
          first_order_at: r.first_order_at,
          last_order_at: r.last_order_at,
          top_dishes: dishes
            .filter((d) => d.who === r.who)
            .map((d) => ({ name: d.name, quantity: Number(d.quantity) })),
        };
      }),
      page,
      Number(count),
      { from: p.from, to: p.to, type: p.type, types, payments, places },
    );
  }

  /** Buyurtmalar qanday berilgani: turi yoki to'lov usuli bo'yicha. */
  private async share(column: 'type' | 'payment_method', p: Period) {
    const rows = await this.select<CountRow>(
      `SELECT o."${column}" AS "key", COUNT(*) AS "orders",
              COALESCE(SUM(o."items_total") FILTER (WHERE o."status" = 'delivered'), 0) AS "revenue"
         FROM "orders" o WHERE ${IN_PERIOD} GROUP BY 1 ORDER BY 2 DESC, 1`,
      { ...p },
    );
    return rows.map((r) => ({
      key: r.key,
      orders: Number(r.orders),
      revenue: Number(r.revenue),
    }));
  }

  /** Yetkazish qayerlarga so'ralgani (bekor qilinganlarsiz). */
  private async places(p: Period) {
    const rows = await this.select<Record<string, string>>(
      `SELECT AVG(o."lat") AS "lat", AVG(o."lng") AS "lng",
              (ARRAY_AGG(o."address" ORDER BY o."id" DESC))[1] AS "address",
              COUNT(*) AS "orders", COUNT(DISTINCT ${WHO}) AS "customers",
              COALESCE(SUM(o."items_total") FILTER (WHERE o."status" = 'delivered'), 0) AS "revenue"
         FROM "orders" o
        WHERE o."type" = 'delivery' AND o."status" <> 'cancelled'
          AND o."lat" IS NOT NULL AND o."lng" IS NOT NULL AND ${IN_PERIOD}
        GROUP BY ROUND(o."lat" / ${PLACE_STEP}), ROUND(o."lng" / ${PLACE_STEP})
        ORDER BY 4 DESC, 6 DESC LIMIT ${PLACES_LIMIT}`,
      { ...p },
    );
    return rows.map(({ address, ...r }) => ({ address, ...numbers(r) }));
  }

  /** Har mijozning eng ko'p olgan taomlari (bekor qilingan buyurtmalarsiz). */
  private async dishesOf(who: string[], p: Period) {
    if (!who.length) return [];
    return this.select<{ who: string; name: string; quantity: string }>(
      `SELECT * FROM (
         SELECT ${WHO} AS "who", i."name", SUM(i."quantity") AS "quantity",
                ROW_NUMBER() OVER (PARTITION BY ${WHO}
                  ORDER BY SUM(i."quantity") DESC, i."name") AS "place"
           FROM "orders" o JOIN "order_items" i ON i."order_id" = o."id"
          WHERE o."status" <> 'cancelled' AND ${WHO} IN (:who) AND ${IN_PERIOD}
          GROUP BY 1, i."name") d
        WHERE "place" <= ${TOP_DISHES} ORDER BY "who", "place"`,
      { ...p, who },
    );
  }

  /** Kafega kelgan mehmonlar: stol yozuvlari bo'yicha, kun Toshkent vaqtida. */
  async guests(from?: string, to?: string) {
    const p = this.analytics.period(from, to);
    const before = {
      ...p,
      from: new Date(2 * p.from.getTime() - p.to.getTime()),
      to: p.from,
    };
    const [totals, previous, daily, hours, stay] = await Promise.all([
      this.guestTotals(p),
      this.guestTotals(before),
      this.select<GuestTotals & Record<string, string>>(
        `WITH "days" AS (
           SELECT generate_series(
             (CAST(:from AS TIMESTAMPTZ) AT TIME ZONE 'Asia/Tashkent')::date,
             ((CAST(:to AS TIMESTAMPTZ) - INTERVAL '1 millisecond') AT TIME ZONE 'Asia/Tashkent')::date,
             INTERVAL '1 day')::date AS "day"),
         "seen" AS (
           SELECT (r."reserved_at" AT TIME ZONE 'Asia/Tashkent')::date AS "day", ${GUEST_COLUMNS}
             FROM "reservations" r
            WHERE r."reserved_at" >= :from AND r."reserved_at" < :to GROUP BY 1),
         "sold" AS (
           SELECT (o."createdAt" AT TIME ZONE 'Asia/Tashkent')::date AS "day",
                  COUNT(*) FILTER (WHERE o."type" = 'pickup') AS "pickup",
                  COUNT(*) FILTER (WHERE o."type" = 'dine_in') AS "dine_in"
             FROM "orders" o
            WHERE o."status" = 'delivered' AND ${IN_PERIOD} GROUP BY 1)
         SELECT to_char(d."day", 'YYYY-MM-DD') AS "date", s."parties", s."guests",
                s."booking", s."booking_guests", s."walk_in", s."walk_in_guests", s."no_show", s."estimated",
                o."pickup" AS "pickup_orders", o."dine_in" AS "dine_in_orders"
           FROM "days" d LEFT JOIN "seen" s ON s."day" = d."day"
           LEFT JOIN "sold" o ON o."day" = d."day" ORDER BY 1`,
        { ...p },
      ),
      this.select<{ h: number; parties: string; guests: string }>(
        `SELECT EXTRACT(HOUR FROM r."reserved_at" AT TIME ZONE 'Asia/Tashkent')::int AS "h",
                COUNT(*) AS "parties", SUM(${PEOPLE}) AS "guests"
           FROM "reservations" r
          WHERE ${CAME} AND r."reserved_at" >= :from AND r."reserved_at" < :to GROUP BY 1`,
        { ...p },
      ),
      this.stay(p),
    ]);
    const days = daily.map(({ date, ...r }) => ({
      date,
      ...numbers(
        r as GuestTotals & Record<'pickup_orders' | 'dine_in_orders', string>,
      ),
    }));
    const best = days.reduce<(typeof days)[number] | null>(
      (top, d) => (d.guests > (top?.guests ?? 0) ? d : top),
      null,
    );
    return {
      from: p.from,
      to: p.to,
      summary: {
        ...totals,
        average_guests_per_day:
          Math.round((totals.guests / days.length) * 10) / 10,
        best_day: best && { date: best.date, guests: best.guests },
      },
      previous,
      daily: days,
      hours: Array.from({ length: 24 }, (_, hour) => {
        const r = hours.find((x) => x.h === hour);
        return {
          hour,
          parties: Number(r?.parties ?? 0),
          guests: Number(r?.guests ?? 0),
        };
      }),
      stay,
    };
  }

  /** Mehmonlar stolda o'rtacha qancha o'tirgani: umumiy va har bir stol bo'yicha. */
  private async stay(p: Period) {
    const range = `r."reserved_at" >= :from AND r."reserved_at" < :to`;
    const [[total], tables] = await Promise.all([
      this.select<
        Record<'average' | 'counted' | 'skipped' | 'unknown', string>
      >(
        `SELECT ROUND(AVG(${STAY}) FILTER (WHERE ${STAY_OK})) AS "average",
                COUNT(*) FILTER (WHERE ${STAY_OK}) AS "counted",
                COUNT(*) FILTER (WHERE NOT ${STAY_OK}) AS "skipped",
                COUNT(*) FILTER (WHERE ${STAY} IS NULL) AS "unknown"
           FROM "reservations" r WHERE r."status" = 'completed' AND ${range}`,
        { ...p },
      ),
      this.select<Record<string, string>>(
        `SELECT i."id" AS "table_id", i."label", h."name" AS "hall_name",
                COUNT(*) AS "parties", ROUND(AVG(${STAY})) AS "average"
           FROM "reservations" r
           JOIN "hall_items" i ON i."id" = r."table_id"
           JOIN "halls" h ON h."id" = i."hall_id"
          WHERE ${STAY_OK} AND ${range}
          GROUP BY i."id", i."label", h."name"
          ORDER BY AVG(${STAY}) DESC, i."id"`,
        { ...p },
      ),
    ]);
    return {
      average_minutes: total.average === null ? null : Number(total.average),
      counted: Number(total.counted),
      skipped: Number(total.skipped),
      unknown: Number(total.unknown),
      tables: tables.map((r) => ({
        table_id: Number(r.table_id),
        label: r.label,
        hall_name: r.hall_name,
        parties: Number(r.parties),
        average_minutes: Number(r.average),
      })),
    };
  }

  private async guestTotals(p: Period) {
    const [row] = await this.select<GuestTotals>(
      `SELECT ${GUEST_COLUMNS} FROM "reservations" r
        WHERE r."reserved_at" >= :from AND r."reserved_at" < :to`,
      { ...p },
    );
    return numbers(row);
  }
}
