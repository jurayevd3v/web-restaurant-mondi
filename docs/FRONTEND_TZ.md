# Mondi Cafe — frontend uchun texnik topshiriq

Backend yangilandi: buyurtma, stol band qilish, mijoz profili (Telegram kodi bilan kirish), onlayn to'lov, xodimlar uchun 4 ta rol, real-time (Socket.IO). Bu hujjat frontendda nima qilish kerakligini va har bir so'rovning aniq ko'rinishini beradi.

- API manzili: `https://dev.mondicafe.uz/api`
- Swagger (lokal backend ishga tushirilganda): `http://localhost:3000/api/docs`
- Barcha summalar — butun so'mda. Barcha vaqtlar — ISO 8601 (UTC yoki `+05:00` bilan).

Ikki alohida ish bor: **A — sayt (mijoz)** va **B — xodimlar paneli**.

---

## Umumiy qoidalar

**Xato javobi** doim shu ko'rinishda. `message` matn yoki matnlar ro'yxati — ikkalasini ham ko'rsata oling.

```json
{ "statusCode": 400, "error": "Bad Request", "message": ["..."], "path": "/api/...", "timestamp": "..." }
```

| Kod | Ma'nosi | Frontendda |
|---|---|---|
| 400 | So'rov noto'g'ri | `message` ni foydalanuvchiga ko'rsatish (matnlar o'zbekcha, tayyor) |
| 401 | Token yo'q, eskirgan yoki sessiya yopilgan | Mijoz: tokenni o'chirib, kirish oynasini ochish. Xodim: login sahifasi |
| 403 | Ruxsat yo'q yoki akkaunt bloklangan | `message` ni ko'rsatish |
| 404 | Topilmadi | |
| 409 | Holat boshqa xodim tomonidan o'zgartirilgan | Ma'lumotni qayta yuklash |
| 429 | Juda ko'p so'rov | Javobda `retry_after` (soniya) bor — shuncha vaqt tugmani o'chirib, sanoq ko'rsatish |

**Ortiqcha maydon yubormang.** DTO da yo'q maydon yuborilsa backend 400 qaytaradi (`property X should not exist`).

**Ikki xil token bor, ular aralashmaydi:**

| Token | Kim uchun | Qayerdan | Muddati |
|---|---|---|---|
| `customer_token` | sayt mijozi | `POST /customer/otp/verify` | 30 kun (sayt ochilganda uzaytiriladi) |
| `access_token` | xodim | `POST /admin/login` | 12 soat |

Ikkalasi ham `Authorization: Bearer <token>` sarlavhasida yuboriladi.

---

# A. Sayt (mijoz)

## A1. Kirish: telefon + Telegram kodi

Mijoz saytga **bir marta** kiradi: telefonini yozadi, Telegram botdan kelgan 5 xonali kodni kiritadi. Shundan keyin shu brauzerda **30 kun** tizimda qoladi — buyurtma va bronlar kodsiz beriladi. Parol yo'q.

Kod qayta so'raladigan holatlar:

- yangi qurilma yoki brauzer;
- 30 kun davomida saytga kirmagan bo'lsa;
- mijoz o'zi chiqib ketgan bo'lsa;
- raqam boshqa Telegram akkauntga o'tgan bo'lsa (raqam egasi almashgan) — barcha eski kirishlar avtomatik yopiladi;
- kafe mijozni bloklagan bo'lsa (qayta kira olmaydi).

`customer_token` ni **`localStorage`** da saqlang (masalan `mondi-customer-token`).

**Qachon kirish oynasini ko'rsatish kerak:** «Buyurtma berish», «Stol band qilish» bosilganda yoki «Profil» ochilganda token bo'lmasa. Menyu va savat kirishsiz ishlayveradi. Kirgandan keyin mijoz qayerda bo'lsa (masalan checkout), o'sha yerga qaytaring — formadagi ma'lumot va savat yo'qolmasin.

### 1-qadam. Kod so'rash

`POST /customer/otp/request`

```json
{ "phone": "+998901234567" }
```

Telefon `90 123 45 67`, `998901234567` ko'rinishida ham qabul qilinadi.

Javobning ikki turi bor:

```json
{ "status": "sent", "expires_in": 300, "bot_url": "https://t.me/<bot>?start=verify" }
```

Kod mijozning Telegramiga yuborildi. Kod kiritish maydonini ko'rsating.

```json
{ "status": "telegram_required", "expires_in": 600, "bot_url": "https://t.me/<bot>?start=verify" }
```

Bu raqam hali botga ulanmagan. Ekranda shunday ko'rsating:

1. «Telegram botni ochish» tugmasi — `bot_url` ni yangi oynada ochadi.
2. Yo'riqnoma: «Botda **«Raqamni yuborish»** tugmasini bosing — kod shu zahoti botga keladi».
3. Shu ekranning o'zida kod kiritish maydoni. Qayta so'rov yuborish **shart emas** — mijoz kontaktini ulashishi bilan kod botga keladi.

Cheklovlar: bitta raqamga daqiqada 1 ta, soatiga 5 ta kod. Oshsa — 429 va `retry_after`. «Kodni qayta yuborish» tugmasiga 60 soniyalik sanoq qo'ying.

### 2-qadam. Kodni tekshirish

`POST /customer/otp/verify`

```json
{ "phone": "+998901234567", "code": "48213" }
```

Javob:

```json
{
  "customer_token": "eyJ...",
  "expires_in": 2592000,
  "customer": { "id": 12, "phone": "+998901234567", "full_name": "Ali Valiyev" }
}
```

- Tokenni `localStorage` ga yozing.
- `customer.full_name` bo'sh (`null`) bo'lsa — bu yangi mijoz: keyingi qadamda ismini so'rang va `PUT /customer/me` bilan saqlang (A6).
- Kod noto'g'ri bo'lsa 400 va «Yana N ta urinish qoldi». Bitta kodga 5 ta urinish; tugasa yangi kod so'raladi.
- Bloklangan mijoz: 403 «Buyurtma berish imkoniyati cheklangan» — `message` ni ko'rsating.

### Sessiyani saqlab turish

- **Sayt ochilganda** token bo'lsa, `POST /customer/session/refresh` ni bir marta chaqiring (tanasi bo'sh). Javobdagi yangi `customer_token` ni saqlang — muddat yana 30 kunga suriladi. Kuniga bir martadan ko'p chaqirish shart emas.
- **Istalgan so'rovda 401** kelsa — tokenni o'chiring va «Qayta kiring» deb kirish oynasini oching. Bu sessiya muddati tugagan, mijoz boshqa qurilmadan hamma joydan chiqqan yoki raqam egasi almashgan degani.

