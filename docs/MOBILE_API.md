# Mondi Cafe — mobil ilova uchun API

`DESIGN.md` ilova **qanday ko'rinishini** aytadi, bu hujjat esa har bir ekran **qaysi API bilan** ishlashini.

- API manzili: `https://dev.mondicafe.uz/api`
- Rasmlar: `https://dev.mondicafe.uz/{image}` (`/api` siz)

## 1. Qaysi ekranga qaysi API

| Ekran (DESIGN.md) | API | Token |
|---|---|---|
| Ilova ochilishi | `GET /theme`, `POST /customer/session/refresh` | 2-chisiga mijoz |
| Bosh sahifa, Menyu | `GET /category`, `GET /menu` | yo'q |
| Kirish | `POST /customer/otp/request`, `POST /customer/otp/verify` | yo'q |
| Savat | API yo'q, telefonda saqlanadi | — |
| Buyurtma berish | `GET /payments/methods`, `POST /orders` | mijoz |
| Buyurtmani kuzatish | `GET /orders/my/{id}` | mijoz |
| Bron va 3D-zal | `GET /halls`, `GET /halls/busy`, `POST /reservations` | faqat bron uchun |
| Profil | `/customer/me`, `/customer/addresses`, `/orders/my`, `/reservations/my` | mijoz |
| Dizaynni o'zgartirish (admin) | `POST /admin/login`, `GET` va `PUT /staff/theme` | xodim |

## 2. Umumiy qoidalar

- So'rov tanasi JSON: `Content-Type: application/json`.
- Token: `Authorization: Bearer <token>`.
- **Ortiqcha maydon yubormang** — 400 qaytadi (`property X should not exist`).
- Vaqtlar UTC da keladi (`2026-12-25T14:00:00.000Z`). Ekranda Toshkent vaqtida (UTC+5) ko'rsating.

**Ikki xil token bor, biri ikkinchisining o'rniga ishlamaydi:**

| Token | Kim uchun | Muddati |
|---|---|---|
| `customer_token` | mijoz | 30 kun, uzaytiriladi |
| `access_token` | xodim (admin) | 12 soat |

Tokenni himoyalangan xotirada saqlang (iOS Keychain, Android Keystore).

**Xato javobi** doim bir xil. `message` matn **yoki matnlar ro'yxati** bo'ladi:

```json
{ "statusCode": 400, "error": "Bad Request", "message": ["..."], "path": "/api/...", "timestamp": "..." }
```

| Kod | Ilovada nima qilinadi |
|---|---|
| 400 | `message` ni ko'rsatish (matn o'zbekcha) |
| 401 | Tokenni o'chirib, kirish oynasini ochish |
| 403 | `message` ni ko'rsatish: ruxsat yo'q yoki mijoz bloklangan |
| 404 | Topilmadi |
| 409 | Ma'lumot eskirgan (masalan, stol band bo'lib qolgan) — qayta yuklash |
| 429 | Juda ko'p so'rov. `retry_after` (soniya) kelsa, shuncha vaqt tugmani o'chirish |

## 3. Mijoz kirishi (login)

Parol yo'q: mijoz telefonini yozadi va Telegram botdan kelgan 5 xonali kodni kiritadi. Menyu va savat kirishsiz ishlaydi. Kirish faqat buyurtma, bron va profil uchun so'raladi.

### 3.1. Kod so'rash — `POST /customer/otp/request`

```json
{ "phone": "+998901234567" }
```

Javob:

```json
{ "status": "sent", "expires_in": 300, "bot_url": "https://t.me/mondicafebot?start=verify" }
```

| `status` | Ilovada |
|---|---|
| `sent` | Kod Telegramga ketdi. Kod maydonini ko'rsating |
| `telegram_required` | Raqam botga ulanmagan. «Telegram botni ochish» tugmasi `bot_url` ni ochadi; mijoz botda «📱 Raqamni yuborish» ni bosadi va kod o'sha yerga keladi. Kod maydoni ham ekranda tursin, qayta so'rov kerak emas |

Bitta raqamga daqiqada 1 ta, soatiga 5 ta kod. «Qayta yuborish» tugmasiga 60 soniya sanoq qo'ying.

### 3.2. Kodni tekshirish — `POST /customer/otp/verify`

```json
{ "phone": "+998901234567", "code": "48213" }
```

Javob:

```json
{
  "customer_token": "eyJ...",
  "expires_in": 2592000,
  "customer": { "id": 12, "phone": "+998901234567", "full_name": null }
}
```

- `full_name` `null` bo'lsa, ismini so'rab `PUT /customer/me` bilan saqlang.
- Kodga 5 ta urinish beriladi. Tugasa, yangi kod so'rang.

