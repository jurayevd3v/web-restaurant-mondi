import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { PAGE_SIZE, paginated, toPage } from '../common/pagination';
import { Customer } from './models/customer.model';

/** Buyurtma turlari va bron: mijoz tarixidagi filtrlar. */
const HISTORY_KINDS = ['delivery', 'pickup', 'dine_in', 'booking'] as const;
type HistoryKind = (typeof HISTORY_KINDS)[number];

type HistoryRow = {
  kind: HistoryKind;
  id: number;
  status: string;
  created_at: Date;
  /** Bron vaqti yoki buyurtma belgilangan vaqti. */
  planned_at: Date | null;
  total: number | null;
  payment_status: string | null;
  cancel_reason: string | null;
  guests: number | null;
  table_label: string | null;
  /** Buyurtmada — bog'langan bron, bronda — oldindan berilgan buyurtma. */
  linked_id: number | null;
};

/** Xodim telefon orqali qo'shgan yozuvda akkaunt bo'lmaydi, shuning uchun raqam ham solishtiriladi. */
const OWNED = `("customer_id" = :id OR "customer_phone" = :phone)`;

const HISTORY = `
  SELECT "type"::text AS "kind", "id", "status"::text AS "status", "createdAt" AS "created_at",
         "scheduled_at" AS "planned_at", "total", "payment_status"::text AS "payment_status",
         "cancel_reason"::text AS "cancel_reason", NULL::int AS "guests",
         NULL::text AS "table_label", "reservation_id" AS "linked_id"
    FROM "orders" WHERE ${OWNED}
  UNION ALL
  SELECT 'booking', "id", "status"::text, "createdAt", "reserved_at", NULL, NULL, NULL,
         "guests", "table_label"::text, "order_id"
    FROM "reservations" WHERE ${OWNED}`;

@Injectable()
export class CustomerHistoryService {
  constructor(
    @InjectModel(Customer) private readonly customers: typeof Customer,
  ) {}

  async history(id: number, pageRaw?: string, kind?: string) {
    if (kind && !HISTORY_KINDS.includes(kind as HistoryKind)) {
      throw new BadRequestException(
        `kind: ${HISTORY_KINDS.join(', ')} dan biri bo'lishi kerak`,
      );
    }
    const customer = await this.customers.findByPk(id, {
      attributes: ['id', 'phone'],
    });
    if (!customer) throw new NotFoundException('Mijoz topilmadi');

    const page = toPage(pageRaw);
    const owner = { id: customer.id, phone: customer.phone };
    const [groups, records] = await Promise.all([
      this.select<{ kind: HistoryKind; count: string; spent: string | null }>(
        `SELECT "kind", COUNT(*) AS "count",
                SUM("total") FILTER (WHERE "status" = 'delivered') AS "spent"
           FROM (${HISTORY}) h GROUP BY "kind"`,
        owner,
      ),
      this.select<HistoryRow>(
        `SELECT * FROM (${HISTORY}) h
          ${kind ? 'WHERE "kind" = :kind' : ''}
          ORDER BY "created_at" DESC, "kind", "id" DESC
          LIMIT :limit OFFSET :offset`,
        {
          ...owner,
          kind: kind ?? null,
          limit: PAGE_SIZE,
          offset: (page - 1) * PAGE_SIZE,
        },
      ),
    ]);

    const counts = { delivery: 0, pickup: 0, dine_in: 0, booking: 0 };
    for (const g of groups) counts[g.kind] = Number(g.count);
    const all = Object.values(counts).reduce((s, n) => s + n, 0);
    return paginated(
      'Customer history retrieved successfully',
      records,
      page,
      kind ? counts[kind as HistoryKind] : all,
      {
        summary: {
          all,
          ...counts,
          spent: groups.reduce((s, g) => s + Number(g.spent ?? 0), 0),
        },
      },
    );
  }

  private select<T extends object>(
    sql: string,
    replacements: Record<string, unknown>,
  ) {
    return this.customers.sequelize!.query<T>(sql, {
      replacements,
      type: QueryTypes.SELECT,
    });
  }
}