### Yordamchi so'rovlar

- `GET /customer/telegram` → `{ "enabled": true, "bot_url": "..." }`. `enabled: false` bo'lsa tasdiqlash ishlamayapti — buyurtma tugmasi o'rniga telefon raqamini ko'rsating.
- Profil, manzillar, chiqish — A6 bo'limida.

## A2. Buyurtma berish

`POST /orders` (customer_token)

```json
{
  "type": "delivery",
  "items": [
    { "menu_id": 36, "quantity": 2 },
    { "menu_id": 86, "quantity": 1 }
  ],
  "address_id": 3,
  "scheduled_at": "2026-12-20T19:30:00+05:00",
  "payment_method": "cash",
  "comment": "Piyozsiz, domofonga qo'ng'iroq qiling",
  "website": ""
}
```

| Maydon | Qiymat | Izoh |
|---|---|---|
| `type` | `delivery` \| `pickup` \| `dine_in` | Yetkazib berish / olib ketish / kafeda |
| `items` | 1–50 ta satr | **Faqat `menu_id` va `quantity` (1–50).** Narx va nom yuborilmaydi — backend menyudan oladi |
| `full_name` | 2–150 belgi | Ixtiyoriy. Yuborilmasa profildagi ism olinadi (profilda ham bo'lmasa — 400) |
| `address_id` | son | Saqlangan manzil (A6). Berilsa `address`, `lat`, `lng` yuborilmaydi |
| `address` | 5–500 belgi | Yangi manzil. Faqat `delivery` da, `address_id` berilmasa majburiy |
| `lat`, `lng` | son | Yangi manzil koordinatasi. Faqat `delivery` da, `address_id` berilmasa **majburiy** |
| `scheduled_at` | ISO vaqt | Yuborilmasa — «imkon qadar tezroq». Kamida 20 daqiqa keyin, ko'pi bilan 7 kun |
| `payment_method` | `cash` \| `card_on_delivery` \| `payme` \| `click` | |
| `comment` | 500 belgigacha | |
| `website` | bo'sh | Botlarga qarshi yashirin maydon. Bo'sh yuboring yoki umuman yubormang |

**Manzil tanlash.** Checkout'da mijozning saqlangan manzillarini (`GET /customer/me` → `addresses`) ro'yxat qilib ko'rsating va `address_id` yuboring. «Yangi manzil» tanlansa — yozma manzil va xaritadan nuqta (`address`, `lat`, `lng`), yonida «Manzilni saqlash» belgisi: belgilansa, buyurtmadan oldin `POST /customer/addresses` bilan saqlang.

**Xaritadan joy tanlash.** Yangi manzilda yozma manzildan tashqari `lat`/`lng` majburiy. Formaga xarita qo'shing (Yandex Maps yoki Leaflet): mijoz nuqtani qo'yadi yoki «Mening joylashuvim» tugmasi bilan `navigator.geolocation` dan oladi. Kafedan 20 km dan uzoq nuqta rad etiladi (400).

**To'lov usullari.** Sahifa ochilganda `GET /payments/methods` so'rang:

```json
{ "cash": true, "card_on_delivery": true, "payme": false, "click": false }
```

Faqat `true` bo'lganlarini ko'rsating. Payme va Click hozircha `false` — kalitlar ulanganda backend o'zi `true` qaytaradi, frontendni qayta chiqarish shart emas.

**Javob:**

```json
{
  "message": "Order created",
  "order": {
    "id": 152,
    "track_token": "5302fdfbbf90c6c93d9761948eb094e09c530cfe52be2860",
    "type": "delivery",
    "status": "pending",
    "status_label": "Kutilmoqda",
    "items": [{ "menu_id": 36, "name": "Капучино", "price": 21000, "quantity": 2, "sum": 42000 }],
    "items_total": 42000,
    "delivery_fee": 10000,
    "total": 52000,
    "address": "...", "lat": 40.495, "lng": 68.79,
    "scheduled_at": null,
    "comment": "...",
    "payment_method": "cash",
    "payment_status": "unpaid",
    "pay_url": null,
    "can_cancel": true,
    "courier": null,
    "cancel_reason": null,
    "createdAt": "2026-12-16T09:51:28.437Z"
  }
}
```

Buyurtma yaratilgach:

1. Savatni (`mondi-cart`) tozalang.
2. `pay_url` bo'sh bo'lmasa (Payme/Click tanlangan) — mijozni shu manzilga yo'naltiring. To'lovdan keyin u `/{til}/order/{track_token}` sahifasiga qaytadi.
3. Aks holda `/{til}/order/{track_token}` sahifasiga o'tkazing.

**E'tibor bering:**

- Jami summani savatdagi narxlardan emas, javobdagi `total` dan ko'rsating: narx o'zgargan yoki yetkazish narxi qo'shilgan bo'lishi mumkin.
- Menyudagi taomda yangi `is_available` maydoni bor. `false` bo'lsa «Savatga» tugmasini o'chirib, «Hozircha yo'q» deb yozing.
- Mijozda 3 ta tugallanmagan buyurtma bo'lsa, yangisi qabul qilinmaydi (429).
- Kafe yopiq paytda «hozir» buyurtma qabul qilinmaydi (400) — «Belgilangan vaqtga» variantini taklif qiling.
- 401 — sessiya yopilgan: kirish oynasini oching, forma ma'lumotlari va savatni saqlab qoling, kirgach buyurtmani qayta yuboring.
- Buyurtma yaratilishi bilan mijozning Telegramiga «Buyurtma №… qabul qilindi» xabari boradi — begona odam uning nomidan buyurtma bersa, mijoz darhol biladi.

## A3. Buyurtmani kuzatish sahifasi

Yangi sahifa: `/{til}/order/{track_token}`.

`GET /orders/track/{track_token}` — **tokensiz** ishlaydi, javob yuqoridagi `order` bilan bir xil. Shuning uchun mijoz havolani saqlab, keyinroq ham ocha oladi.

- Har 10–15 soniyada qayta so'rang (holat `delivered` yoki `cancelled` bo'lguncha).
- Holatlar yo'li — `delivery`: `pending → preparing → ready → on_the_way → delivered`. `pickup` va `dine_in`: `pending → preparing → ready → delivered`. Istalgan bosqichda `cancelled` (sababi `cancel_reason` da).
- Tayyor o'zbekcha matn `status_label` da; ruscha uchun `status` bo'yicha o'zingiz tarjima qiling.
- `status = on_the_way` bo'lganda `courier: { name, phone }` keladi — kuryer ismi va qo'ng'iroq tugmasini ko'rsating.
- `pay_url` bo'sh bo'lmasa — «To'lash» tugmasi. `payment_status = paid` — «To'landi».

