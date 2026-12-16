# Mondi Cafe × Tez Yetkaz — buyurtma yuborish API

Bu hujjat Tez Yetkaz tizimidan Mondi Cafe'ga buyurtma yuborish uchun. Uchta so'rov bor: buyurtma yuborish, holatini bilish, bekor qilish.

## Ulanish

| | |
|---|---|
| Asosiy manzil | `https://dev.mondicafe.uz/api/partners/tez-yetkaz` |
| Protokol | HTTPS, JSON (`Content-Type: application/json`) |
| Avtorizatsiya | `Authorization: Bearer <TOKEN>` — har bir so'rovda |
| Token | Mondi Cafe tomonidan alohida, xavfsiz kanal orqali beriladi |
| Limit | bitta IP dan soniyasiga 10 ta, daqiqasiga 120 ta so'rov |

Tokenni kodda ochiq saqlamang va mijoz ilovasiga (brauzer, mobil) joylamang — faqat serveringizdan yuboring. Token tarqalib ketsa, darhol xabar bering: yangisi beriladi.

## 1. Buyurtma yuborish

`POST /orders`

```json
{
  "external_id": "TY-100245",
  "customer_name": "Sardor Karimov",
  "customer_phone": "+998941234567",
  "address": "Guliston sh., Navoiy ko'chasi 5-uy, 12-xonadon",
  "lat": 40.4901,
  "lng": 68.7812,
  "comment": "Domofon ishlamaydi, qo'ng'iroq qiling",
  "payment_method": "partner",
  "is_paid": true,
  "delivery_fee": 12000,
  "items": [
    { "menu_id": 36, "quantity": 2 },
    { "name": "Maxsus sous", "price": 5000, "quantity": 1 }
  ]
}
```

| Maydon | Turi | Majburiy | Izoh |
|---|---|---|---|
| `external_id` | matn, 1–64 | ha | Sizning tizimingizdagi buyurtma raqami. Harf, raqam va `_ . : -` |
| `customer_name` | matn, 1–150 | ha | |
| `customer_phone` | matn | ha | `+998901234567` ko'rinishida |
| `address` | matn, 3–500 | ha | Yozma manzil |
| `lat`, `lng` | son | yo'q | Koordinata (bo'lsa yuboring) |
| `comment` | matn, 500 gacha | yo'q | |
| `payment_method` | `cash` \| `card_on_delivery` \| `partner` | ha | `partner` — mijoz sizning ilovangizda to'lagan |
| `is_paid` | boolean | yo'q | Yuborilmasa: `payment_method = partner` bo'lsa `true`, aks holda `false` |
| `delivery_fee` | butun son, so'm | yo'q | Yetkazish narxi |
| `items` | massiv, 1–100 | ha | Pastga qarang |

**Taomlar (`items`).** Har bir satr ikki usuldan biri bilan beriladi:

- `menu_id` + `quantity` — tavsiya etiladi. Nom va narx Mondi menyusidan olinadi. Menyu va ID lar: `GET https://dev.mondicafe.uz/api/menu` (tokensiz, ochiq). Menyudagi `is_available: false` taomni buyurtma qilib bo'lmaydi.
- `name` + `price` + `quantity` — menyuda yo'q satr uchun. `price` — bir dona narxi, butun so'mda.

Barcha summalar butun so'mda (tiyinsiz).

**Javob — `201 Created`** (yangi buyurtma):

```json
{
  "created": true,
  "order": {
    "order_id": 152,
    "external_id": "TY-100245",
    "status": "pending",
    "status_label": "Kutilmoqda",
    "payment_method": "partner",
    "payment_status": "paid",
    "items_total": 47000,
    "delivery_fee": 12000,
    "total": 59000,
    "cancel_reason": null,
    "items": [
      { "menu_id": 36, "name": "Капучино", "price": 21000, "quantity": 2 },
      { "menu_id": null, "name": "Maxsus sous", "price": 5000, "quantity": 1 }
    ],
    "created_at": "2026-12-16T09:51:28.437Z",
    "updated_at": "2026-12-16T09:51:28.437Z"
  }
}
```

