/**
 * Super admin akkaunt qo'shadi yoki mavjud super admin parolini yangilaydi.
 * Parol shu yerda tasodifiy yaratiladi va FAQAT bir marta ekranga chiqadi
 * (bazada bcrypt xeshi). Serverda, loyiha papkasida ishga tushiriladi:
 *
 *   node scripts/add-super-admin.js "Developer 1=901234567" "Developer 2=907654321"
 */
require('dotenv').config({ quiet: true });
const { randomInt } = require('crypto');
const bcrypt = require('bcrypt');
const { Client } = require('pg');

/** +998XXXXXXXXX yoki null (src/common/phone.ts bilan bir xil qoida). */
function normalize(input) {
  const d = String(input ?? '').replace(/\D/g, '');
  if (d.length === 9) return `+998${d}`;
  return d.length === 12 && d.startsWith('998') ? `+${d}` : null;
}

/** 14 belgi, o'xshash belgilarsiz (0/O, 1/l/I); harf ham, raqam ham bor. */
function newPassword() {
  const chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    let p = '';
    for (let i = 0; i < 14; i++) p += chars[randomInt(chars.length)];
    if (/[A-Za-z]/.test(p) && /\d/.test(p)) return p;
  }
}

async function main() {
  const people = process.argv.slice(2).map((arg) => {
    const i = arg.lastIndexOf('=');
    const name = arg.slice(0, i).trim();
    const phone = normalize(arg.slice(i + 1));
    if (i < 1 || !name || name.length > 100 || !phone)
      throw new Error(`Noto'g'ri qiymat: "${arg}". Kerak: "Ism=901234567"`);
    return { name, phone, password: newPassword() };
  });
  if (!people.length) throw new Error('Kamida bitta "Ism=telefon" kerak');
  const root = normalize(process.env.SUPER_ADMIN_PHONE);
  if (people.some((p) => p.phone === root))
    throw new Error('Asosiy super admin paroli .env da (SUPER_ADMIN_PASSWORD)');

  const db = new Client({
    host: process.env.POSTGRES_HOST || 'localhost',
    port: Number(process.env.POSTGRES_PORT) || 5432,
    user: process.env.POSTGRES_USER,
    password: String(process.env.POSTGRES_PASS),
    database: process.env.POSTGRES_DB,
  });
  await db.connect();
  try {
    await db.query('BEGIN');
    for (const p of people) {
      const { rows } = await db.query(
        'SELECT id, role FROM admin WHERE phone = $1 FOR UPDATE',
        [p.phone],
      );
      if (rows[0] && rows[0].role !== 'SUPER_ADMIN')
        throw new Error(`${p.phone} boshqa rolda bor: ${rows[0].role}`);
      const hash = await bcrypt.hash(p.password, 12);
      if (rows[0]) {
        // Yangi parol — eski kirishlar bekor bo'ladi
        await db.query(
          `UPDATE admin SET hashed_password = $2, hashed_refresh_token = NULL,
             token_version = token_version + 1, failed_attempts = 0,
             locked_until = NULL, is_active = true, "updatedAt" = now()
           WHERE id = $1`,
          [rows[0].id, hash],
        );
        p.done = 'parol yangilandi';
      } else {
        await db.query(
          `INSERT INTO admin (name, phone, hashed_password, role, "createdAt", "updatedAt")
           VALUES ($1, $2, $3, 'SUPER_ADMIN', now(), now())`,
          [p.name, p.phone, hash],
        );
        p.done = "qo'shildi";
      }
    }
    await db.query('COMMIT');
  } catch (e) {
    await db.query('ROLLBACK');
    throw e;
  } finally {
    await db.end();
  }
  for (const p of people)
    console.log(
      `\n${p.name} (${p.done})\n  Login: ${p.phone}\n  Parol: ${p.password}`,
    );
  console.log("\nParollarni saqlab oling — qayta ko'rsatilmaydi.\n");
}

main().catch((e) => {
  console.error(`XATO: ${e.message}`);
  process.exit(1);
});