Holat o'zgarishi haqida mijozga Telegram bot ham xabar yuboradi.

## A4. Mening buyurtmalarim

Kirgan mijoz uchun (customer_token):

- `GET /orders/my` — oxirgi 50 ta buyurtma (massiv, `order` ko'rinishida).
- `GET /orders/my/{id}` — bitta buyurtma.
- `POST /orders/my/{id}/cancel` — tanasi `{}` yoki `{ "reason": "..." }`. Faqat `can_cancel: true` bo'lganda (kutilmoqda va to'lanmagan).

Har bir buyurtmada «Qayta buyurtma» tugmasi bo'lsin: o'sha taomlarni savatga qo'shadi (`is_available: false` bo'lganlarini tashlab, mijozga aytib).

## A5. Stol band qilish

`POST /reservations` (customer_token)

```json
{
  "reserved_at": "2026-12-20T19:00:00+05:00",
  "guests": 4,
  "comment": "Deraza yonidagi stol, tug'ilgan kun",
  "items": [{ "menu_id": 36, "quantity": 2 }],
  "website": ""
}
```

- `reserved_at` — 30 daqiqalik oraliqda (19:00, 19:30), ish vaqti ichida (07:00–00:00), kamida 30 daqiqa keyin, ko'pi bilan 30 kun oldinga.
- `full_name` ixtiyoriy — yuborilmasa profildagi ism olinadi.
- `guests` — 1 dan 50 gacha.
- `items` ixtiyoriy: berilsa taomlar oldindan buyurtma qilinadi (kafeda, shu vaqtga, to'lov joyida) va javobda `order_id` keladi.

Javob: `{ "message": "Reservation created", "reservation": { "id", "status": "pending", "reserved_at", "guests", "comment", "table_label", "order_id", ... } }`.

Bron holatlari: `pending` (kutilmoqda) → `confirmed` (tasdiqlandi) → `completed` (mehmon keldi); `cancelled`, `no_show`.

- `GET /reservations/my` — mening bronlarim.
- `POST /reservations/my/{id}/cancel` — bekor qilish.

Hozirgi bron formasidagi «Ism» va «Telefon» maydonlari o'rniga: mijoz kirmagan bo'lsa — «Band qilish» bosilganda kirish oynasi; kirgan bo'lsa — ism va telefon profildan olinadi (telefonni o'zgartirib bo'lmaydi, bron mijoz raqamiga yoziladi).

## A6. Profil

Yangi sahifa: `/{til}/profile` (kirgan mijoz uchun). Bo'limlar: «Ma'lumotlarim», «Manzillarim», «Buyurtmalarim» (A4), «Bronlarim» (A5), «Qurilmalar», «Chiqish».

### Ma'lumotlarim

`GET /customer/me`

```json
{
  "id": 12,
  "phone": "+998901234567",
  "full_name": "Ali Valiyev",
  "phone_verified": true,
  "telegram_username": "ali_v",
  "addresses": [
    { "id": 3, "title": "Uy", "address": "Guliston sh., 4-mikrorayon, 12-uy", "lat": 40.495, "lng": 68.79 }
  ],
  "created_at": "2026-12-18T11:43:43.685Z"
}
```

- `PUT /customer/me` — `{ "full_name": "Ali Valiyev" }` (2–150 belgi). Javob — yangilangan profil.
- Telefonni o'zgartirib bo'lmaydi: boshqa raqam — boshqa akkaunt (chiqib, yangi raqam bilan kiriladi).

### Manzillarim (ko'pi bilan 10 ta)

| So'rov | Tanasi |
|---|---|
| `POST /customer/addresses` | `{ "title": "Uy", "address": "...", "lat": 40.495, "lng": 68.79 }` |
| `PUT /customer/addresses/{id}` | xuddi shunday (hamma maydon) |
| `DELETE /customer/addresses/{id}` | — |

`title` 1–50 belgi («Uy», «Ish», «Onam»), `address` 5–500 belgi. Tahrirlashda ham xaritadan nuqta tanlanadi.

### Qurilmalar va chiqish

- `GET /customer/sessions` → `[{ "id", "user_agent", "last_used_at", "created_at", "current" }]`. Joriy qurilmani `current: true` bilan belgilang. `user_agent` dan brauzer va tizim nomini qisqa ko'rsating («Chrome, Android»).
- `DELETE /customer/sessions/{id}` — boshqa qurilmani chiqarish.
- `POST /customer/logout` — `{}` shu qurilmadan chiqish; `{ "all": true }` — **barcha qurilmalardan chiqish** (telefon yo'qolsa yoki begona buyurtma ko'rilsa). Ikkala holda ham tokenni `localStorage` dan o'chiring.

### Sayt shapkasi

- Kirmagan: «Kirish» tugmasi.
- Kirgan: mijoz ismi (yoki telefon) va profilga havola.

---

# B. Xodimlar paneli

## B1. Login va rollar

`POST /admin/login`

```json
{ "phone": "+998901234567", "password": "..." }
```

Login endi **telefon raqam**. Javobdan `tokens.access_token` ni saqlang va `admin.role` bo'yicha menyuni ko'rsating.

| Rol | Ko'radigan bo'limlar |
|---|---|
| `SUPER_ADMIN` | Hammasi |
| `ADMIN` | Menyu, kategoriya, fon, xodimlar (ofitsiantlar), izohlar, buyurtmalar, bronlar, mijozlar, hisobot, foydalanuvchilar (faqat operator va kuryer) |
| `OPERATOR` | Buyurtmalar, bronlar, mijozlar ro'yxati |
| `COURIER` | Faqat kuryer ekrani |

Ruxsat backendda tekshiriladi; panelda faqat keraksiz bo'limlarni yashirasiz.

- `GET /admin/me` — joriy xodim (sahifa yangilanganda rolni shu yerdan oling).
- `POST /admin/logout` — chiqish.
- 5 marta noto'g'ri parol — akkaunt 15 daqiqaga bloklanadi (429).
- 401 kelsa — tokenni o'chirib, login sahifasiga o'tkazing.

## B2. Foydalanuvchilar (SUPER_ADMIN va ADMIN)

| So'rov | Izoh |
|---|---|
| `GET /admin` | SUPER_ADMIN hammani, ADMIN o'zini hamda operator va kuryerlarni ko'radi |
| `POST /admin` | `{ "name", "phone", "password", "role" }` |
| `PUT /admin/{id}` | `{ "name"?, "phone"?, "password"?, "is_active"?, "current_password"? }` |
| `DELETE /admin/{id}` | |

- `role`: SUPER_ADMIN istalganini (`SUPER_ADMIN`, `ADMIN`, `OPERATOR`, `COURIER`) yaratadi; ADMIN faqat `OPERATOR` va `COURIER` ni.
- Parol: kamida 8 belgi, harf va raqam.
- **Login yoki parolni o'zgartirishda `current_password` majburiy** — bu so'rov yuborayotgan xodimning o'z joriy paroli (boshqa xodimning parolini tiklayotgan bo'lsa ham). Formaga «Joriy parolingiz» maydonini qo'shing.
- `is_active: false` — xodimni o'chirmasdan bloklash (kuryer ishdan ketganda tarixi saqlanadi).
- Asosiy super adminning logini va paroli serverda saqlanadi, panel orqali o'zgarmaydi (400 qaytadi).

