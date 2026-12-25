# Mondi Cafe × Tez Yetkaz — integratsiya

Tez Yetkazning o'z hujjati (`RESTAURANT_INTEGRATION.md`) asosida ulangan. Bu yerda faqat bizning tomondagi qoidalar.

## Ulash

Tez Yetkaz beradi → serverdagi `/root/mondi-backend/.env` ga yoziladi, keyin `pm2 restart root --update-env`:

| `.env` | Nima |
|---|---|
| `TEZ_YETKAZ_BASE_URL` | `https://<server>/api/v1` |
| `TEZ_YETKAZ_API_KEY` | `yl_live_...` |
| `TEZ_YETKAZ_WEBHOOK_SECRET` | webhook imzosi uchun (16+ belgi) |
| `TEZ_YETKAZ_LEAD_MIN` | belgilangan vaqtli buyurtma necha daqiqa oldin yuborilsin (standart 45) |

Biz ularga beramiz — webhook manzili:

```
https://dev.mondicafe.uz/api/partners/tez-yetkaz/webhook
```

Kalitlar faqat serverda turadi: git, chat va frontendga qo'yilmaydi.

## Jarayon

1. Savatda va buyurtma yaratilganda yetkazish haqi `GET /quote` dan olinadi. Javob bo'lmasa `DELIVERY_FEE`, u 0 bo'lsa 15 000 so'm.
2. Kafe tasdiqlaydi (`preparing`) → `POST /orders`, `external_id` = `MONDI-<buyurtma raqami>`.
3. Javobdagi `delivery_fee` biznikidan farq qilsa: to'lanmagan buyurtmada summa tuzatiladi va mijozga xabar boradi; oldindan to'langanida summa o'zgarmaydi, xodimlar guruhiga yoziladi.
4. Holat webhook bilan keladi (`X-Yolda-Signature` tekshiriladi). Zaxira: har buyurtma taxminan daqiqada bir marta `GET /orders/{external_id}` bilan tekshiriladi.
5. Kafe bekor qilsa → `POST /orders/{external_id}/cancel`. `409` (kuryer olib ketgan) yoki xato bo'lsa xodimga «qo'ng'iroq qiling» deyiladi.

| Tez Yetkaz | Bizdagi holat |
|---|---|
| `new`, `assigned` | o'zgarmaydi; kuryer ma'lumoti yangilanadi. Kuryer yo'lda almashtirilsa `on_the_way` → `ready` |
| `onway` | `on_the_way` |
| `delivered` | `delivered` |
| `cancelled` | `cancelled` |

## Qoidalar

- **To'lov:** `cash` → `Naqd`, `payme` → `Payme`, `click` → `Click`. Onlayn buyurtma faqat pul kelgach tasdiqlanadi, shuning uchun doim `paid` bilan ketadi; `pending` ishlatilmaydi.
- **Kuryerga karta bilan to'lash yo'q:** Tez Yetkaz ulangach yetkazib berishda `card_on_delivery` rad etiladi.
- **Belgilangan vaqt:** ularda bunday maydon yo'q. Buyurtma navbatda turadi va vaqtidan `TEZ_YETKAZ_LEAD_MIN` daqiqa oldin yuboriladi, vaqt izohda yoziladi.
- **Qayta urinish:** timeout, `5xx`, `408`, `425`, `429` da 10 s, 30 s, 1, 2, 5 daqiqa. Boshqa `4xx` da darhol `failed` va xodimga sabab ko'rsatiladi.
- **Limit (60 so'rov/daqiqa):** narx so'rovlari ko'pi bilan 25, holat tekshiruvi 20.