**Takroriy so'rov xavfsiz.** Xuddi shu `external_id` qayta yuborilsa, yangi buyurtma yaratilmaydi: `200 OK`, `"created": false` va avvalgi buyurtma qaytadi. Shuning uchun javob kelmay qolsa (tarmoq uzilishi, timeout), so'rovni o'sha `external_id` bilan bemalol takrorlang.

## 2. Buyurtma holati

`GET /orders/{external_id}`

Javob — yuqoridagi `order` obyekti.

| `status` | Ma'nosi |
|---|---|
| `pending` | Kutilmoqda — kafe hali tasdiqlamagan |
| `preparing` | Oshxonada tayyorlanmoqda |
| `ready` | Tayyor — kuryer olib ketishi mumkin |
| `on_the_way` | Kuryerga topshirildi, yo'lda |
| `delivered` | Yetkazildi (yakuniy) |
| `cancelled` | Bekor qilindi (yakuniy), sababi `cancel_reason` da |

Holatni 15–30 soniyada bir marta so'rash yetarli.

**Holat haqida avtomatik xabar (ixtiyoriy).** Agar serveringizda qabul qiluvchi manzil bo'lsa, uni bizga bering — holat har o'zgarganda shu manzilga `POST` yuboramiz:

```json
{ "external_id": "TY-100245", "order_id": 152, "status": "ready", "cancel_reason": null }
```

Xohlasangiz, so'rovlarimizga `Authorization: Bearer <sizning tokeningiz>` sarlavhasini qo'shamiz. Xabar yetib bormasa qayta yuborilmaydi, shuning uchun holatni `GET` orqali ham tekshirib turing.

## 3. Buyurtmani bekor qilish

`POST /orders/{external_id}/cancel`

```json
{ "reason": "Mijoz voz kechdi" }
```

`reason` ixtiyoriy. Javob — `200 OK` va yangilangan `order`. Allaqachon bekor qilingan buyurtma uchun ham `200`. Yetkazilgan (`delivered`) buyurtmani bekor qilib bo'lmaydi — `400`.

## Xatolar

Xato javobi doim shu ko'rinishda:

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": ["customer_phone noto'g'ri"],
  "path": "/api/partners/tez-yetkaz/orders",
  "timestamp": "2026-12-16T09:51:28.437Z"
}
```

`message` — matn yoki matnlar ro'yxati.

| Kod | Sabab | Nima qilish kerak |
|---|---|---|
| 400 | Maydon noto'g'ri, taom topilmadi yoki vaqtincha yo'q | So'rovni tuzating; takrorlash foyda bermaydi |
| 401 | Token yo'q yoki noto'g'ri | Tokenni tekshiring |
| 404 | Bunday `external_id` yo'q | |
| 429 | Limit oshdi | Javobdagi `retry_after` (soniya) dan keyin takrorlang |
| 5xx | Bizning tomonda nosozlik | 5–10 soniyadan keyin o'sha `external_id` bilan takrorlang |

## Sinash uchun misol

```bash
curl -X POST https://dev.mondicafe.uz/api/partners/tez-yetkaz/orders \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "external_id": "TEST-001",
    "customer_name": "Sinov",
    "customer_phone": "+998901234567",
    "address": "Guliston, sinov manzili 1",
    "payment_method": "cash",
    "items": [{ "name": "Sinov taomi", "price": 1000, "quantity": 1 }]
  }'
```

Sinov buyurtmalarini `external_id` ni `TEST-` bilan boshlab yuboring va keyin bekor qiling — kafe xodimlari ularni ajrata oladi.

## Aloqa

Texnik savollar va token bo'yicha: Mondi Cafe, +998 91 501 24 24.