## B3. Operator ekrani — buyurtmalar

- `GET /staff/orders/active` — tugallanmagan barcha buyurtmalar. Sahifa ochilganda bir marta yuklang, keyin **socket hodisalari** bo'yicha yangilang (B8). Zaxira sifatida 60 soniyada bir marta qayta so'rang.
- `GET /staff/orders?status=pending,preparing&type=delivery&source=site&from=2026-12-01&to=2026-12-31&phone=9012&page=1` — arxiv, sahifada 20 ta. Barcha filtrlar ixtiyoriy.
- `GET /staff/orders/{id}` — to'liq ma'lumot: `items`, `history` (kim, qachon, qaysi holatga), `courier`, `allowed_statuses`.

Tavsiya: kanban ko'rinishi — ustunlar «Kutilmoqda», «Tayyorlanmoqda», «Tayyor», «Yo'lda».

**Holatni o'zgartirish:** `PATCH /staff/orders/{id}/status`

```json
{ "status": "preparing", "note": "ixtiyoriy izoh yoki bekor qilish sababi" }
```

Tugmalarni `allowed_statuses` bo'yicha chizing — ruxsat etilmagan o'tishga backend 400 qaytaradi. Bekor qilishda sabab so'rang (`note`).

**Boshqa o'zgarishlar:** `PATCH /staff/orders/{id}`

