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
  // Bosh admin bo'lmasa, eng birinchi (eng eski) admin bosh admin bo'ladi
  `UPDATE "admin" SET "role" = 'SUPER_ADMIN'
     WHERE "id" = (SELECT min("id") FROM "admin")
       AND NOT EXISTS (SELECT 1 FROM "admin" WHERE "role" = 'SUPER_ADMIN')`,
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
