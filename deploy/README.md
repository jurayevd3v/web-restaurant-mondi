# Deploy

Prod (vps04592): backend **pm2** da (`/root/mondi-backend`, jarayon nomi `root`),
`127.0.0.1:3000` da tinglaydi. Baza — tizimdagi PostgreSQL (`127.0.0.1:5432`).
Docker ishlatilmaydi (`Dockerfile` / `docker-compose.yml` — muqobil variant).

Node.js **20+** kerak (NestJS 11).

## nginx

| Fayl | Serverdagi joyi |
|---|---|
| `nginx/mondi-limits.conf` | `/etc/nginx/conf.d/mondi-limits.conf` |
| `nginx/dev.mondicafe.uz` | `/etc/nginx/sites-available/dev.mondicafe.uz` (API) |
| `nginx/mondicafe.uz` | `/etc/nginx/sites-available/mondicafe.uz` (frontend) |
| `nginx/default` | `/etc/nginx/sites-available/default` |

`nginx.conf` da `server_tokens off;`. Keyin: `nginx -t && systemctl reload nginx`.

## Yangilash

```bash
cd /root/mondi-backend && git pull && npm ci --omit=dev && npm run build && pm2 restart root --update-env
```

Firewall: `ufw` — faqat 22, 80, 443.

## Buyurtma tizimi uchun sozlamalar

To'liq ro'yxat: `.env.example`. Productionda majburiy: `CUSTOMER_TOKEN_KEY`, `SUPER_ADMIN_PHONE`, `SUPER_ADMIN_PASSWORD`.

| Nima | Qanday yoqiladi |
|---|---|
| Telefonni tasdiqlash (OTP) | @BotFather da bot oching, tokenni `TELEGRAM_BOT_TOKEN` ga yozing. Token bo'lmasa buyurtma berib bo'lmaydi (503) |
| Xodimlarga xabar | Botni xodimlar guruhiga qo'shing, guruh ID sini `TELEGRAM_ORDERS_CHAT_ID` ga yozing |
| Payme | `PAYME_MERCHANT_ID`, `PAYME_KEY`. Payme kabinetida callback: `https://dev.mondicafe.uz/api/payments/payme`, hisob maydoni: `order_id` |
| Click | `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY`. Prepare: `.../api/payments/click/prepare`, Complete: `.../api/payments/click/complete` |
| Tez Yetkaz | `TEZ_YETKAZ_BASE_URL`, `TEZ_YETKAZ_API_KEY`, `TEZ_YETKAZ_WEBHOOK_SECRET` (uchalasini ular beradi). Ularga webhook manzili: `https://dev.mondicafe.uz/api/partners/tez-yetkaz/webhook`. Hujjat: `docs/TEZ_YETKAZ_API.md` |

Har bir o'zgarishdan keyin: `pm2 restart root --update-env`.

Hujjatlar: `docs/FRONTEND_TZ.md` (frontend uchun), `docs/TEZ_YETKAZ_API.md` (yetkazib berish).

## Real-time (Socket.IO)

Xodimlar paneli `wss://dev.mondicafe.uz/socket.io/` (namespace `/staff`) ga ulanadi. nginx da
`location /socket.io/` bo'lishi shart (`nginx/dev.mondicafe.uz` da bor). Socket holati ilova
xotirasida turadi, shuning uchun pm2 da **bitta** nusxa (`fork`) ishlatiladi — cluster rejimiga
o'tilsa Redis adapter kerak bo'ladi.