```json
{ "delivery_fee": 15000, "courier_id": 4, "payment_method": "cash" }
```

- `delivery_fee` — faqat to'lanmagan yetkazib berish buyurtmasida. `total` qayta hisoblanadi.
- `courier_id` — kuryerni biriktirish; `null` — olib tashlash. Ro'yxat: `GET /admin/couriers`.
- `payment_method` — onlayn to'lov amalga oshmasa naqdga o'tkazish (`cash` yoki `card_on_delivery`).

**Onlayn to'lov:** `payme`/`click` buyurtmasi `payment_status = paid` bo'lmaguncha «Tayyorlanmoqda» ga o'tmaydi. Kartochkada «To'lov kutilmoqda» belgisini ko'rsating.

`payment_status` qiymatlari: `unpaid`, `paid`, `refund_required` (to'langan buyurtma bekor qilindi — pulni Payme/Click kabinetidan qaytarish kerak; qizil belgi bilan ko'rsating), `refunded`.

`source` qiymatlari: `site` (sayt) va `tez_yetkaz` (hamkor). Hamkor buyurtmasini alohida belgi bilan ajrating: uni hamkorning o'z kuryeri olib ketadi, bizning kuryerlarga ko'rinmaydi.

**Hisobot** (ADMIN, SUPER_ADMIN): `GET /staff/orders/stats?from=...&to=...` → buyurtmalar soni, yetkazilganlar, tushum, bekor qilinganlar va `breakdown`.