### 3.3. Sessiya

- Ilova ochilganda token bo'lsa: `POST /customer/session/refresh` (tanasiz). Yangi `customer_token` ni saqlang, muddat yana 30 kunga uzayadi. Kuniga 1 marta yetadi.
- Chiqish: `POST /customer/logout`, tanasi `{}`. Barcha qurilmalardan chiqish: `{ "all": true }`.

## 4. Kategoriya va menyu

Token kerak emas.

### 4.1. `GET /category`

Barcha kategoriyalar, `sort` bo'yicha tartiblangan:

```json
[
  { "id": 52, "name": "Завтраки", "image": "762db620-88ad-472f-9803-36f3dfcd0aac.jpg", "sort": 1, "createdAt": "...", "updatedAt": "..." }
]
```

### 4.2. `GET /menu`

Barcha taomlar bitta ro'yxatda, sahifasiz:

```json
[
  {
    "id": 312,
    "name": "Омлет с помидором",
    "price": "33000",
    "discount": "",
    "type": false,
    "new": false,
    "description": "Tuxum va qaymoqdan tayyorlangan mayin omlet...",
    "image": "386742b0-6369-452f-b2dd-9b59387758a9.jpg",
    "sort": 1,
    "is_available": true,
    "category_id": 52,
    "category": { "id": 52, "name": "Завтраки", "...": "..." }
  }
]
```

| Maydon | Ma'nosi |
|---|---|
| `price` | So'mda, **matn** ko'rinishida (`"33000"`). Songa aylantiring, ekranda `33 000 so'm` |
| `type` | `true` — «Xit» belgisi (DESIGN.md: `--warm` rangli) |
| `new` | `true` — «Yangi» belgisi |
| `is_available` | `false` — taom hozircha yo'q: ko'rsating, lekin «+» tugmasini o'chiring |
| `description` | Bo'sh bo'lishi mumkin |
| `discount` | Ishlatmang: buyurtma summasida hisobga olinmaydi |

**Ilovada qilinadigan ish:**

