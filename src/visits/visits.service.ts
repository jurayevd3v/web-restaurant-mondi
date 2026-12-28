import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { parseFilterDate } from '../common/work-hours';
import { DEVICES, LANGS, SiteEvent } from './site-event.model';
import { cleanTag, visitSource } from './visit-source';
import { TrackDto } from './visits.dto';

const DAY_MS = 24 * 60 * 60_000;
const MAX_DAYS = 366;
/** Shundan eski yozuvlar o'chiriladi (1 yillik hisobot va oldingi davr uchun yetarli). */
const KEEP_DAYS = 2 * MAX_DAYS;
const ONLINE_MS = 5 * 60_000;
const DISH_LIMIT = 30;
const SOURCE_LIMIT = 30;
/** Kamida shuncha marta ochilib, savatga shu foizdan kam tushgan taom e'tibor talab qiladi. */
const ATTENTION_VIEWS = 20;
const ATTENTION_PERCENT = 5;
const BOT =
  /bot|crawl|spider|slurp|preview|headless|lighthouse|curl|wget|python|monitor/i;

interface Period {
  from: Date;
  to: Date;
}

const percent = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 1000) / 10 : 0;

@Injectable()
export class VisitsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(VisitsService.name);
  private timer: NodeJS.Timeout;

  constructor(
    @InjectModel(SiteEvent) private readonly events: typeof SiteEvent,
    private readonly sequelize: Sequelize,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.cleanup(), DAY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async cleanup() {
    try {
      await this.events.destroy({
        where: {
          createdAt: { [Op.lt]: new Date(Date.now() - KEEP_DAYS * DAY_MS) },
        },
      });
    } catch (e) {
      this.logger.warn(`Eski tashriflar o'chirilmadi: ${(e as Error).message}`);
    }
  }

  async track(dto: TrackDto, userAgent?: string) {
    if (!userAgent || BOT.test(userAgent)) return;
    const source = visitSource(dto, userAgent);
    const campaign = cleanTag(dto.campaign, 60);
    await this.events.bulkCreate(
      dto.events.map((e) => ({
        visitor_id: dto.visitor_id,
        session_id: dto.session_id,
        device: dto.device,
        lang: dto.lang,
        type: e.type,
        menu_id: e.menu_id ?? null,
        source,
        campaign,
      })),
    );
  }

  private select<T extends object>(sql: string, p: Period) {
    return this.sequelize.query<T>(sql, {
      type: QueryTypes.SELECT,
      replacements: { ...p },
    });
  }

  /** Sanalar buyurtmalar hisobotidagi kabi: Toshkent kuni, ikkalasi ham kiradi. */
  private period(fromRaw?: string, toRaw?: string): Period {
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
    return { from, to };
  }

  private async totals(p: Period) {
    const [r] = await this.select<Record<string, string>>(
      `SELECT COUNT(DISTINCT "visitor_id") AS "visitors",
              COUNT(DISTINCT "session_id") AS "sessions",
              COUNT(*) FILTER (WHERE "type" = 'page') AS "pages",
              COUNT(DISTINCT "session_id") FILTER (WHERE "type" = 'dish') AS "dish",
              COUNT(DISTINCT "session_id") FILTER (WHERE "type" = 'cart') AS "cart",
              COUNT(DISTINCT "session_id") FILTER (WHERE "type" = 'checkout') AS "checkout",
              COUNT(DISTINCT "session_id") FILTER (WHERE "type" = 'order') AS "order"
         FROM "site_events" WHERE "createdAt" >= :from AND "createdAt" < :to`,
      p,
    );
    const n = (k: string) => Number(r[k]);
    return {
      summary: {
        visitors: n('visitors'),
        sessions: n('sessions'),
        page_views: n('pages'),
        order_sessions: n('order'),
        conversion_percent: percent(n('order'), n('sessions')),
      },
      funnel: [
        { step: 'visit', sessions: n('sessions') },
        ...['dish', 'cart', 'checkout', 'order'].map((step) => ({
          step,
          sessions: n(step),
        })),
      ].map((s) => ({ ...s, percent: percent(s.sessions, n('sessions')) })),
    };
  }

  private async returning(p: Period) {
    const [r] = await this.select<{ n: string }>(
      `SELECT COUNT(DISTINCT e."visitor_id") AS "n" FROM "site_events" e
        WHERE e."createdAt" >= :from AND e."createdAt" < :to
          AND EXISTS (SELECT 1 FROM "site_events" b
                       WHERE b."visitor_id" = e."visitor_id" AND b."createdAt" < :from)`,
      p,
    );
    return Number(r.n);
  }

  private async daily(p: Period) {
    const rows = await this.select<Record<string, string>>(
      `WITH "found" AS (
         SELECT ("createdAt" AT TIME ZONE 'Asia/Tashkent')::date AS "day", "visitor_id", "session_id", "type"
           FROM "site_events" WHERE "createdAt" >= :from AND "createdAt" < :to)
       SELECT to_char(d, 'YYYY-MM-DD') AS "date",
              COUNT(DISTINCT f."visitor_id") AS "visitors",
              COUNT(DISTINCT f."session_id") AS "sessions",
              COUNT(DISTINCT f."session_id") FILTER (WHERE f."type" = 'order') AS "orders"
         FROM generate_series(
                (CAST(:from AS TIMESTAMPTZ) AT TIME ZONE 'Asia/Tashkent')::date,
                ((CAST(:to AS TIMESTAMPTZ) - INTERVAL '1 millisecond') AT TIME ZONE 'Asia/Tashkent')::date,
                INTERVAL '1 day') d
         LEFT JOIN "found" f ON f."day" = d::date
        GROUP BY d ORDER BY d`,
      p,
    );
    return rows.map((r) => ({
      date: r.date,
      visitors: Number(r.visitors),
      sessions: Number(r.sessions),
      order_sessions: Number(r.orders),
    }));
  }

  /** Tashrif boshlangan soat bo'yicha. */
  private async hours(p: Period) {
    const rows = await this.select<{ h: number; n: string }>(
      `SELECT EXTRACT(HOUR FROM "start" AT TIME ZONE 'Asia/Tashkent')::int AS "h", COUNT(*) AS "n"
         FROM (SELECT MIN("createdAt") AS "start" FROM "site_events"
                WHERE "createdAt" >= :from AND "createdAt" < :to GROUP BY "session_id") s
        GROUP BY 1`,
      p,
    );
    return Array.from({ length: 24 }, (_, hour) => ({
      hour,
      sessions: Number(rows.find((r) => r.h === hour)?.n ?? 0),
    }));
  }

  /** Taom sahifasini ochganlar va ulardan nechtasi savatga qo'shgani. Menyuda yo'q taom chiqmaydi. */
  private async dishes(p: Period) {
    const rows = await this.select<{
      menu_id: number;
      name: string;
      is_archived: boolean;
      views: string;
      both: string;
      carts: string;
    }>(
      `WITH "s" AS (
         SELECT "menu_id", "session_id", BOOL_OR("type" = 'dish') AS "seen", BOOL_OR("type" = 'cart') AS "cart"
           FROM "site_events"
          WHERE "createdAt" >= :from AND "createdAt" < :to
            AND "type" IN ('dish', 'cart') AND "menu_id" IS NOT NULL
          GROUP BY 1, 2)
       SELECT m."id" AS "menu_id", m."name", COALESCE(m."is_archived", FALSE) AS "is_archived",
              COUNT(*) FILTER (WHERE "seen") AS "views",
              COUNT(*) FILTER (WHERE "seen" AND "cart") AS "both",
              COUNT(*) FILTER (WHERE "cart") AS "carts"
         FROM "s" JOIN "menu" m ON m."id" = "s"."menu_id"
        GROUP BY m."id" ORDER BY 4 DESC, 6 DESC, m."id"`,
      p,
    );
    const list = rows.map((r) => {
      const views = Number(r.views);
      const cart_percent = percent(Number(r.both), views);
      return {
        menu_id: r.menu_id,
        name: r.name,
        views,
        carts: Number(r.carts),
        cart_percent,
        attention:
          !r.is_archived &&
          views >= ATTENTION_VIEWS &&
          cart_percent < ATTENTION_PERCENT,
      };
    });
    // Ro'yxat qisqartirilsa ham e'tibor talab qiladigan taom tushib qolmasin
    return list.filter((d, i) => i < DISH_LIMIT || d.attention);
  }

  private async split(
    field: 'device' | 'lang',
    keys: readonly string[],
    p: Period,
  ) {
    const rows = await this.select<{ k: string; n: string }>(
      `SELECT "${field}" AS "k", COUNT(DISTINCT "session_id") AS "n" FROM "site_events"
        WHERE "createdAt" >= :from AND "createdAt" < :to GROUP BY 1`,
      p,
    );
    return keys.map((key) => ({
      [field]: key,
      sessions: Number(rows.find((r) => r.k === key)?.n ?? 0),
    }));
  }

  /** Tashriflar qayerdan kelgani; `campaign` bilan — belgili havolalar bo'yicha. */
  private async sources(p: Period, campaign = false) {
    const rows = await this.select<Record<string, string | null>>(
      `WITH "s" AS (
         SELECT "session_id", MIN("visitor_id"::text) AS "visitor",
                (ARRAY_AGG("source" ORDER BY "id") FILTER (WHERE "source" IS NOT NULL))[1] AS "source",
                (ARRAY_AGG("campaign" ORDER BY "id") FILTER (WHERE "campaign" IS NOT NULL))[1] AS "campaign",
                BOOL_OR("type" = 'cart') AS "cart", BOOL_OR("type" = 'order') AS "order"
           FROM "site_events" WHERE "createdAt" >= :from AND "createdAt" < :to
          GROUP BY "session_id")
       SELECT COALESCE("source", 'unknown') AS "source", ${campaign ? '"campaign",' : ''}
              COUNT(DISTINCT "visitor") AS "visitors", COUNT(*) AS "sessions",
              COUNT(*) FILTER (WHERE "cart") AS "carts",
              COUNT(*) FILTER (WHERE "order") AS "orders"
         FROM "s" ${campaign ? 'WHERE "campaign" IS NOT NULL' : ''}
        GROUP BY ${campaign ? '1, 2' : '1'}
        ORDER BY "sessions" DESC, 1 LIMIT ${SOURCE_LIMIT}`,
      p,
    );
    return rows.map((r) => ({
      source: r.source,
      ...(campaign && { campaign: r.campaign }),
      visitors: Number(r.visitors),
      sessions: Number(r.sessions),
      cart_sessions: Number(r.carts),
      order_sessions: Number(r.orders),
      conversion_percent: percent(Number(r.orders), Number(r.sessions)),
    }));
  }

  async stats(fromRaw?: string, toRaw?: string) {
    const p = this.period(fromRaw, toRaw);
    const before = {
      from: new Date(2 * p.from.getTime() - p.to.getTime()),
      to: p.from,
    };
    const [
      now,
      prev,
      returning,
      daily,
      hours,
      dishes,
      devices,
      langs,
      sources,
      campaigns,
      online,
    ] = await Promise.all([
      this.totals(p),
      this.totals(before),
      this.returning(p),
      this.daily(p),
      this.hours(p),
      this.dishes(p),
      this.split('device', DEVICES, p),
      this.split('lang', LANGS, p),
      this.sources(p),
      this.sources(p, true),
      this.events.count({
        distinct: true,
        col: 'visitor_id',
        where: {
          createdAt: { [Op.gte]: new Date(Date.now() - ONLINE_MS) },
        },
      }),
    ]);
    return {
      ...p,
      online_now: online,
      summary: { ...now.summary, returning_visitors: returning },
      previous: prev.summary,
      funnel: now.funnel,
      daily,
      hours,
      dishes,
      devices,
      langs,
      sources,
      campaigns,
    };
  }
}