## B4. Bronlar (OPERATOR, ADMIN, SUPER_ADMIN)

- `GET /reservations?status=pending,confirmed&from=...&to=...&page=1`
- `PATCH /reservations/{id}` — `{ "status"?: "confirmed", "table_label"?: "5-stol", "staff_note"?: "..." }`

Tasdiqlansa yoki bekor qilinsa, mijozga Telegram orqali xabar boradi.

## B5. Mijozlar

- `GET /customer?q=9012&page=1` — telefon yoki ism bo'yicha qidiruv (OPERATOR va yuqori).
- `PUT /customer/{id}/block` — `{ "is_blocked": true, "reason": "soxta buyurtma" }` (ADMIN, SUPER_ADMIN). Bloklangan mijoz buyurtma bera olmaydi.

## B6. Kuryer ekrani (mobil uchun)

Kuryer telefonda ishlaydi — sodda, katta tugmali mobil sahifa kerak.

- `GET /courier/orders` → `{ "mine": [...], "available": [...] }`. Socket hodisasi kelganda yangilang (B8); zaxira sifatida 60 soniyada bir marta.
  - `mine` — kuryerga biriktirilgan faol buyurtmalar.
  - `available` — hali hech kim olmagan, tayyorlanayotgan yoki tayyor buyurtmalar.
- `POST /courier/orders/{id}/take` — bo'sh buyurtmani olish. Boshqa kuryer ulgurgan bo'lsa 409.
- `PATCH /courier/orders/{id}/status` — `{ "status": "on_the_way" }` yoki `{ "status": "delivered" }`.
- `GET /courier/orders/history` — yakunlangan oxirgi 50 ta.

Buyurtma kartochkasida: `customer_name`, `customer_phone` (qo'ng'iroq tugmasi), `address`, xaritada ochish tugmasi (`lat`/`lng` → `https://yandex.uz/maps/?rtext=~{lat},{lng}`), taomlar, `comment`.

**`to_collect`** — kuryer mijozdan olishi kerak bo'lgan summa. Onlayn to'langan buyurtmada `0`. Buni yirik qilib ko'rsating.

Tugmalar ketma-ketligi: «Oldim, yo'lga chiqdim» (`ready → on_the_way`) → «Yetkazdim» (`on_the_way → delivered`). Buyurtma hali tayyor bo'lmasa (`preparing`), yo'lga chiqish tugmasi o'chiq turadi.

## B7. Menyu — stop-list

Taom formasiga «Mavjud» belgisini qo'shing: `PUT /menu/{id}` da `is_available` (`true`/`false`). `false` bo'lsa taom saytda ko'rinadi, lekin buyurtma qilib bo'lmaydi.

---

## B8. Real-time: Socket.IO va ovoz

Buyurtma va bronlar endi socket orqali darhol keladi. Polling o'rniga socket ishlatiladi; polling faqat zaxira sifatida qoladi.

### Ulanish

Kutubxona: `socket.io-client` (4.x).

```ts
import { io } from 'socket.io-client';

const socket = io('https://dev.mondicafe.uz/staff', {
  auth: { token: accessToken },      // POST /admin/login dan olingan access_token ("Bearer" so'zisiz)
  transports: ['websocket', 'polling'],
});
```

