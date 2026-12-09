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