1. Ikkala so'rovni bir vaqtda yuboring, taomlarni `category_id` bo'yicha guruhlang.
2. Kategoriya ichida `sort` bo'yicha o'zingiz tartiblang (`0` yoki `null` — oxirida). `GET /menu` buni kafolatlamaydi.
3. ID va nomlarni kodga yozib qo'ymang, ular o'zgaradi. Savatdagi `menu_id` ro'yxatda topilmasa, savatdan o'chiring.
4. Javobda `ETag` bor: `If-None-Match` yuborilsa va menyu o'zgarmagan bo'lsa, 304 (bo'sh javob) keladi.
5. Rasm nomi o'zgarmaguncha rasm ham o'zgarmaydi, uni telefonda keshlang.

Taom va kategoriya nomlari **bitta tilda** keladi, backendda tarjimasi yo'q.

### 4.3. Alohida so'rovlar (ixtiyoriy)

| So'rov | Javob |
|---|---|
| `GET /category/{id}` | Kategoriya va uning taomlari (`menu` ro'yxati, tartiblangan) |
| `GET /menu/{id}` | Bitta taom |
| `GET /menu/{category_id}/page?page=1` | 10 tadan: `data.records`, `data.pagination.total_pages` |

## 5. Dizayn (mavzu)

Backend **qaysi mavzu tanlanganini** saqlaydi, ranglarni emas. Har bir mavzuning ranglari `DESIGN.md` 8-bo'limida: ularni ilovaga kiritib qo'ying.

### 5.1. O'qish — `GET /theme`

Token kerak emas. Ilova ochilganda va fondan qaytganda so'rang.

```json
{
  "mode": "auto",
  "theme": null,
  "effects": true,
  "greeting_ru": null,
  "greeting_uz": null,
  "events": [
    { "id": 1, "theme": "ramadan", "date_from": "2027-02-08", "date_to": "2027-03-09", "greeting_ru": null, "greeting_uz": null }
  ]
}
```

| Maydon | Ma'nosi |
|---|---|
| `mode` | `auto` — kalendar bo'yicha, `manual` — admin tanlagan, `off` — bezaksiz |
| `theme` | `manual` rejimidagi mavzu kaliti |
| `effects` | `false` — qor, barg va boshqa effektlar o'chiq (ranglar qoladi) |
| `greeting_ru`, `greeting_uz` | Admin yozgan tabrik. `null` bo'lsa mavzuning o'z tabrigi |
| `events` | Admin belgilagan sanalar, ikkala kun ham kiradi |

Mavzu kalitlari: `default`, `winter`, `spring`, `summer`, `autumn`, `new_year`, `valentine`, `women_day`, `navruz`, `independence`, `ramadan`, `eid`.

**Mavzuni tanlash tartibi:**

```text
bugun = Toshkent bo'yicha sana

mode = off     → default, tabrik va effekt yo'q
mode = manual  → theme
mode = auto    → 1) events ichida bugun tushgan birinchi yozuv
                 2) bo'lmasa — sanasi doimiy bayram
                 3) bo'lmasa — yil fasli
```

| Mavzu | Sana |
|---|---|
| `new_year` | 20-dekabr – 10-yanvar |
| `valentine` | 13–14-fevral |
| `women_day` | 6–8-mart |
| `navruz` | 18–24-mart |
| `independence` | 30-avgust – 1-sentabr |
| `winter` / `spring` / `summer` / `autumn` | dek–fev / mar–may / iyun–avg / sen–noy |
| `ramadan`, `eid` | faqat `events` dan yoki qo'lda |

- Ilova bilmaydigan kalit kelishi mumkin: `events` da uni tashlab keting, `manual` da `default` ni qo'ying.
- Oxirgi javobni telefonda saqlang: internet bo'lmasa ham mavzu to'g'ri chiqadi va ilova ochilganda rang almashib ketmaydi.
- Telefonda animatsiyalar o'chirilgan bo'lsa, effektlarni ko'rsatmang.

### 5.2. O'zgartirish — `PUT /staff/theme`

Faqat `ADMIN` va `SUPER_ADMIN`, `access_token` bilan (6-bo'lim). Operatorga 403 qaytadi.

Avval `GET /staff/theme` bilan hozirgi sozlamani oling (o'tgan sanalar ham keladi), o'zgartirib, **to'liq** yuboring:

```json
{
  "mode": "manual",
  "theme": "autumn",
  "effects": true,
  "greeting_ru": "Тёплой осени!",
  "greeting_uz": "Iliq kuz tilaymiz!",
  "events": [
    { "theme": "ramadan", "date_from": "2027-02-08", "date_to": "2027-03-09", "greeting_ru": null, "greeting_uz": null }
  ]
}
```

- `events` eski ro'yxatni **butunlay almashtiradi**. Bo'sh `[]` yuborilsa, barcha sanalar o'chadi.
- `events` ichida `id` yubormang — 400 qaytadi.
- `mode: "manual"` da `theme` majburiy. Tabrik 80 belgigacha, `events` 30 tagacha.
- Javob — saqlangan sozlama. O'zgarish sayt va ilovadagi barcha foydalanuvchilarga ta'sir qiladi.

## 6. Xodim kirishi

Dizaynni ilovadan o'zgartirish kerak bo'lsagina kerak. Oddiy mijoz ilovasiga qo'shilmaydi.

`POST /admin/login`

```json
{ "phone": "+998901234567", "password": "..." }
```

**`ADMIN` va `OPERATOR`** — javobda darhol token keladi:

```json
{
  "message": "Admin logged in",
  "admin": { "id": 3, "name": "Ali", "phone": "+998901234567", "role": "ADMIN", "is_active": true },
  "tokens": { "access_token": "eyJ...", "refresh_token": "eyJ..." },
  "background": [],
  "category": []
}
```

**`SUPER_ADMIN`** — token o'rniga Telegram kodi so'raladi:

```json
{
  "message": "Telegram code required",
  "two_factor": true,
  "status": "code_sent",
  "login_token": "...",
  "phone": "+99890*****67",
  "expires_in": 300,
  "resend_in": 60,
  "bot_url": "https://t.me/mondicafebot?start=verify"
}
```

- `two_factor: true` bo'lsa kod maydonini oching va `POST /admin/login/verify` yuboring: `{ "login_token": "...", "code": "12345" }`. Javob yuqoridagi token javobi bilan bir xil.
- `status: "telegram_required"` bo'lsa, avval `bot_url` orqali raqamni botga ulash kerak.
- Kodni qayta yuborish: `POST /admin/login/resend`, `{ "login_token": "..." }`, daqiqada 1 marta.
- 5 marta xato parol — akkaunt 15 daqiqaga bloklanadi (429).
- `GET /admin/me` — joriy xodim va roli. `POST /admin/logout` — chiqish.
- `access_token` 12 soatdan keyin tugaydi: 401 kelsa, login ekranini oching.

## 7. Profil

Hammasi `customer_token` bilan.

| So'rov | Tanasi | Izoh |
|---|---|---|
| `GET /customer/me` | — | Profil va manzillar |
| `PUT /customer/me` | `{ "full_name": "Ali Valiyev" }` | 2–150 belgi. Telefon o'zgarmaydi |
| `POST /customer/addresses` | `{ "title": "Uy", "address": "...", "lat": 40.495, "lng": 68.79 }` | Ko'pi bilan 10 ta |
| `PUT /customer/addresses/{id}` | xuddi shu, hamma maydon | |
| `DELETE /customer/addresses/{id}` | — | |

`GET /customer/me` javobi:

```json
{
  "id": 12,
  "phone": "+998901234567",
  "full_name": "Ali Valiyev",
  "phone_verified": true,
  "telegram_username": "ali_v",
  "addresses": [{ "id": 3, "title": "Uy", "address": "Guliston, 12-uy", "lat": 40.495, "lng": 68.79 }],
  "created_at": "2026-12-18T11:43:43.685Z"
}
```

## 8. Buyurtma

To'lov usullari — `GET /payments/methods` (tokensiz). Faqat `true` bo'lganini ko'rsating:

```json
{ "cash": true, "card_on_delivery": true, "payme": false, "click": false }
```

Buyurtma — `POST /orders`:

```json
{
  "type": "delivery",
  "items": [{ "menu_id": 312, "quantity": 2 }],
  "address_id": 3,
  "payment_method": "cash",
  "comment": "Piyozsiz"
}
```

| Maydon | Qoida |
|---|---|
| `type` | `delivery`, `pickup` yoki `dine_in` |
| `items` | 1–50 satr, `quantity` 1–50. Narx yuborilmaydi, backend o'zi oladi |
| `address_id` | Saqlangan manzil. Yoki uning o'rniga `address`, `lat`, `lng` (uchalasi). Faqat `delivery` da |
| `scheduled_at` | Ixtiyoriy, masalan `2026-12-25T19:30:00+05:00`. 20 daqiqadan 7 kungacha, ish vaqtida |
| `full_name` | Ixtiyoriy, profildagi ism olinadi. Profilda ham bo'lmasa 400 |
| `comment` | Ixtiyoriy, 500 belgigacha |

Javob `{ "message": "Order created", "order": {...} }`:

```json
{
  "id": 152,
  "track_token": "5302fdfb...",
  "type": "delivery",
  "status": "pending",
  "status_label": "Kutilmoqda",
  "items": [{ "menu_id": 312, "name": "Омлет с помидором", "price": 33000, "quantity": 2, "sum": 66000 }],
  "items_total": 66000,
  "delivery_fee": 0,
  "total": 66000,
  "address": "Guliston, 12-uy", "lat": 40.495, "lng": 68.79,
  "scheduled_at": null,
  "comment": "Piyozsiz",
  "payment_method": "cash",
  "payment_status": "unpaid",
  "pay_url": null,
  "can_cancel": true,
  "courier": null,
  "cancel_reason": null,
  "createdAt": "2026-12-23T04:46:04.497Z"
}
```

- Yakuniy summani javobdagi `total` dan ko'rsating. Bu yerda narxlar **son**, menyudagidek matn emas.
- `pay_url` kelsa (Payme yoki Click), uni brauzerda oching; mijoz ilovaga qaytganda buyurtmani qayta so'rang.
- Kafe 07:00–00:00 ishlaydi. Yopiq paytda `scheduled_at` siz buyurtma 400 qaytaradi.
- Mijozda 3 ta tugallanmagan buyurtma bo'lsa, 429.

| So'rov | Izoh |
|---|---|
| `GET /orders/my` | Oxirgi 50 ta buyurtma |
| `GET /orders/my/{id}` | Bitta buyurtma. Kuzatish ekranida har 10–15 soniyada so'rang |
| `POST /orders/my/{id}/cancel` | Tanasi `{}`. Faqat `can_cancel: true` bo'lsa |

Holatlar: `pending` → `preparing` → `ready` → `on_the_way` (faqat `delivery`) → `delivered`. Bekor qilinsa `cancelled`, sababi `cancel_reason` da. Oraliq holat tushib qolishi mumkin. `on_the_way` da `courier: { "name", "phone" }` kelishi mumkin.

## 9. Bron va zal

### 9.1. Zal rejasi — `GET /halls` (tokensiz)

```json
[
  {
    "id": 1, "name": "Кафе", "sort": 1,
    "width": 1000, "length": 700,
    "floor": "parquet", "walls": "full", "wall_color": null, "is_public": true,
    "items": [
      { "id": 6, "hall_id": 1, "kind": "table", "x": 200, "y": 200, "width": 120, "depth": 80, "rotation": 0,
        "label": "1", "seats": 4, "shape": "rect", "is_bookable": true, "style": null, "color": null }
    ]
  }
]
```

- O'lchamlar **santimetrda**. `x`, `y` — narsaning **markazi**, `rotation` — gradus (0–359).
- `kind`: `table`, `chair`, `armchair`, `sofa`, `wall`, `fence`, `door`, `window`, `column`, `stairs`, `reception`, `bar`, `showcase`, `shelf`, `appliance`, `tv`, `plant`, `lamp`, `carpet`, `stage`, `kids`, `zone`.
- `shape` (stolda): `round` yoki `rect`. `floor`: `wood`, `parquet`, `tile`, `checker`, `stone`, `concrete`, `carpet`, `grass`. `walls`: `full`, `low`, `none`.
- `color` — DESIGN.md 9-bo'limidagi mebel ranglari kaliti. `null` yoki notanish qiymatda standart ko'rinish.
- Ro'yxat bo'sh bo'lsa, stol tanlashni ko'rsatmang; bron stolsiz ham ishlaydi.

### 9.2. Band stollar — `GET /halls/busy`

`GET /halls/busy?at=2026-12-25T14:00:00Z` → `{ "table_ids": [6] }`

- `at` ni UTC da (`Z` bilan) yuboring. `+05:00` yozilsa, `+` belgisi `%2B` bo'lishi shart, aks holda 400.
- Mijoz vaqtni o'zgartirganda qayta so'rang. Bron stolni boshqa bronlar uchun 2 soat oldin va keyin band qiladi.

| Stol holati (DESIGN.md) | Shart |
|---|---|
| Band | `id` `table_ids` ichida |
| Joy kam | `seats` < mehmonlar soni |
| Tanlab bo'lmaydi | `is_bookable: false` |
| Bo'sh | qolganlari |

### 9.3. Bron qilish — `POST /reservations` (mijoz tokeni)

```json
{ "reserved_at": "2026-12-25T19:00:00+05:00", "guests": 4, "table_id": 6, "comment": "Tug'ilgan kun" }
```

- `reserved_at`: 30 daqiqalik qadam (19:00, 19:30), 07:00–00:00 ichida, 30 daqiqadan 30 kungacha oldin.
- `guests`: 1–50. `table_id`, `comment`, `full_name` ixtiyoriy.
- `items` ixtiyoriy: taomlarni oldindan buyurtma qilish, `[{ "menu_id": 312, "quantity": 2 }]`.

Javob:

```json
{
  "message": "Reservation created",
  "reservation": {
    "id": 1, "status": "pending", "reserved_at": "2026-12-25T14:00:00.000Z", "guests": 4,
    "customer_name": "Ali Valiyev", "customer_phone": "+998901234567", "comment": "Tug'ilgan kun",
    "table_id": 6, "table_label": "Кафе · 1", "order_id": null,
    "table": { "id": 6, "label": "1", "seats": 4, "hall_id": 1, "hall_name": "Кафе" }
  }
}
```

409 «Bu stol shu vaqtga band» — stolni boshqa mijoz olgan: `GET /halls/busy` ni qayta so'rab, boshqa stol tanlating. Mijozda 3 ta faol bron bo'lsa, 429.

| So'rov | Izoh |
|---|---|
| `GET /reservations/my` | Oxirgi 30 ta bron |
| `POST /reservations/my/{id}/cancel` | Tanasiz. Faqat `pending` va `confirmed` |

Holatlar: `pending` → `confirmed` → `completed`; `cancelled`, `no_show`.

## 10. Backendda yo'q narsalar

- **Taom nomlarining tarjimasi** — bitta tilda keladi. Ilova matnlarini (tugma, sarlavha) o'zingiz tarjima qiling.
- **Ish vaqti uchun API** — hozircha 07:00–00:00 ni ilovaga yozing.
- **Mavzu ranglari** — DESIGN.md dan olinadi.
- **Push-bildirishnoma** — buyurtma va bron xabarlari Telegram bot orqali boradi.

## 11. Tekshirish

- [ ] Yangi raqam bilan kirish: `telegram_required` → bot → kod → ism so'raladi.
- [ ] Ilova yopib ochilganda mijoz tizimda qoladi; 401 da kirish oynasi chiqadi.
- [ ] Menyu kategoriyalar bo'yicha `sort` tartibida, `is_available: false` taom savatga tushmaydi.
- [ ] Admin mavzuni `manual` qilsa, ilova qayta ochilganda ranglar o'zgaradi; `effects: false` da effekt yo'q.
- [ ] Band stol tanlanmaydi; 409 da boshqa stol taklif qilinadi.
- [ ] 429 da tugma `retry_after` soniya o'chiq turadi.