| | |
|---|---|
| Manzil | `https://dev.mondicafe.uz`, namespace `/staff`, path `/socket.io` (standart) |
| Avtorizatsiya | `auth.token` — xodimning `access_token` i |
| Yo'nalish | Faqat serverdan panelga. Paneldan socket orqali hech narsa yuborilmaydi — barcha amallar REST orqali |
| Cheklov | Bitta xodimga ko'pi bilan 5 ta ochiq ulanish (6-chisi ochilsa eng eskisi uziladi) |

Server xodimni roli bo'yicha o'zi kerakli kanalga qo'shadi — panelda xona tanlash (`join`) yo'q.

### Tizim hodisalari

| Hodisa | Qachon | Nima qilish kerak |
|---|---|---|
| `ready` `{ id, role }` | Ulanish muvaffaqiyatli | Ro'yxatni REST orqali qayta yuklang (uzilish paytida o'tkazib yuborilgan o'zgarishlar uchun) |
| `connect_error` (`message: "unauthorized"`) | Token yo'q, eskirgan yoki bekor qilingan | Qayta ulanishni to'xtating, login sahifasiga o'tkazing |
| `session:expired` | Xodim chiqdi, paroli o'zgardi yoki bloklandi | Tokenni o'chirib, login sahifasiga o'tkazing |
| `disconnect` | Aloqa uzildi | Kutubxona o'zi qayta ulanadi; «Aloqa yo'q» belgisini ko'rsating |

Logout paytida `socket.disconnect()` chaqiring. Token yangilansa (qayta login), `socket.auth = { token }` qilib qayta ulaning.

### Operator, admin, super admin hodisalari

| Hodisa | Qachon |
|---|---|
| `order:new` | Operator ko'rishi kerak bo'lgan yangi buyurtma: naqd/karta buyurtma yaratildi, onlayn buyurtma **to'landi**, yoki hamkordan (Tez Yetkaz) keldi. **Ovozli signal shu hodisada** |
| `order:updated` | Buyurtma o'zgardi: holat, kuryer, yetkazish narxi, to'lov, bekor qilish |
| `reservation:new` | Yangi bron (ovozli signal) |
| `reservation:updated` | Bron holati o'zgardi |

Buyurtma hodisasining tanasi:

```json
{
  "id": 152,
  "status": "pending",
  "type": "delivery",
  "source": "site",
  "total": 52000,
  "payment_method": "cash",
  "payment_status": "unpaid",
  "courier_id": null,
  "customer_name": "Ali Valiyev",
  "scheduled_at": null,
  "reason": "created"
}
```

`reason` qiymatlari: `created`, `paid`, `awaiting_payment` (onlayn to'lov kutilmoqda — signalsiz), `status`, `assigned` (kuryer o'zgardi), `edited` (narx yoki to'lov usuli), `cancelled`.

Bron hodisasining tanasi: `{ "id", "status", "reserved_at", "guests", "customer_name" }`.

**Hodisa — bu signal, to'liq ma'lumot emas.** Unda telefon, manzil va taomlar yo'q. Hodisa kelganda:

- ro'yxat ekranida — `GET /staff/orders/active` ni qayta so'rang (yoki faqat shu kartochkani `GET /staff/orders/{id}` bilan yangilang);
- ochiq turgan buyurtma oynasi shu `id` bo'lsa — uni ham yangilang;
- bir vaqtda bir nechta hodisa kelsa, so'rovlarni birlashtiring (masalan 300 ms kutib, bitta so'rov yuboring).

### Kuryer hodisalari

| Hodisa | Tanasi | Qachon |
|---|---|---|
| `courier:order` | `{ "id", "status", "reason" }` | Kuryerning **o'z** buyurtmasi o'zgardi. `reason: "assigned"` — unga yangi buyurtma biriktirildi (ovozli signal); `"unassigned"` — buyurtma undan olindi; `"status"`, `"cancelled"` |
| `courier:available` | `{ "id", "status", "available" }` | Bo'sh buyurtmalar ro'yxati o'zgardi. `available: true` — yangi bo'sh buyurtma paydo bo'ldi (ovozli signal) |

Har ikkala hodisada `GET /courier/orders` ni qayta so'rang. Kuryerga boshqa kuryerlarning buyurtmalari haqida mijoz ma'lumoti yuborilmaydi.

### Ovoz

Brauzer foydalanuvchi sahifada biror narsa bosmaguncha ovoz chiqarishga ruxsat bermaydi. Shuning uchun:

