import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';

/**
 * `synchronize` faqat yo'q jadvallarni yaratadi, mavjud jadvalga ustun qo'shmaydi.
 * Shu sababli yangi ustun va indekslar shu yerda, takror ishga tushsa ham
 * zarar qilmaydigan (IF NOT EXISTS) buyruqlar bilan qo'shiladi.
 * Buyruqlar o'zgarmas matn — foydalanuvchi kiritgan qiymat qo'shilmaydi.
 */
const STATEMENTS = [
  `ALTER TABLE "admin" ADD COLUMN IF NOT EXISTS "token_version" INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE "admin" ADD COLUMN IF NOT EXISTS "failed_attempts" INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE "admin" ADD COLUMN IF NOT EXISTS "locked_until" TIMESTAMP WITH TIME ZONE`,
  `ALTER TABLE "admin" ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "admin_phone_uidx" ON "admin" ("phone")`,
  // Stop-list: vaqtincha tugagan taomni menyudan o'chirmasdan buyurtmaga yopish
  `ALTER TABLE "menu" ADD COLUMN IF NOT EXISTS "is_available" BOOLEAN NOT NULL DEFAULT true`,
  // Arxiv: sayt, ilova va buyurtmada ko'rinmaydi, lekin o'chmaydi
  `ALTER TABLE "menu" ADD COLUMN IF NOT EXISTS "is_archived" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "category" ADD COLUMN IF NOT EXISTS "is_archived" BOOLEAN NOT NULL DEFAULT false`,
  // Sayt bezagi: o'z foni va o'yinchoqlar
  `ALTER TABLE "site_theme" ADD COLUMN IF NOT EXISTS "background" JSONB`,
  `ALTER TABLE "site_theme" ADD COLUMN IF NOT EXISTS "toys" JSONB NOT NULL DEFAULT '[]'::jsonb`,
  // Bron — zal rejasidagi stol (hall_items jadvalini synchronize oldinroq yaratadi)
  `ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "table_id" INTEGER REFERENCES "hall_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE`,
  `CREATE INDEX IF NOT EXISTS "reservations_table_id_reserved_at" ON "reservations" ("table_id", "reserved_at")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "halls_name_lower_uidx" ON "halls" (lower("name"))`,
  // Bronni qaysi xodim qo'shgani va mehmonni kim o'tqazgani
  `ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "created_by" JSONB`,
  `ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "seated_by" JSONB`,
  // Haqiqatda necha kishi kelgani (bronda yozilgan songa tegilmaydi)
  `ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "guests_came" INTEGER`,
  // Stolda qancha o'tirgani: eski yozuvlarda null (aniq emas) bo'lib qoladi
  `ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "seated_at" TIMESTAMP WITH TIME ZONE`,
  `ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "left_at" TIMESTAMP WITH TIME ZONE`,
  // Tez Yetkaz holati (webhook va GET /orders/{external_id})
  `ALTER TABLE "order_dispatches" ADD COLUMN IF NOT EXISTS "partner_status" VARCHAR(20)`,
  `ALTER TABLE "order_dispatches" ADD COLUMN IF NOT EXISTS "partner_event_at" TIMESTAMP WITH TIME ZONE`,
  `ALTER TABLE "order_dispatches" ADD COLUMN IF NOT EXISTS "eta_min" INTEGER`,
  `ALTER TABLE "order_dispatches" ADD COLUMN IF NOT EXISTS "last_checked_at" TIMESTAMP WITH TIME ZONE`,
  // Tashrif qayerdan kelgani
  `ALTER TABLE "site_events" ADD COLUMN IF NOT EXISTS "source" VARCHAR(40)`,
  `ALTER TABLE "site_events" ADD COLUMN IF NOT EXISTS "campaign" VARCHAR(60)`,
  // Kuryer roli bekor qilingan (yetkazish Tez Yetkazda): eski akkauntlar o'chirilmaydi, faqat yopiladi
  `UPDATE "admin" SET "is_active" = false, "token_version" = "token_version" + 1 WHERE "role" = 'COURIER' AND "is_active"`,
  `CREATE INDEX IF NOT EXISTS "menu_category_id_idx" ON "menu" ("category_id")`,
  `CREATE INDEX IF NOT EXISTS "comments_target_idx" ON "comments" ("target_type", "target_id")`,
  `CREATE INDEX IF NOT EXISTS "comments_created_at_idx" ON "comments" ("createdAt")`,
];

@Injectable()
export class DbMigrationsService implements OnModuleInit {
  private readonly logger = new Logger(DbMigrationsService.name);

  constructor(private readonly sequelize: Sequelize) {}

  async onModuleInit() {
    for (const sql of STATEMENTS) {
      await this.sequelize.query(sql);
    }
    this.logger.log('Baza sxemasi tekshirildi');
  }
}