1. Login tugmasi bosilganda (bu foydalanuvchi harakati) `AudioContext` ni yarating va `resume()` qiling — panelda bu funksiya allaqachon bor.
2. Sahifa yangilansa (F5), ovoz yana bloklanadi. `audioContext.state !== 'running'` bo'lsa, yuqorida ko'zga tashlanadigan **«Ovozni yoqish»** tugmasini ko'rsating; bosilganda `resume()` va sinov signali.
3. Ovozni qo'yish kerak bo'lgan hodisalar:

| Kim | Hodisa | Ovoz |
|---|---|---|
| Operator, admin, super admin | `order:new` | Yangi buyurtma signali |
| Operator, admin, super admin | `reservation:new` | Qisqaroq signal |
| Kuryer | `courier:order` (`reason: "assigned"`) | Yangi buyurtma signali |
| Kuryer | `courier:available` (`available: true`) | Qisqaroq signal |

`order:updated` da ovoz qo'ymang — aks holda har bir holat o'zgarishida jiringlaydi.

Tavsiyalar:

- Tasdiqlanmagan (`pending`) buyurtma turgan bo'lsa, signalni har 20–30 soniyada takrorlang — operator eshitmay qolmasin. Buyurtma qabul qilingach to'xtating.
- Sozlamalarda ovozni o'chirish/yoqish va balandlik; tanlovni `localStorage` da saqlang.
- Varaq (tab) fonda bo'lsa, sarlavhani o'zgartiring: `(2) Yangi buyurtma`. Ruxsat berilgan bo'lsa `Notification` ham ko'rsating.
- Telefon ekranini o'chirib qo'ygan kuryerda brauzer socketni uzadi — ekran yonganda `ready` hodisasida ro'yxat yangilanadi. Kuryerga buyurtma biriktirilganda Telegram orqali ham xabar yuborish kerak bo'lsa, ayting — backendga qo'shamiz.

### Zaxira (polling)

Socket ulanmagan paytda (`socket.connected === false`) eski usul bilan 10 soniyada bir marta so'rang. Socket ulangan bo'lsa 60 soniyada bir marta yetarli.

---

## Qabul qilish uchun tekshiruv ro'yxati

**Sayt**

- [ ] Yangi raqam: bot havolasi ochiladi, kontakt ulashilgach kod keladi, kirgach ism so'raladi.
- [ ] Tanish raqam: kod darhol Telegramga keladi.
- [ ] Kirgandan keyin ketma-ket bir nechta buyurtma va bron kod so'ramasdan beriladi; sahifa yopilib ochilsa ham tizimda qoladi.
- [ ] Sayt ochilganda `session/refresh` chaqiriladi; 401 da kirish oynasi ochiladi va savat saqlanadi.
- [ ] Profil: ism o'zgaradi, manzil qo'shiladi/o'zgaradi/o'chadi, checkout'da saqlangan manzil tanlanadi.
- [ ] «Barcha qurilmalardan chiqish» ishlaydi; boshqa brauzerda ham 401 keladi.
- [ ] Yetkazib berishda xaritadan nuqta tanlamasdan yuborib bo'lmaydi.
- [ ] `is_available: false` taomni savatga qo'shib bo'lmaydi.
- [ ] 429 da tugma o'chadi va sanoq ko'rsatiladi.
- [ ] Kuzatish sahifasi holatni o'zi yangilaydi; «yo'lda» bo'lganda kuryer ko'rinadi.
- [ ] Bron: 30 daqiqalik vaqt, tasdiqdan keyin yaratiladi, oldindan taom qo'shsa bo'ladi.

**Panel**

- [ ] Har bir rol faqat o'z bo'limlarini ko'radi; brauzerda manzilni qo'lda yozib kirganda ham ma'lumot chiqmaydi.
- [ ] Socket ulangan: yangi buyurtma sahifani yangilamasdan 1 soniya ichida paydo bo'ladi.
- [ ] Yangi buyurtmada ovozli signal; ovoz yoqilmagan bo'lsa «Ovozni yoqish» tugmasi ko'rinadi.
- [ ] Internet uzilib qayta ulanganda ro'yxat o'zi yangilanadi.
- [ ] Chiqishda (logout) socket uziladi.
- [ ] Holat tugmalari `allowed_statuses` bo'yicha.
- [ ] To'lanmagan onlayn buyurtmani tayyorlashga o'tkazib bo'lmaydi; naqdga o'tkazish ishlaydi.
- [ ] Kuryer faqat o'z buyurtmalarini va bo'shlarini ko'radi; `to_collect` to'g'ri.
- [ ] Parol yoki login o'zgartirishda joriy parol so'raladi.
