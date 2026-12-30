# Mondi Cafe — frontend uchun texnik topshiriq

Backend yangilandi: buyurtma, stol band qilish, mijoz profili (Telegram kodi bilan kirish), onlayn to'lov, xodimlar uchun 3 ta rol, real-time (Socket.IO). Bu hujjat frontendda nima qilish kerakligini va har bir so'rovning aniq ko'rinishini beradi.

- API manzili: `https://dev.mondicafe.uz/api`
- Swagger (lokal backend ishga tushirilganda): `http://localhost:3000/api/docs`
- Barcha summalar — butun so'mda. Barcha vaqtlar — ISO 8601 (UTC yoki `+05:00` bilan).

## 2026-12-28: haqiqatda necha kishi kelgani

- [x] Panel, «Bronlar» va zal rejasi: «Mehmon keldi» va «Mehmon o'tirdi» bosilganda «Necha kishi keldi?» so'raladi (B4, «Necha kishi keldi»).
- [x] Panel, «Kafega kelganlar»: kishi va stollar soni alohida, sanalmagan stollar «taxminiy» (B13).

## 2026-12-28: tashrif manbasi

- [x] Sayt: `POST /visits` ga `source`, `campaign`, `referrer` qo'shiladi (A9, «Qayerdan keldi»).
- [x] Panel, «Tashriflar»: «Qayerdan kelishadi» va reklama havolasi yasash (B11).
- [x] Panel: mijozlar hisoboti (B12) «Hisobot»dan «Mijozlar» bo'limiga ko'chdi.

## 2026-12-28: bron vaqti, Telegram orqali kirish, mijozlar hisoboti

- [ ] **Sayt (avval shu):** bron vaqtlari 07:00 dan ko'rinsin. Hozir oyna «Kechqurun» bo'limida ochiladi va mijoz faqat 17:00–23:00 ni ko'radi (A5, «Vaqtlar ro'yxati»).
- [ ] **Sayt:** «Telegram orqali kirish» tugmasi, kod yozmasdan bir bosishda (A1, «Telegram orqali kirish»).
  Serverda **yoqilgan** (`login_enabled: true`), shuning uchun tugma va `/auth/telegram` sahifasi bitta push'da chiqsin: faqat tugma chiqsa, mijoz Telegramdan qaytganda 404 ko'radi.
- [ ] Panel, «Hisobot»: «Mijozlar» bo'limi — kim, nima, qanday va qayerdan buyurtma qilgani (B12).
- [ ] Panel, «Hisobot»: «Kafega kelganlar» bo'limi — har kuni necha mehmon kelgani (B13).

## 2026-12-27: mijozning butun tarixi

- [ ] Panel, «Mijozlar»: mijoz oynasida faqat buyurtmalar emas, bronlar ham chiqsin (B5, «Mijoz tarixi»).

## 2026-12-26: taom chegirmasi

- [ ] **Sayt:** taomda yangi `final_price` maydoni bor, narx sifatida shuni ishlating va eski narxni ustidan chizib ko'rsating (A10).
- [ ] Panel: chegirma maydoni ostida yakuniy narx (B7, «Chegirma»).

Backend chegirmani endi buyurtma narxidan haqiqatan ayiradi. Sayt yangilanguncha kafe chegirma qo'ymaydi, aks holda saytdagi narx buyurtmadagidan baland ko'rinadi.

## 2026-12-26: sayt tashriflari

- [ ] **Sayt (avval shu):** harakatlarni `POST /visits` ga yuborish, tayyor kod A9 da. U yoqilmaguncha hisobot bo'sh turadi.
- [ ] Panel: «Tashriflar» sahifasi, ADMIN va SUPER_ADMIN (B11).

## 2026-12-26: kengaytirilgan statistika

- [ ] Panel, «Statistika»: hozirgi hisobot ostiga yangi bloklar — taqqoslash, kunlik grafik, top taomlar, tezlik, soatlar, mijozlar (B3, «Kengaytirilgan statistika»).
- [ ] «Excel yuklash» tugmasi: buyurtmalar va taomlar.

## 2026-12-25: favqulodda to'xtatish

- [ ] Panel: «Qabul qilish» bo'limi — yetkazib berish, olib ketish, kafe ichida va stol band qilish uchun 4 ta alohida yoqish-o'chirish tugmasi (B10).
- [ ] Sayt: to'xtatilgan xizmat o'chiq holda va sababi bilan ko'rinsin (A8).

## 2026-12-25: stolni kim band qilgani, izoh va baho

- [ ] Panel: bron kartochkasi va zal rejasida bron qayerdan kelgani va kim band qilgani ko'rinsin (B4, «Kim band qilgan»).
- [ ] Sayt: izoh va baho qoldirish (A7). Panel: baholar va ofitsiantlar bo'limi (B9). Backend tayyor, planshet ilovasidan baholar tushyapti, sayt va panelda hali yo'q.

## 2026-12-25: Tez Yetkaz API si ulandi

**Sayt:**

- [ ] Savatda manzil tanlangach `GET /orders/delivery-quote` bilan yetkazish narxini ko'rsating (A2).
- [ ] Yetkazib berishda to'lov usullarini shu javobdagi `payment_methods` dan oling: Tez Yetkaz ulangach «kuryerga karta» bo'lmaydi.
- [ ] Naqd, Payme va Click bo'yicha to'liq ketma-ketlik — yangi **A2.1** bo'limi.
- [ ] Payme va Click hozircha yoqilmagan: ularni o'chiq holda, **«Tez kunda»** yozuvi bilan ko'rsating (A2.1).
- [ ] Kuzatish sahifasida kuryer bosqichi — yangi `delivery` obyekti. `courier` endi `on_the_way` dan oldin ham kelishi mumkin (A3).

**Panel:**

- [ ] `dispatch.partner_status` va `eta_min` ni ko'rsating (B6).
- [ ] `queued` va `attempts: 0`, `next_attempt_at` kelajakda bo'lsa — «Soat 18:15 da yuboriladi» (belgilangan vaqtli buyurtma).
- [ ] Hisobot: taom tushumi, yetkazish puli, to'lov turlari va Tez Yetkaz bilan hisob alohida (B3, «Hisobot»).
- [ ] Yetkazish narxini tahrirlash: Tez Yetkaz ulangach 400 qaytadi, xabarini ko'rsating.

## 2026-12-25: operator stolni o'zi band qiladi

- [ ] Panel: zal rejasida stol bosilganda «Mehmon o'tirdi», «Bron qilish», «Bo'shatish» (B4).
- [ ] **Yangi holat `seated`** («Mehmon o'tiribdi»). Mehmon kelganda endi `completed` emas, `seated` yuboring. `completed` — mehmon ketdi, stol bo'shadi.
- [ ] Sayt: «Mening bronlarim» da `seated` — «Siz kafedasiz», bekor qilish tugmasi yo'q.

## 2026-12-25: o'z foni, o'yinchoqlar va menyu arxivi

- [ ] `background` va `toys` endi serverda saqlanadi: `GET /theme`, `GET /staff/theme`, `PUT /staff/theme`. Format `BACKEND_TZ_THEME` 5-bo'limidagidek, saytda o'zgartirish kerak emas.
- [ ] Panel: taom va kategoriyaga «Arxivlash» tugmasi va «Arxiv» ro'yxati (B7).

## 2026-12-22: super admin kirishi Telegram kod bilan

- [ ] Login sahifasida ikkinchi qadam — «Telegram kodi» oynasi (B1). Faqat `SUPER_ADMIN` uchun chiqadi, qolgan rollar avvalgidek parol bilan kiradi.

## 2026-12-21 dagi o'zgarishlar (avval shuni qiling)

Yetkazib berishni endi to'liq **Tez Yetkaz** bajaradi. Kafe faqat taom borligini tasdiqlaydi.

**Olib tashlang:**

- [ ] Kuryer ekrani va `COURIER` roli (login yo'naltirishi, foydalanuvchi yaratish formasi, rol nomlari). Backend `COURIER` ni qabul qilmaydi.
- [ ] `/courier/orders...` va `GET /admin/couriers` so'rovlari — ular endi yo'q.
- [ ] `PATCH /staff/orders/{id}` dagi `courier_id` va kuryer tanlash maydoni — yuborilsa 400 qaytadi.
- [ ] `courier:order`, `courier:available` socket hodisalari va ularning ovozi.
- [ ] `source = tez_yetkaz` belgisi va filtri: Tez Yetkaz bizga buyurtma yubormaydi, biz ularga yuboramiz.

**Qo'shing:**

- [ ] `pending` buyurtmada «Tasdiqlash» va «Rad etish» tugmalari (B3).
- [ ] Buyurtma kartochkasida Tez Yetkaz holati — `dispatch` obyekti va «Qayta yuborish» tugmasi (B6).
- [ ] `reason: "dispatch_failed"` va `"partner_cancelled"` da ogohlantirish va ovoz (B8).
- [ ] Panel pastidagi «Bosh admin» yozuvini «Super admin» ga almashtiring.
- [ ] Menyu yangilandi: kategoriya va taomlarni kodda qotirib qo'ymang, `GET /category` va `GET /menu` dan oling.
- [ ] Barcha taom va kategoriya ID lari o'zgardi. Sayt ochilganda savatdagi (`mondi-cart`) ID larni `GET /menu` bilan solishtirib, topilmaganini o'chiring; «Qayta buyurtma» da ham topilmagan taomni tashlab keting.

---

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

### Telegram orqali kirish (kod yozmasdan)

Mijoz tugmani bosadi, Telegram ochiladi, «Kirish» va «Ruxsat berish» ni bosadi va saytga kirgan holda qaytadi. Telefon ham, kod ham yozilmaydi.

Tugmani faqat `GET /customer/telegram` javobida `login_enabled: true` bo'lsa ko'rsating. Kirish oynasida u birinchi va eng katta tugma, ostida «yoki» va hozirgi telefon + kod usuli: kod usuli **qoladi** (Telegram ochilmasa kerak bo'ladi).

**1. Tugma bosilganda** `POST /customer/telegram/start` (tanasi bo'sh):

```json
{ "url": "https://oauth.telegram.org/auth?...", "state": "mjp...", "expires_in": 900 }
```

```ts
sessionStorage.setItem('mondi-tg-login', JSON.stringify({ state: r.state, back: location.pathname + location.search }))
location.assign(r.url) // yangi oyna emas, shu oynaning o'zi
```

Savat va forma yo'qolmasligi kerak: sahifa almashadi, shuning uchun ularni oldin saqlang.

**2. Yangi sahifa `/auth/telegram`** (til prefiksisiz, aynan shu manzil: u Telegramda ro'yxatdan o'tkaziladi, proxy uni `/uz/...` ga yo'naltirib yubormasin). Telegram mijozni `?code=...&state=...` bilan shu yerga qaytaradi:

1. `sessionStorage` dagi `state` manzildagi `state` ga **teng bo'lishi shart**. Teng bo'lmasa yoki yo'q bo'lsa so'rov yubormang, kirish oynasiga qaytaring (aks holda begona havola orqali mijozni boshqa akkauntga kiritib qo'yish mumkin).
2. `sessionStorage` yozuvini o'chiring va `history.replaceState` bilan manzildan `code` ni olib tashlang.
3. `POST /customer/telegram/finish` — `{ "code": "...", "state": "..." }`. Bir marta yuboring (React Strict Mode ikki marta chaqirmasin): kod bir martalik.
4. Javob `otp/verify` niki bilan bir xil, qo'shimcha `telegram_name` bor. `customer.full_name` `null` bo'lsa, ism maydonini `telegram_name` bilan to'ldirib qo'ying, mijoz o'zgartira oladi.
5. `back` sahifasiga qaytaring. `back` faqat `/` bilan boshlansin va `//` bilan boshlanmasin.

Manzilda `error` kelsa mijoz rad etgan: kirish oynasini oching. 400 va 503 da `message` ni ko'rsating va kod bilan kirishni taklif qiling.

### Sessiyani saqlab turish

- **Sayt ochilganda** token bo'lsa, `POST /customer/session/refresh` ni bir marta chaqiring (tanasi bo'sh). Javobdagi yangi `customer_token` ni saqlang — muddat yana 30 kunga suriladi. Kuniga bir martadan ko'p chaqirish shart emas.
- **Istalgan so'rovda 401** kelsa — tokenni o'chiring va «Qayta kiring» deb kirish oynasini oching. Bu sessiya muddati tugagan, mijoz boshqa qurilmadan hamma joydan chiqqan yoki raqam egasi almashgan degani.

### Yordamchi so'rovlar

- `GET /customer/telegram` → `{ "enabled": true, "bot_url": "...", "login_enabled": false }`. `enabled: false` bo'lsa tasdiqlash ishlamayapti — buyurtma tugmasi o'rniga telefon raqamini ko'rsating.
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

**Yetkazish narxi.** Manzil tanlangach (tokensiz ishlaydi):

`GET /orders/delivery-quote?lat=40.4897&lng=68.7842`

```json
{ "distance_km": 3.2, "delivery_fee": 15000, "eta_min": 31, "exact": true, "payment_methods": ["cash", "payme"] }
```

- `exact: false` — narx taxminiy, oldiga «taxminan» deb yozing. `distance_km` va `eta_min` `null` bo'lishi mumkin.
- `payment_methods` — yetkazib berishda faqat shu usullarni tanlasa bo'ladi (Payme va Click ro'yxatda bo'lmasa — «Tez kunda», A2.1). `pickup` va `dine_in` da avvalgidek `GET /payments/methods`.
- 400 — manzil hududdan tashqarida. Xaritani surganda emas, nuqta tanlangandan keyin so'rang: limit daqiqasiga 20 ta.

**To'lov usullari.** Sahifa ochilganda `GET /payments/methods` so'rang:

```json
{ "cash": true, "card_on_delivery": true, "payme": false, "click": false }
```

`true` bo'lganlarini tanlasa bo'ladi. `payme` va `click` `false` bo'lsa — «Tez kunda» (A2.1). Kalitlar ulanganda backend o'zi `true` qaytaradi, frontendni qayta chiqarish shart emas.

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
2. `pay_url` bo'sh bo'lmasa (Payme/Click tanlangan) — mijozni shu manzilga yo'naltiring (A2.1).
3. Aks holda `/{til}/order/{track_token}` sahifasiga o'tkazing.

**E'tibor bering:**

- Jami summani savatdagi narxlardan emas, javobdagi `total` dan ko'rsating: narx o'zgargan yoki yetkazish narxi qo'shilgan bo'lishi mumkin.
- Menyudagi taomda yangi `is_available` maydoni bor. `false` bo'lsa «Savatga» tugmasini o'chirib, «Hozircha yo'q» deb yozing.
- Mijozda 3 ta tugallanmagan buyurtma bo'lsa, yangisi qabul qilinmaydi (429).
- Kafe yopiq paytda «hozir» buyurtma qabul qilinmaydi (400) — «Belgilangan vaqtga» variantini taklif qiling.
- 401 — sessiya yopilgan: kirish oynasini oching, forma ma'lumotlari va savatni saqlab qoling, kirgach buyurtmani qayta yuboring.
- Buyurtma yaratilishi bilan mijozning Telegramiga «Buyurtma №… qabul qilindi» xabari boradi — begona odam uning nomidan buyurtma bersa, mijoz darhol biladi.

## A2.1. To'lov: naqd, karta, Payme, Click

Saytda karta raqami so'ralmaydi va to'lov formasi chizilmaydi. Payme va Click sahifasining tayyor havolasini backend beradi (`pay_url`). Havolani frontendda yig'mang, `merchant_id` yoki summani kodga yozmang.

**Qaysi usullar ko'rinadi:**

| Buyurtma turi | Ro'yxat qayerdan |
|---|---|
| `delivery` | `GET /orders/delivery-quote` → `payment_methods` |
| `pickup`, `dine_in` | `GET /payments/methods` → `true` bo'lganlari |

**«Tez kunda».** Payme va Click har doim ko'rinadi:

- Ro'yxatda bor (yoki `true`) — oddiy tugma, tanlasa bo'ladi.
- Ro'yxatda yo'q (yoki `false`) — kulrang, bosilmaydi (`disabled`), yonida «Tez kunda» (ruscha «Скоро»). `POST /orders` ga yuborilmaydi.
- Standart tanlov — «Naqd».
- «Tez kunda» ni kodga qotirib qo'ymang, faqat API javobiga qarab chiqaring: kalit serverga yozilgan kuni tugmalar o'zi ochiladi.

`card_on_delivery` ro'yxatda bo'lmasa, uni umuman ko'rsatmang («Tez kunda» emas).

| `payment_method` | Tugma matni | Pulni kim oladi |
|---|---|---|
| `cash` | «Naqd» | Kuryer (yetkazishda) yoki kassa |
| `card_on_delivery` | «Joyida karta bilan» | Kassa. Tez Yetkaz ulangach yetkazib berishda chiqmaydi |
| `payme` | «Payme» | Onlayn, oldindan |
| `click` | «Click» | Onlayn, oldindan |

### Naqd yoki joyida karta

1. `POST /orders`, `payment_method: "cash"` (yoki `"card_on_delivery"`).
2. Javobda `pay_url: null`. Mijozni darhol `/{til}/order/{track_token}` sahifasiga o'tkazing.
3. «To'lov: naqd, {total} so'm» deb ko'rsating. `payment_status` buyurtma yetkazilguncha `unpaid` bo'lib turadi — bu xato emas, «To'lanmagan» deb qizil yozmang.
4. `delivered` bo'lganda backend o'zi `paid` qiladi.

### Payme yoki Click

Ikkalasi bir xil ishlaydi, faqat `payment_method` farq qiladi.

1. `POST /orders`, `payment_method: "payme"` yoki `"click"`.
2. Javobda `pay_url` keladi. Savatni tozalab, shu oynaning o'zida o'ting: `window.location.href = order.pay_url`. Yangi oyna (`window.open`) ochmang — telefonlarda bloklanadi.
3. Mijoz Payme yoki Click sahifasida to'laydi va saytning `/uz/order/{track_token}` sahifasiga qaytadi. Qaytish har doim `/uz/` ga bo'ladi. Mijoz boshqa tilda bo'lgan bo'lsa, tilni saqlab qo'yib o'zingiz almashtiring.
4. **Qaytib kelgani to'ladi degani emas.** Faqat `GET /orders/track/{track_token}` dagi `payment_status` ga qarang. Tasdiq bir necha soniya kechikishi mumkin: birinchi 1 daqiqa har 3 soniyada so'rang va «To'lov tekshirilmoqda…» deb yozing, keyin odatdagidek 10–15 soniyada.

| Javob | Sahifada nima ko'rsatiladi |
|---|---|
| `status: pending`, `payment_status: unpaid`, `pay_url` bor | «To'lov kutilmoqda» + **«To'lash»** tugmasi (`pay_url`) + «Bekor qilish» (`can_cancel`) |
| `status: pending`, `payment_status: paid` | «To'landi ✅ Kafe buyurtmani tekshirmoqda». `pay_url` endi `null` |
| `status: cancelled`, `payment_status: unpaid` | «Bekor qilindi» + `cancel_reason` |
| `status: cancelled`, `payment_status: refund_required` | «Bekor qilindi. Pulingiz qaytariladi» + kafe telefoni |
| `status: cancelled`, `payment_status: refunded` | «Bekor qilindi. Pul qaytarildi» |

- Mijoz to'lamay sahifani yopsa, buyurtma `unpaid` bo'lib turadi. «Mening buyurtmalarim» da ham «To'lash» tugmasini ko'rsating.
- `pay_url` ni saqlab qo'ymang, har safar yangi javobdan oling.
- Mijoz to'lov usulini o'zi almashtira olmaydi: buyurtmani bekor qilib, qaytadan beradi yoki kafega qo'ng'iroq qiladi (operator naqdga o'tkazadi).
- To'langan buyurtmani mijoz bekor qila olmaydi (`can_cancel: false`) — kafega qo'ng'iroq qiladi.
- Kafe onlayn buyurtmani faqat to'lov kelgach tasdiqlay oladi.

**Sinash.** Payme va Click hozir `false`: maxfiy kalitlar hali serverga yozilmagan, shu holatda `POST /orders` 400 qaytaradi. Yuqoridagi holatlarni hozir yozib qo'ying: kalitlar yozilishi bilan «Tez kunda» o'zi yo'qoladi va tugmalar ishlaydi, frontendni qayta chiqarish shart emas.

## A3. Buyurtmani kuzatish sahifasi

Yangi sahifa: `/{til}/order/{track_token}`.

`GET /orders/track/{track_token}` — **tokensiz** ishlaydi, javob yuqoridagi `order` bilan bir xil. Shuning uchun mijoz havolani saqlab, keyinroq ham ocha oladi.

- Har 10–15 soniyada qayta so'rang (holat `delivered` yoki `cancelled` bo'lguncha).
- Holatlar yo'li — `delivery`: `pending → preparing → ready → on_the_way → delivered`. `pickup` va `dine_in`: `pending → preparing → ready → delivered`. Istalgan bosqichda `cancelled` (sababi `cancel_reason` da).
- Tayyor o'zbekcha matn `status_label` da; ruscha uchun `status` bo'yicha o'zingiz tarjima qiling.
- `pending` — «Kafe buyurtmani tekshirmoqda», `preparing` — «Tasdiqlandi, tayyorlanmoqda».
- `courier: { name, phone }` — kuryer biriktirilgach keladi (`preparing` yoki `ready` da ham). `courier` yoki `courier.phone` `null` bo'lishi mumkin — unda kuryer blokini yoki qo'ng'iroq tugmasini yashiring. Kuryer almashtirilsa yana `null` bo'ladi.
- `delivery` — kuryer bosqichi yoki `null`: `{ "status": "assigned", "label": "Kuryer restoranga yo'lda", "eta_min": 18 }`. `status`: `new` (kuryer kutilmoqda), `assigned`, `onway`, `delivered`, `cancelled`. `eta_min` `null` bo'lishi mumkin.
- Kuryer yo'lda almashtirilsa holat `on_the_way` dan `ready` ga qaytishi mumkin.
- Naqd buyurtmada yetkazish narxi tasdiqlashdan keyin aniqlashishi mumkin — `total` ni har safar javobdan oling.
- To'lov holatlari va «To'lash» tugmasi — A2.1 jadvali bo'yicha.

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

**Vaqtlar ro'yxati.** «Tong / Kunduzi / Kechqurun» bo'limlari olib tashlansin: 07:00 dan 23:00 gacha hamma vaqt bitta ro'yxatda, darhol ko'rinsin. O'tib ketgan vaqtlar o'chiq turadi. Boshida hech qaysi vaqt bo'limi yashirinmasin, tanlangan vaqt ko'rinadigan joyga surilsin. `components/fields.tsx`, `SlotPicker`:

```tsx
const slots = []
for (let m = FIRST_SLOT; m <= LAST_SLOT; m += 30) slots.push(m)
// <Segmented name="period" ... />, PERIODS, PERIOD_LABELS va period holati kerak emas
```

Bu komponent vaqtga buyurtma berishda ham ishlatiladi, u yerda ham shunday bo'lsin.

Javob: `{ "message": "Reservation created", "reservation": { "id", "status": "pending", "reserved_at", "guests", "comment", "table_label", "order_id", ... } }`.

Bron holatlari: `pending` (kutilmoqda) → `confirmed` (tasdiqlandi) → `seated` (mehmon o'tiribdi) → `completed` (mehmon ketdi); `cancelled`, `no_show`.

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

## A7. Izoh va baho

`POST /comments` — ochiq, token kerak emas:

```json
{ "target_type": "restaurant", "full_name": "Ali", "comment": "Juda mazali", "rating": 5 }
```

| Maydon | Qiymat |
|---|---|
| `target_type` | Kafe uchun doim `"restaurant"` |
| `rating` | 1 dan 5 gacha, majburiy (yulduzcha) |
| `comment` | 255 belgigacha, majburiy maydon; mijoz yozmasa bo'sh matn `""` yuboring |
| `full_name` | 100 belgigacha, ixtiyoriy. Mijoz kirgan bo'lsa ismini o'zingiz to'ldiring |

Qayerda: buyurtma «Yetkazildi / Topshirildi» bo'lganda kuzatish sahifasida **«Bizni baholang»** (5 yulduz va matn) va sayt pastida havola. Yuborilgach «Rahmat!» deb yozing va shu buyurtma uchun qayta so'ramang (`localStorage`). Izoh buyurtmaga bog'lanmaydi va saytda ommaga ko'rsatilmaydi — faqat panelda. 429 da biroz kutishni so'rang.

## A8. To'xtatilgan xizmatlar

Kafe favqulodda holatda (gaz, chiroq, oshxona band) istalgan xizmatni vaqtincha to'xtatadi. `GET /ordering` — ochiq, token kerak emas:

```json
{ "delivery": { "is_open": false, "reopen_at": "2026-12-25T18:00:00.000Z", "message_uz": "Kuryerlar band", "message_ru": "Курьеры заняты" },
  "pickup":   { "is_open": true, "reopen_at": null, "message_uz": null, "message_ru": null },
  "dine_in":  { "is_open": true, "reopen_at": null, "message_uz": null, "message_ru": null },
  "booking":  { "is_open": true, "reopen_at": null, "message_uz": null, "message_ru": null } }
```

- Savat, buyurtma va bron sahifasi ochilganda so'rang, sahifa ochiq turganda har 60 soniyada va oynaga qaytilganda yangilang. Javobni build paytida yoki uzoq muddat keshlamang.
- `is_open: false` bo'lgan buyurtma turi — kulrang, tanlab bo'lmaydi, ostida xabar. Xabar `null` bo'lsa: «Vaqtincha to'xtatilgan» / «Временно недоступно». `reopen_at` bo'lsa: «Soat 23:00 da ochiladi» (Toshkent vaqti).
- `delivery`, `pickup`, `dine_in` uchtasi ham yopiq bo'lsa — savatda «Hozir buyurtma qabul qilinmayapti», yuborish tugmasi o'chiq. Menyu ko'rinaveradi.
- `booking` yopiq bo'lsa — bron tugmasi o'chiq. Bron bilan birga olinadigan taomlar `dine_in` ga emas, `booking` ga bog'liq.
- Mijoz formani to'ldirayotganda yopilsa, `POST /orders` va `POST /reservations` **400**, `error: "OrderingClosed"` qaytaradi. `message` ni ko'rsating (o'zbekcha; ruscha sahifada `GET /ordering` dagi `message_ru`), savatni tozalamang, `GET /ordering` ni qayta so'rang.
- `GET /ordering` ishlamasa — hammasi ochiq deb hisoblang, yakuniy tekshiruv serverda.

## A9. Tashriflarni sanash

Faqat saytda. `/panel` sahifalarida **yubormang**. Telefon, ism, manzil va qidiruv matnini yubormang: backend bunday maydonlarni 400 bilan rad etadi.

`POST /visits` — tokensiz, javob **204** (bo'sh):

```json
{
  "visitor_id": "3f0c6c1e-7a57-4a52-9d0e-0b8a5a1f2c11",
  "session_id": "b1d9a2f4-55c3-4c0b-8a0e-6f1f7f0c9e22",
  "device": "mobile",
  "lang": "uz",
  "events": [ { "type": "page" }, { "type": "dish", "menu_id": 314 } ]
}
```

| `type` | Qachon | `menu_id` |
|---|---|---|
| `page` | Har bir sahifa ochilganda (taom sahifasi ham) | — |
| `dish` | Taom sahifasi (`/menu/[slug]`) ochilganda | majburiy |
| `cart` | Taom savatga **birinchi marta** qo'shilganda (soni oshirilganda emas) | majburiy |
| `checkout` | Buyurtma sahifasi savatda taom bor holda ochilganda | — |
| `order` | `POST /orders` muvaffaqiyatli javob berganda, to'lov sahifasiga o'tishdan **oldin** | — |

`device`: `mobile`, `tablet`, `desktop`. `lang`: `uz`, `ru`. Bitta so'rovda 1–20 ta harakat.

**Qayerdan keldi.** Uchta ixtiyoriy maydon, bitta tashrif davomida o'zgarmaydi:

| Maydon | Qiymat |
|---|---|
| `source` | Havoladagi `utm_source` |
| `campaign` | Havoladagi `utm_campaign` |
| `referrer` | `document.referrer` ning **faqat domeni**, masalan `l.instagram.com`. Yo'q bo'lsa `""` |

Manbani backend aniqlaydi: belgi → domen → ilova brauzeri (Instagram, Facebook, TikTok) → `direct`. Boshqa `utm_source` bilan kelish yangi tashrif boshlaydi. Havola namunasi: `https://mondicafe.uz/?utm_source=instagram&utm_campaign=yangi-yil`.

```ts
// lib/track.ts
import { API_URL } from './api'

type SiteEvent = { type: 'page' | 'checkout' | 'order' } | { type: 'dish' | 'cart'; menu_id: number }
const SESSION_MS = 30 * 60_000
const queue: SiteEvent[] = []
let timer: ReturnType<typeof setTimeout> | undefined

function ids() {
  let visitor = localStorage.getItem('mondi-visitor')
  if (!visitor) localStorage.setItem('mondi-visitor', (visitor = crypto.randomUUID()))
  const [old, at] = (localStorage.getItem('mondi-session') ?? '').split('|')
  const session = old && Date.now() - Number(at) < SESSION_MS ? old : crypto.randomUUID()
  localStorage.setItem('mondi-session', `${session}|${Date.now()}`)
  return { visitor_id: visitor, session_id: session }
}

function flush() {
  clearTimeout(timer)
  timer = undefined
  const events = queue.splice(0, 20)
  if (!events.length) return
  try {
    const w = Math.min(screen.width, screen.height)
    void fetch(`${API_URL}/visits`, {
      method: 'POST',
      keepalive: true, // sahifa yopilayotganda ham yetib boradi
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...ids(),
        device: w < 600 ? 'mobile' : matchMedia('(pointer: coarse)').matches ? 'tablet' : 'desktop',
        lang: document.documentElement.lang === 'ru' ? 'ru' : 'uz',
        events,
      }),
    }).catch(() => {})
  } catch {
    // localStorage yopiq: sanamaymiz, sayt ishlayveradi
  }
}

export function track(event: SiteEvent) {
  if (typeof window === 'undefined' || location.pathname.startsWith('/panel')) return
  queue.push(event)
  if (event.type === 'order' || queue.length >= 20) flush()
  else timer ??= setTimeout(flush, 3000)
}

if (typeof window !== 'undefined') addEventListener('pagehide', flush)
```

- Xatoni mijozga ko'rsatmang va qayta yubormang: sanoq saytning ishlashiga ta'sir qilmasligi kerak.
- `page` ni `usePathname()` o'zgarganda yuboring. React Strict Mode da ikki marta ketmasin (oxirgi yuborilgan yo'lni `useRef` da saqlang).
- Lokal ishlab chiqishda (`NODE_ENV !== 'production'`) yubormang, aks holda jonli hisobot buziladi.

## A10. Chegirmali narx

`GET /menu`, `GET /menu/{id}` va `GET /category/{id}` (`menu`) dagi har bir taomda:

```json
{ "id": 314, "price": "50000", "discount": "20", "final_price": 40000 }
```

| Maydon | Ma'nosi |
|---|---|
| `price` | Asl narx, matn |
| `discount` | Foiz, matn: `"20"`. `null`, `""` yoki `"0"` — chegirma yo'q |
| `final_price` | Mijoz to'laydigan narx, **son**. Chegirma bo'lmasa `price` ga teng. Narx noto'g'ri yozilgan bo'lsa `null` |

**Foizdan o'zingiz hisoblamang:** backend 100 so'mgacha pastga yaxlitlaydi, buyurtma ham shu `final_price` bilan hisoblanadi.

O'zgartiriladigan joylar:

1. `lib/menu.ts`, `normalize`: `price: r.final_price ?? (Number(r.price) || 0)` va yangi `oldPrice: Number(r.price) || 0`. `RawRecord` ga `final_price?: number | null` qo'shing.
2. `components/live.ts`: jonli narx ham `r.final_price ?? (Number(r.price) || 0)`. Savatdagi eski narxlar shu orqali yangilanadi.
3. `DishCard.tsx`, taom sahifasi va `home/Sections.tsx`: `oldPrice > price` bo'lsa, yangi narx yonida eskisi `<del>` ichida, kichikroq va kulrang. «Chegirma 20%» belgisi hozirgidek qoladi.

Savat, buyurtma formasi, bron va SEO `price` ni ishlatadi, 1 va 2 dan keyin ular o'zi to'g'ri bo'ladi. Buyurtma berilgandan keyin doim javobdagi summani ko'rsating.

---

# B. Xodimlar paneli

## B1. Login va rollar

`POST /admin/login`

```json
{ "phone": "+998901234567", "password": "..." }
```

Login endi **telefon raqam**. Javobdan `tokens.access_token` ni saqlang va `admin.role` bo'yicha menyuni ko'rsating.

### Super admin: Telegram kodi (ikkinchi qadam)

`SUPER_ADMIN` paroli to'g'ri bo'lsa ham `POST /admin/login` token **bermaydi**. Javobda `two_factor: true` keladi:

```json
{
  "message": "Telegram code required",
  "two_factor": true,
  "status": "code_sent",
  "login_token": "Qm9i…(43 belgi)",
  "phone": "+99891*****24",
  "expires_in": 300,
  "resend_in": 60,
  "bot_url": "https://t.me/<bot>?start=verify"
}
```

Javobda `two_factor: true` bo'lsa, kod oynasini oching (`login_token` ni faqat xotirada saqlang, localStorage'ga yozmang):

| `status` | Nima ko'rsatiladi |
|---|---|
| `code_sent` | «Kod Telegramga yuborildi ({phone})» + 5 xonali kod maydoni + «Qayta yuborish» tugmasi (`resend_in` soniyadan keyin faol) |
| `telegram_required` | Raqam hali botga ulanmagan: «Telegram botni oching va raqamingizni yuboring» + `bot_url` tugmasi. Kod botga o'zi keladi, kod maydonini ham ko'rsating |

Kodni yuborish — `POST /admin/login/verify`:

```json
{ "login_token": "…", "code": "12345" }
```

Javob oddiy login javobi bilan bir xil (`admin`, `tokens`, `background`, `category`, refresh cookie).

Qayta yuborish — `POST /admin/login/resend` `{ "login_token": "…" }` → yuqoridagi kabi javob (daqiqada 1 marta, aks holda 429 va `retry_after`).

Xatolar (`message` ni ko'rsating):

- 400 «Kod noto'g'ri. Yana N ta urinish qoldi.» — maydonni tozalang.
- 400 «Urinishlar tugadi…» yoki «Kirish muddati tugagan…» — parol qadamiga qaytaring.
- 400 «Kod hali yuborilmagan…» — botni ochishni eslating.
- 503 — Telegram bot ishlamayapti.

Kod 5 daqiqa, bitta kirish urinishi ko'pi bilan 15 daqiqa amal qiladi; 5 ta noto'g'ri kod — qaytadan parol bilan kirish kerak. Token yangilash (`/admin/refresh`) kod so'ramaydi.

| Rol | Ko'radigan bo'limlar |
|---|---|
| `SUPER_ADMIN` | Hammasi |
| `ADMIN` | Menyu, kategoriya, fon, xodimlar (ofitsiantlar), izohlar, buyurtmalar, bronlar, mijozlar, hisobot, foydalanuvchilar (faqat operator) |
| `OPERATOR` | Buyurtmalar, bronlar, mijozlar ro'yxati, qabul qilishni to'xtatish |

Ruxsat backendda tekshiriladi; panelda faqat keraksiz bo'limlarni yashirasiz.

- `GET /admin/me` — joriy xodim (sahifa yangilanganda rolni shu yerdan oling).
- `POST /admin/logout` — chiqish.
- 5 marta noto'g'ri parol — akkaunt 15 daqiqaga bloklanadi (429).
- 401 kelsa — tokenni o'chirib, login sahifasiga o'tkazing.

## B2. Foydalanuvchilar (SUPER_ADMIN va ADMIN)

| So'rov | Izoh |
|---|---|
| `GET /admin` | SUPER_ADMIN hammani, ADMIN o'zini hamda operatorlarni ko'radi |
| `POST /admin` | `{ "name", "phone", "password", "role" }` |
| `PUT /admin/{id}` | `{ "name"?, "phone"?, "password"?, "is_active"?, "current_password"? }` |
| `DELETE /admin/{id}` | |

- `role`: SUPER_ADMIN istalganini (`SUPER_ADMIN`, `ADMIN`, `OPERATOR`) yaratadi; ADMIN faqat `OPERATOR` ni.
- Eski kuryer akkauntlari bloklangan (`is_active: false`). Super admin ro'yxatda `role: "COURIER"` ni ko'rishi mumkin — «Kuryer (eski)» deb ko'rsating, o'chirsa bo'ladi.
- Parol: kamida 8 belgi, harf va raqam.
- **Login yoki parolni o'zgartirishda `current_password` majburiy** — bu so'rov yuborayotgan xodimning o'z joriy paroli (boshqa xodimning parolini tiklayotgan bo'lsa ham). Formaga «Joriy parolingiz» maydonini qo'shing.
- `is_active: false` — xodimni o'chirmasdan bloklash (ishdan ketganda tarixi saqlanadi).
- Asosiy super adminning logini va paroli serverda saqlanadi, panel orqali o'zgarmaydi (400 qaytadi).

## B3. Operator ekrani — buyurtmalar

- `GET /staff/orders/active` — tugallanmagan barcha buyurtmalar. Sahifa ochilganda bir marta yuklang, keyin **socket hodisalari** bo'yicha yangilang (B8). Zaxira sifatida 60 soniyada bir marta qayta so'rang.
- `GET /staff/orders?status=pending,preparing&type=delivery&from=2026-12-01&to=2026-12-31&phone=9012&page=1` — arxiv, sahifada 20 ta. Barcha filtrlar ixtiyoriy.
- `GET /staff/orders/{id}` — to'liq ma'lumot: `items`, `history` (kim, qachon, qaysi holatga), `dispatch` (Tez Yetkaz, B6), `allowed_statuses`.

**Tasdiqlash.** Yangi buyurtma `pending` da turadi. Operator taomlar bor-yo'qligini tekshiradi:

- «Tasdiqlash» → `{ "status": "preparing" }`. Yetkazib berish buyurtmasi shu zahoti Tez Yetkazga avtomatik ketadi — alohida so'rov kerak emas.
- «Rad etish» → `{ "status": "cancelled", "note": "Salat tugagan" }`. Sabab mijozga ko'rinadi, shuning uchun majburiy qilib so'rang.

Yetkazib berishda `on_the_way` va `delivered` ni Tez Yetkaz o'zi yuboradi. `ready` ni ular yubormaydi, uni operator qo'yadi (ixtiyoriy). Operator tugmalari ham ishlayveradi — ular holat yubormay qolsa qo'lda o'tkazish uchun; bu tugmalarni ikkinchi darajali qilib ko'rsating. `pickup` va `dine_in` da holatni avvalgidek operator o'zgartiradi.

Tavsiya: kanban ko'rinishi — ustunlar «Kutilmoqda», «Tayyorlanmoqda», «Tayyor», «Yo'lda».

**Holatni o'zgartirish:** `PATCH /staff/orders/{id}/status`

```json
{ "status": "preparing", "note": "ixtiyoriy izoh yoki bekor qilish sababi" }
```

Tugmalarni `allowed_statuses` bo'yicha chizing — ruxsat etilmagan o'tishga backend 400 qaytaradi. Bekor qilishda sabab so'rang (`note`).

**Boshqa o'zgarishlar:** `PATCH /staff/orders/{id}`

```json
{ "delivery_fee": 15000, "payment_method": "cash" }
```

- `delivery_fee` — faqat to'lanmagan yetkazib berish buyurtmasida. `total` qayta hisoblanadi. Tez Yetkaz ulangach narxni ular belgilaydi — 400.
- `payment_method` — onlayn to'lov amalga oshmasa naqdga o'tkazish (`cash` yoki `card_on_delivery`; Tez Yetkaz ulangach yetkazib berishda faqat `cash`).
- Yetkazib berish buyurtmasida ikkalasini ham **tasdiqlashdan oldin** o'zgartiring: Tez Yetkazga ketgan buyurtmada 400 qaytadi.

**Onlayn to'lov:** `payme`/`click` buyurtmasi `payment_status = paid` bo'lmaguncha «Tayyorlanmoqda» ga o'tmaydi. Kartochkada «To'lov kutilmoqda» belgisini ko'rsating. Pul kelganda buyurtma `order:new` (`reason: "paid"`) hodisasi bilan keladi — ovoz shu paytda. Mijoz to'lay olmasa: «Naqdga o'tkazish» tugmasi → `PATCH /staff/orders/{id}` `{ "payment_method": "cash" }`.

`payment_status` qiymatlari: `unpaid`, `paid`, `refund_required` (to'langan buyurtma bekor qilindi — pulni Payme/Click kabinetidan qaytarish kerak; qizil belgi bilan ko'rsating), `refunded`.

**Hisobot** (ADMIN, SUPER_ADMIN): `GET /staff/orders/stats?from=...&to=...`. Sanalar Toshkent bo'yicha `YYYY-MM-DD`, ikkalasi ham kiradi; buyurtma **berilgan** kun olinadi. Berilmasa — oxirgi 30 kun.

```json
{
  "orders_total": 13,
  "delivered_count": 9,
  "cancelled_count": 3,
  "revenue": 442000,
  "items_revenue": 365000,
  "delivery_fees": 77000,
  "payments": [
    { "method": "cash", "count": 5, "items_revenue": 173000, "delivery_fees": 31000, "total": 204000, "held_by_courier": 160000 },
    { "method": "payme", "count": 2, "items_revenue": 122000, "delivery_fees": 10000, "total": 132000, "held_by_courier": 0 }
  ],
  "tez_yetkaz": {
    "cash": { "count": 2, "items_revenue": 135000, "delivery_fees": 25000, "total": 160000 },
    "prepaid": { "count": 2, "items_revenue": 140000, "delivery_fees": 46000, "total": 186000 },
    "they_owe": 135000,
    "we_owe": 46000,
    "balance": 89000
  },
  "refund_required": { "count": 1, "total": 70000 },
  "breakdown": []
}
```

Pul summalariga faqat **yetkazilgan** buyurtmalar kiradi (`refund_required` dan tashqari).

| Maydon | Ekranda |
|---|---|
| `items_revenue` | **«Taom tushumi»** — asosiy raqam, eng katta qilib |
| `delivery_fees` | «Yetkazish puli» |
| `revenue` | «Jami» = taom + yetkazish. Kafe tushumi deb ko'rsatmang |
| `payments` | Jadval: Naqd, Karta (joyida), Payme, Click. To'rttasi ham doim keladi, `count: 0` bo'lsa ham |
| `held_by_courier` | Naqd qatorida: «shundan kuryerda». Kassadagi naqd = `total − held_by_courier` |
| `tez_yetkaz.they_owe` | «Tez Yetkaz bizga beradi»: naqd buyurtmalarning taom puli |
| `tez_yetkaz.we_owe` | «Biz Tez Yetkazga beramiz»: oldindan to'langan buyurtmalarning yetkazish puli |
| `tez_yetkaz.balance` | Musbat — «Tez Yetkaz kafega beradi», manfiy — «Kafe Tez Yetkazga beradi» |
| `refund_required` | «Qaytarilishi kerak»: to'langan, lekin bekor qilingan. 0 dan katta bo'lsa qizil |

Tez Yetkaz bloki ostiga yozing: «Komissiya hisobga olinmagan».

### Kengaytirilgan statistika (ADMIN, SUPER_ADMIN)

`GET /staff/orders/analytics?from=2026-12-01&to=2026-12-26&type=delivery`

Sanalar yuqoridagi hisobot bilan bir xil ishlaydi. `type` ixtiyoriy: `delivery`, `pickup`, `dine_in`. Davr 1 yildan oshsa yoki sana noto'g'ri bo'lsa — 400. `/stats` o'zgarmagan, pul hisobi (to'lov turlari, Tez Yetkaz) o'sha yerdan olinadi.

```json
{
  "from": "2026-11-30T19:00:00.000Z",
  "to": "2026-12-26T19:00:00.000Z",
  "type": null,
  "summary": { "orders_total": 5, "delivered_count": 4, "cancelled_count": 1, "items_revenue": 138000, "average_check": 34500 },
  "previous": { "orders_total": 1, "delivered_count": 1, "cancelled_count": 0, "items_revenue": 30000, "average_check": 30000 },
  "daily": [ { "date": "2026-12-01", "orders": 2, "delivered": 2, "cancelled": 0, "items_revenue": 105000 } ],
  "hours": [ { "hour": 0, "orders": 1 } ],
  "weekdays": [ { "weekday": 1, "orders": 0 } ],
  "top_dishes": [ { "menu_id": 12, "name": "Osh", "quantity": 3, "orders": 2, "revenue": 100000 } ],
  "speed": [ { "stage": "accept", "count": 3, "median_min": 4, "avg_min": 5.3, "norm_min": 5, "late_count": 1 } ],
  "customers": { "total": 3, "new": 1, "returning": 2 }
}
```

| Maydon | Ekranda |
|---|---|
| `summary.average_check` | «O'rtacha chek»: yetkazish pulisiz, faqat yetkazilgan buyurtmalar |
| `previous` | Xuddi shu uzunlikdagi oldingi davr. Har raqam yonida ↑/↓ foiz. Oldingisi 0 bo'lsa foiz ko'rsatmang |
| `daily` | Grafik: ustun — `items_revenue`, ustiga bosilganda buyurtmalar soni. Buyurtmasiz kunlar ham keladi |
| `hours`, `weekdays` | «Qachon ko'p buyurtma tushadi». Doim 24 va 7 ta qator, `weekday`: 1 — dushanba, 7 — yakshanba |
| `top_dishes` | Jadval, 20 tagacha, soni bo'yicha tartiblangan. `menu_id` `null` bo'lishi yoki hozirgi menyuda topilmasligi mumkin (taom o'chirilgan): `name` ni rasmsiz ko'rsating |
| `speed` | «Buyurtma tezligi», pastdagi jadval |
| `customers` | «Yangi» va «Qaytgan» mijozlar |

`speed` da doim 6 ta bosqich shu tartibda keladi:

| `stage` | Nomi |
|---|---|
| `accept` | Qabul qilish (tasdiqlashgacha) |
| `prepare` | Tayyorlash |
| `courier_wait` | Kuryerni kutish |
| `delivery` | Yetkazish |
| `pickup_wait` | Mijoz olib ketishini kutish |
| `full` | Boshidan oxirigacha |

Asosiy raqam — `median_min` («Odatda 4 daqiqa»): bitta unutilgan buyurtma `avg_min` ni buzib yuboradi. `count: 0` bo'lsa `median_min` — `null`, «—» ko'rsating. `norm_min` bor bosqichlarda «Me'yor 5 daq, kechikkan: 1 ta»; `late_count > 0` bo'lsa sariq. Oldindan vaqt belgilangan buyurtmalar tezlikka kirmaydi.

**Excel yuklash:** `GET /staff/orders/export?kind=orders&from=...&to=...&type=...`. `kind`: `orders` (buyurtmalar) yoki `dishes` (hamma taomlar soni va tushumi). Token kerak, shuning uchun oddiy havola ishlamaydi:

```ts
const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
if (!res.ok) throw new Error()
const a = document.createElement('a')
a.href = URL.createObjectURL(await res.blob())
a.download = `mondi-buyurtmalar-${from}_${to}.csv`
a.click()
URL.revokeObjectURL(a.href)
```

`res.text()` ishlatmang: fayl boshidagi belgi yo'qoladi va Excel kirill harflarini buzadi. Faylda mijoz ismi, telefoni va manzili yo'q.

## B4. Bronlar (OPERATOR, ADMIN, SUPER_ADMIN)

- `GET /reservations?status=pending,confirmed&from=...&to=...&page=1&limit=100` — `limit` 1 dan 100 gacha, yuborilmasa 20
- `PATCH /reservations/{id}` — `{ "status"?: "confirmed", "table_id"?: 14, "table_label"?: "5-stol", "staff_note"?: "...", "force"?: true }`
- `POST /reservations/staff` — operator stolni o'zi band qiladi

### Stolni qo'lda band qilish

Zal rejasida (`GET /staff/halls`) stol bosilganda oyna oching.

**«Mehmon o'tirdi»** (kafega kelib o'tirgan mehmon) — necha kishi kelgani so'raladi:

```json
{ "table_id": 14, "guests": 2 }
```

Stol darhol band (`seated`) bo'ladi va operator bo'shatmaguncha saytda yaqin 2 soatga bron qilib bo'lmaydi. Kechki, masalan 4 soatdan keyingi vaqt ochiq qoladi.

**«Bron qilish»** (telefon orqali) — `reserved_at` bilan, bron darhol `confirmed`:

```json
{ "table_id": 14, "reserved_at": "2026-12-26T19:00:00+05:00", "guests": 4, "full_name": "Ali", "phone": "+998901234567", "staff_note": "Deraza yonida" }
```

Faqat `table_id` majburiy. `guests` yuborilmasa stol o'rinlari soni, `full_name` yuborilmasa «Mehmon» yoziladi. Telefon kiritilmagan bo'lsa `customer_phone` bo'sh matn keladi — telefon qatorini yashiring. Javob: `{ "message", "reservation" }`.

**«Mehmon keldi»** (oldindan bron qilgan) — `PATCH /reservations/{id}` `{ "status": "seated" }`.

**«Bo'shatish»** (mehmon ketdi) — `PATCH /reservations/{id}` `{ "status": "completed" }`. Unutilsa, stol 12 soatdan keyin o'zi bo'shaydi.

**409 xatosi** (`error` maydoniga qarang, `message` ni ko'rsating):

| `error` | Ma'nosi | Nima qilish |
|---|---|---|
| `TableSeated` | Stolda mehmon o'tiribdi | Avval «Bo'shatish» |
| `TableBooked` | Yaqin vaqtga bron bor (`message` da vaqti) | «Baribir band qilish» tugmasi → o'sha so'rov `force: true` bilan |

**Stol rangi:** sahifa ochilganda `GET /reservations?status=seated,confirmed,pending&from=<bugun>&to=<bugun>` ni (barcha sahifalarini) yuklang, `table.id` bo'yicha bo'yang: `seated` — qizil «Band», 2 soat ichida bron bo'lsa — sariq «19:00 ga bron», qolgani — yashil. `reservation:new` va `reservation:updated` hodisalarida yangilang, ularda endi `table_id` ham bor. Operatorning o'zi qilgan band `reservation:updated` bo'lib keladi, ovoz chiqmaydi.

Tasdiqlansa yoki bekor qilinsa, mijozga Telegram orqali xabar boradi.

### Necha kishi keldi

Bronda yozilgan son (`guests`) va haqiqatda kelgan odam soni (`guests_came`) alohida saqlanadi. Mehmon o'tirganda xodimdan so'rang, son oldindan tanlanmagan bo'lsin:

- **«Mehmon o'tirdi»** — `POST /reservations/staff` `{ "table_id": 14, "guests": 2 }`;
- **«Mehmon keldi»** — `PATCH /reservations/{id}` `{ "status": "seated", "guests_came": 2 }`;
- tuzatish (yana odam qo'shildi) — `PATCH /reservations/{id}` `{ "guests_came": 3 }`, faqat `seated` va `completed` da, aks holda 400.

`guests_came` — 1 dan 50 gacha, sanalmagan bo'lsa `null`. Mijozning o'ziga berilmaydi.

### Stolda qancha o'tirgani (panelda tayyor)

`GET /reservations`, `POST /reservations/staff` va `PATCH /reservations/{id}` javobida:

- `seated_at` — mehmon o'tirgan aniq payt («O'tirdi», «Keldi» yoki planshetdagi «O'tirdim»);
- `left_at` — stol bo'shatilgan payt (`completed`).

Server o'zi yozadi, so'rovda yuborilmaydi. Vaqtni bron vaqtidan (`reserved_at`) hisoblamang. `null` — «O'tirgan vaqti aniq emas» (2026-12-30 gacha bo'lgan yozuvlar). Mijozning o'ziga berilmaydi.

`GET /staff/orders/analytics/guests` javobida `stay`: `average_minutes` (hali yo'q bo'lsa `null`), `counted`, `skipped` (5 daqiqadan kam yoki 6 soatdan ko'p, o'rtachaga kirmaydi), `unknown` (vaqti yozilmagan), `tables: [{ table_id, label, hall_name, parties, average_minutes }]`.

### Kim band qilgan

`GET /reservations`, `POST /reservations/staff` va `PATCH /reservations/{id}` javobidagi har bir bronda:

```json
{
  "source": "staff",
  "created_by": { "id": 3, "name": "Nodira", "role": "OPERATOR" },
  "seated_by": { "id": 2, "name": "Aziz", "role": "ADMIN" }
}
```

| Maydon | Ma'nosi |
|---|---|
| `source` | `site` — mijoz saytdan bron qilgan, `staff` — xodim qo'lda qo'shgan, `tablet` — mehmon kafedagi planshetda o'zi belgilagan (`created_by.role: "TABLET"`, `name` — planshet nomi) |
| `created_by` | Bronni qo'shgan xodim. `source: "site"` da `null` |
| `seated_by` | «Mehmon o'tirdi» ni bosgan xodim. Hali o'tirmagan bo'lsa `null` |

Bron kartochkasida va zal rejasida stol bosilganda ko'rsating:

- `source: "site"` — ko'k belgi **«Saytdan»**;
- `source: "staff"` — sariq belgi **«Operator: Nodira»** yoki **«Admin: Aziz»** (`role`: `OPERATOR` — Operator, `ADMIN` — Admin, `SUPER_ADMIN` — Super admin);
- `source: "tablet"` — ko'k belgi **«Planshetdan: Planshet 5»**;
- `seated_by` bo'lsa va `created_by` dan boshqa odam bo'lsa — qo'shimcha qator **«O'tqazdi: Aziz (admin)»**.

2026-12-25 gacha qo'lda qo'shilgan bronlarda `source: "staff"`, lekin `created_by` `null` — bunda **«Xodim qo'shgan»** deb yozing. Bu maydonlar mijozga (`/reservations/my`) berilmaydi. Ularni so'rovda yubormang, server tokendan o'zi aniqlaydi.

## B5. Mijozlar

- `GET /customer?q=9012&page=1` — telefon yoki ism bo'yicha qidiruv (OPERATOR va yuqori).
- `PUT /customer/{id}/block` — `{ "is_blocked": true, "reason": "soxta buyurtma" }` (ADMIN, SUPER_ADMIN). Bloklangan mijoz buyurtma bera olmaydi.

### Mijoz tarixi

`GET /customer/{id}/history?page=1&kind=booking` (OPERATOR, ADMIN, SUPER_ADMIN) — buyurtmalar va bronlar bitta ro'yxatda, yangisi tepada, 10 tadan. `kind` ixtiyoriy: `delivery`, `pickup`, `dine_in`, `booking`; berilmasa hammasi.

Mijoz oynasidagi (`CustomerDrawer`) `/staff/orders?phone=` so'rovi o'rniga shuni ishlating.

```json
{
  "status": 200,
  "data": {
    "summary": { "all": 11, "delivery": 3, "pickup": 3, "dine_in": 3, "booking": 2, "spent": 6000 },
    "records": [
      {
        "kind": "booking", "id": 11, "status": "confirmed",
        "created_at": "2026-12-26T17:48:58.533Z", "planned_at": "2026-12-27T12:00:00.000Z",
        "guests": 6, "table_label": "Terrasa · 15", "linked_id": null,
        "total": null, "payment_status": null, "cancel_reason": null
      },
      {
        "kind": "pickup", "id": 12, "status": "delivered",
        "created_at": "2026-12-26T10:00:00.000Z", "planned_at": null,
        "total": 85000, "payment_status": "paid", "cancel_reason": null,
        "guests": null, "table_label": null, "linked_id": null
      }
    ],
    "pagination": { "currentPage": 1, "total_pages": 2, "total_count": 11 }
  }
}
```

- **Tepada** `summary`: «Hammasi 11 · Yetkazish 3 · Olib ketish 3 · Kafe ichida 3 · Bron 2» — bosilsa `kind` filtri bo'ladi, yonidagi sonlar filtrda ham o'zgarmaydi. `spent` — «Jami xarid»: faqat yetkazilgan (`delivered`) buyurtmalar.
- **Buyurtma kartasi:** raqami, summa, sana, holat, turi. Bosilsa hozirgidek buyurtma oynasi ochiladi. Bekor bo'lsa `cancel_reason` ni ham ko'rsating.
- **Bron kartasi:** «Bron №11», `planned_at` (qaysi kun va soatga), `guests` kishi, `table_label` (bo'sh bo'lsa «Stol tanlanmagan»), holat. Holat nomlari B4 dagidek.
- `planned_at` buyurtmada — mijoz tanlagan vaqt, `null` bo'lsa «hozir».
- `linked_id`: bronda — oldindan berilgan buyurtma raqami, buyurtmada — bron raqami.
- Buyurtma va bron raqamlari bir xil bo'lishi mumkin, React `key` ni `kind + id` dan qiling.
- Operator telefon orqali qo'shgan bron ham chiqadi, agar mijozning raqami yozilgan bo'lsa. Raqamsiz qo'yilgan stol hech kimning tarixiga tushmaydi.

## B6. Tez Yetkaz holati (`dispatch`)

`GET /staff/orders/active`, `/staff/orders` va `/staff/orders/{id}` javobidagi har bir buyurtmada `dispatch` bor. Tasdiqlanmagan yoki yetkazib berish bo'lmagan buyurtmada `null`.

```json
"dispatch": {
  "status": "sent",
  "attempts": 1,
  "next_attempt_at": "2026-12-21T14:20:01.000Z",
  "sent_at": "2026-12-21T14:20:01.120Z",
  "last_error": null,
  "external_id": "118452",
  "cancel_state": null,
  "partner_status": "assigned",
  "eta_min": 18,
  "courier_name": "Jasur",
  "courier_phone": "+998901234567",
  "last_callback_at": "2026-12-21T14:35:00.000Z"
}
```

| `dispatch.status` | Kartochkada ko'rsatiladigan matn | Rang | «Qayta yuborish» |
|---|---|---|---|
| `queued`, `sending` | «Tez Yetkazga yuborilmoqda». `last_error` bo'lsa uni ham | sariq | yo'q |
| `sent` | «Tez Yetkaz qabul qildi» + `external_id` | yashil | yo'q |
| `failed` | «Yuborilmadi» + `last_error` | qizil | **bor** |
| `not_configured` | «Tez Yetkaz ulanmagan — o'zingiz bog'laning» | kulrang | bor |
| `cancelled` | «Yuborish bekor qilindi» | kulrang | yo'q |

`partner_status` (Tez Yetkazdagi bosqich, `null` bo'lishi mumkin): `new` — «Kuryer kutilmoqda», `assigned` — «Kuryer kafega kelyapti», `onway` — «Mijozga yo'lda», `delivered`, `cancelled`.

**Qayta yuborish:** `POST /staff/orders/{id}/dispatch` (tanasi bo'sh) → yangilangan buyurtma. Buyurtma `preparing` yoki `ready` bo'lishi kerak (aks holda 400); allaqachon yuborilgan yoki yuborilayotgan bo'lsa 409.

**`cancel_state: "call_required"`** — buyurtma bekor qilindi, lekin Tez Yetkazga avtomatik xabar berib bo'lmadi. Qizil ogohlantirish: «Tez Yetkazga qo'ng'iroq qilib, bekor qilinganini ayting».

`courier_name` va `courier_phone` ni Tez Yetkaz yuboradi (bo'lmasligi mumkin).

## B7. Menyu — stop-list

Taom formasiga «Mavjud» belgisini qo'shing: `PUT /menu/{id}` da `is_available` (`true`/`false`). `false` bo'lsa taom saytda ko'rinadi, lekin buyurtma qilib bo'lmaydi.

### Arxiv

Arxivdagi taom yoki kategoriya saytda, ilovada va oddiy ro'yxatlarda (`GET /menu`, `GET /category`) umuman chiqmaydi, buyurtma ham qilib bo'lmaydi. Ma'lumoti va rasmi o'chmaydi.

- Arxivlash: `PUT /menu/{id}` yoki `PUT /category/{id}` da `is_archived: true`. Qaytarish: `false`.
- Kategoriya arxivlansa, ichidagi barcha taomlar ham yashirinadi.
- Ro'yxat (panel tokeni bilan): `GET /menu/archive` → `{ "categories": [...], "menu": [...] }`. Kategoriyasi arxivda bo'lgan taomlar ham `menu` da keladi.
- Yangi rasm qo'yilgan taomni qaytarish: bitta `PUT` da `image` va `is_archived: false`.

### Chegirma

- `POST /menu` va `PUT /menu/{id}` da `discount`: 0 dan 99 gacha butun son, `%` belgisisiz. Boshqasi — 400.
- Chegirmani olib tashlash: `discount` ni **bo'sh matn** (`""`) yoki `"0"` qilib yuboring. Maydon yuborilmasa, eski chegirma qoladi.
- Formada maydon ostida «Mijoz to'laydi: 40 000 so'm» deb ko'rsating: `Math.floor(price * (100 - discount) / 100 / 100) * 100`. Saqlangandan keyin `final_price` ni ishlating.
- Ro'yxatda chegirmali taomda `final_price`, yonida ustidan chizilgan `price`.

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
| `order:new` | Operator ko'rishi kerak bo'lgan yangi buyurtma: naqd/karta buyurtma yaratildi, onlayn buyurtma **to'landi**. **Ovozli signal shu hodisada** |
| `order:updated` | Buyurtma o'zgardi: holat, Tez Yetkaz, yetkazish narxi, to'lov, bekor qilish |
| `reservation:new` | Yangi bron (ovozli signal) |
| `reservation:updated` | Bron holati o'zgardi |
| `ordering:updated` | Xizmat to'xtatildi yoki ochildi (B10) |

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
  "customer_name": "Ali Valiyev",
  "scheduled_at": null,
  "reason": "created"
}
```

`reason` qiymatlari: `created`, `paid`, `awaiting_payment` (onlayn to'lov kutilmoqda — signalsiz), `status`, `edited` (narx yoki to'lov usuli), `cancelled`, `partner_cancelled` (Tez Yetkaz bekor qildi), `courier` (kuryer ma'lumoti keldi), `dispatch_sent`, `dispatch_failed` (Tez Yetkazga yuborilmadi).

Bron hodisasining tanasi: `{ "id", "status", "reserved_at", "guests", "customer_name", "table_id", "source" }`.

**Hodisa — bu signal, to'liq ma'lumot emas.** Unda telefon, manzil va taomlar yo'q. Hodisa kelganda:

- ro'yxat ekranida — `GET /staff/orders/active` ni qayta so'rang (yoki faqat shu kartochkani `GET /staff/orders/{id}` bilan yangilang);
- ochiq turgan buyurtma oynasi shu `id` bo'lsa — uni ham yangilang;
- bir vaqtda bir nechta hodisa kelsa, so'rovlarni birlashtiring (masalan 300 ms kutib, bitta so'rov yuboring).

### Ovoz

Brauzer foydalanuvchi sahifada biror narsa bosmaguncha ovoz chiqarishga ruxsat bermaydi. Shuning uchun:

1. Login tugmasi bosilganda (bu foydalanuvchi harakati) `AudioContext` ni yarating va `resume()` qiling — panelda bu funksiya allaqachon bor.
2. Sahifa yangilansa (F5), ovoz yana bloklanadi. `audioContext.state !== 'running'` bo'lsa, yuqorida ko'zga tashlanadigan **«Ovozni yoqish»** tugmasini ko'rsating; bosilganda `resume()` va sinov signali.
3. Ovozni qo'yish kerak bo'lgan hodisalar:

| Kim | Hodisa | Ovoz |
|---|---|---|
| Operator, admin, super admin | `order:new` | Yangi buyurtma signali |
| Operator, admin, super admin | `reservation:new` | Qisqaroq signal |
| Operator, admin, super admin | `order:updated`, `reason`: `dispatch_failed` yoki `partner_cancelled` | Ogohlantirish signali |

`order:updated` ning boshqa `reason` larida ovoz qo'ymang — aks holda har bir holat o'zgarishida jiringlaydi.

Tavsiyalar:

- Tasdiqlanmagan (`pending`) buyurtma turgan bo'lsa, signalni har 20–30 soniyada takrorlang — operator eshitmay qolmasin. Buyurtma qabul qilingach to'xtating.
- Sozlamalarda ovozni o'chirish/yoqish va balandlik; tanlovni `localStorage` da saqlang.
- Varaq (tab) fonda bo'lsa, sarlavhani o'zgartiring: `(2) Yangi buyurtma`. Ruxsat berilgan bo'lsa `Notification` ham ko'rsating.

### Zaxira (polling)

Socket ulanmagan paytda (`socket.connected === false`) eski usul bilan 10 soniyada bir marta so'rang. Socket ulangan bo'lsa 60 soniyada bir marta yetarli.

---

## B9. Baholar va ofitsiantlar (ADMIN, SUPER_ADMIN)

Mehmonlar planshet ilovasidagi «Baho berish» oynasida **kafeni** («Fikr bildirish») yoki **ofitsiantni** («Ofitsiantni baholash») baholaydi. Baholar serverda yig'ilyapti, panelda ularni ko'rsatadigan bo'lim kerak. Operatorga 403 qaytadi, bo'limni unga ko'rsatmang.

**1-tab: Kafe haqida fikrlar**

- `GET /comments/comment` — barchasi. Davr bo'yicha: `/comments/comment-day/2026-12-25`, `/comments/comment-week/2026-12-25`, `/comments/comment-month/2026-12`, `/comments/comment-year/2026`.
- `DELETE /comments/{id}` — o'chirish (tasdiq so'rang).

```json
{ "totalComments": 1, "totalRating": 5, "avgRating": "5.00",
  "comments": [{ "id": 1, "target_type": "restaurant", "target_id": null, "full_name": "Ali", "comment": "Juda mazali", "rating": 5, "createdAt": "..." }] }
```

Tepada o'rtacha baho va soni, 1–5 baholar taqsimoti, pastda ro'yxat. Odatda «Bu oy» ochilsin. `comment` bo'sh bo'lishi mumkin — faqat bahoni ko'rsating. `full_name` bo'sh yoki `Anonymous` bo'lsa — «Ismsiz mehmon». Izoh matnini oddiy matn sifatida chiqaring (HTML emas).

**2-tab: Ofitsiantlar**

- `GET /employee` — hammasi, `totalComments` va `avgRating` (butun davr) bilan.
- `GET /employee/day/{YYYY-MM-DD}`, `/employee/week/{YYYY-MM-DD}`, `/employee/month/{YYYY-MM}`, `/employee/year/{YYYY}` — faqat shu davrda baho olganlar.
- `GET /comments/employee/{id}` — bitta ofitsiantga yozilgan fikrlar. Davr bilan: `/comments/employee-day/{id}/{kun}`, `employee-week`, `employee-month/{id}/{oy}`, `employee-year`. Javob 1-tabdagidek.
- `POST /employee` — `{ "full_name": "Daler", "phone_number": "+998901234567", "role": "ofitsiant", "birthday"?: "2000-01-31" }`. `PUT /employee/{id}` — shu maydonlardan keraklisi.
- `DELETE /employee/{id}` — **ofitsiant bilan birga uning barcha baholari ham o'chadi**, tasdiq oynasida shuni yozing.

Ofitsiant qo'shilsa yoki o'chirilsa, planshetdagi «Ofitsiantni tanlang» ro'yxati ham shunga qarab o'zgaradi. Bu ro'yxat panelga kiradigan xodimlardan (B2) alohida.

**Tartib:** izohlar eskisidan yangisiga keladi — ekranda teskarisini ko'rsating.

## B10. Qabul qilishni to'xtatish (OPERATOR, ADMIN, SUPER_ADMIN)

4 ta alohida tugma: **Yetkazib berish** (`delivery`), **Olib ketish** (`pickup`), **Kafe ichida** (`dine_in`), **Stol band qilish** (`booking`). Buyurtmalar ekranidan bir bosishda ochiladigan joyda tursin.

- `GET /staff/ordering` — A8 dagi javob, har bir xizmatda qo'shimcha `updated_by: { id, name, role } | null` va `updated_at`.
- `PATCH /staff/ordering` — faqat o'zgarayotgan xizmatni yuboring, qolganlari o'zgarmaydi. Javob — yangi to'liq holat.

```json
{ "delivery": { "is_open": false, "reopen_at": "2026-12-25T23:00:00+05:00", "message_uz": "Kuryerlar band", "message_ru": "Курьеры заняты" } }
```

Ochish: `{ "delivery": { "is_open": true } }`. Hammasini to'xtatish — to'rttasini bitta so'rovda yuboring.

- O'chirishda oyna: **qancha vaqtga** — 30 daqiqa, 1 soat, 2 soat, «O'zim ochguncha» (`reopen_at` yuborilmaydi) va ixtiyoriy sabab (200 belgigacha, uz/ru). `reopen_at` kelajakda va 30 kundan oshmasligi kerak, vaqti kelganda xizmat o'zi ochiladi.
- Yopiq xizmat qizil, ostida: «To'xtatdi: Nodira, 21:40. 23:00 da ochiladi». Bittasi yopiq bo'lsa ham panel tepasida doimiy ogohlantirish: «Yetkazib berish to'xtatilgan» va «Ochish» tugmasi — unutilib qolmasin.
- Bu faqat **saytdan keladigan yangi** buyurtma va bronlarni to'xtatadi. Qabul qilinganlari davom etadi, operator stolni qo'lda band qila oladi (B4).
- Socket: `ordering:updated` (bo'sh obyekt) kelganda `GET /staff/ordering` ni qayta so'rang. Vaqti kelib o'zi ochilganda signal kelmaydi, `reopen_at` da qayta so'rang.

### Tez Yetkazni ham pauza qilish (bosadi: ADMIN, SUPER_ADMIN; ko'radi: OPERATOR ham)

«Qabul» oynasining eng pastida, to'rtta xizmatdan alohida turadigan qizil tugma: **«Tez Yetkazni ham to'xtatish»**. Kafe butunlay ishlamay qolganda kerak: Tez Yetkazning o'z ilovasidan ham buyurtma tushmaydi. «Hammasini to'xtatish» tugmasi buni **bosmaydi**.

- `GET /staff/ordering/tez-yetkaz` — `{ connected, is_open, reopen_at, message_uz, message_ru, updated_by, updated_at }`. `is_open: null` — paneldan hali boshqarilmagan, holat noma'lum: «To'xtatish» ni ham, «Ochish» ni ham ko'rsating. `connected: false` — tugma o'chiq.
- `PATCH /staff/ordering/tez-yetkaz` — maydonlari bitta xizmatniki bilan bir xil: `{ "is_open": false, "reopen_at": "2026-12-26T21:00:00+05:00", "message_uz": "Elektr yo'q", "message_ru": "Нет света" }`. Ochish: `{ "is_open": true }`. `message_uz` Tez Yetkazga sabab bo'lib ketadi.
- Bosishdan oldin tasdiq so'rang: «Tez Yetkaz ilovasidan ham buyurtma tushmaydi. To'xtatilsinmi?». Muddat sifatida 1 soatni tanlab qo'ying, unutilib qolmasin. Muddati kelganda server o'zi ochadi (bir necha soniya kechikishi mumkin).
- `502` (`PartnerPauseFailed`) — Tez Yetkaz qabul qilmadi, holat o'zgarmadi: `message` ni ko'rsating.
- Pauzada `GET /ordering` da `delivery` ham yopiq keladi, saytda alohida ish kerak emas. `GET /staff/ordering` dagi `delivery` esa o'zgarmaydi, shuning uchun panel tepasida alohida ogohlantirish chiqaring: «Tez Yetkaz pauzada» va admin uchun «Ochish».
- Pauzagacha tushgan, hali tasdiqlanmagan yetkazish buyurtmasini Tez Yetkaz qabul qilmaydi (`dispatch.status: failed`). Ochilgach «Qayta yuborish» bosiladi.
- Yangilash: o'sha `ordering:updated` hodisasi.

---

## B11. Tashriflar (ADMIN, SUPER_ADMIN)

`GET /staff/visits/stats?from=2026-12-01&to=2026-12-26` — sanalar hisobotdagi kabi, berilmasa oxirgi 30 kun.

```json
{
  "online_now": 2,
  "summary": { "visitors": 598, "sessions": 740, "page_views": 14526, "order_sessions": 26, "conversion_percent": 3.5, "returning_visitors": 160 },
  "previous": { "visitors": 447, "sessions": 545, "page_views": 11906, "order_sessions": 17, "conversion_percent": 3.1 },
  "funnel": [
    { "step": "visit", "sessions": 740, "percent": 100 },
    { "step": "dish", "sessions": 339, "percent": 45.8 },
    { "step": "cart", "sessions": 60, "percent": 8.1 },
    { "step": "checkout", "sessions": 40, "percent": 5.4 },
    { "step": "order", "sessions": 26, "percent": 3.5 }
  ],
  "daily": [ { "date": "2026-12-01", "visitors": 80, "sessions": 95, "order_sessions": 3 } ],
  "hours": [ { "hour": 0, "sessions": 4 } ],
  "dishes": [ { "menu_id": 314, "name": "Фондю с вафлями", "views": 124, "carts": 0, "cart_percent": 0, "attention": true } ],
  "devices": [ { "device": "mobile", "sessions": 474 }, { "device": "tablet", "sessions": 0 }, { "device": "desktop", "sessions": 266 } ],
  "langs": [ { "lang": "uz", "sessions": 700 }, { "lang": "ru", "sessions": 40 } ],
  "sources": [ { "source": "instagram", "visitors": 310, "sessions": 402, "cart_sessions": 30, "order_sessions": 12, "conversion_percent": 3 } ],
  "campaigns": [ { "source": "instagram", "campaign": "yangi-yil", "visitors": 80, "sessions": 95, "cart_sessions": 9, "order_sessions": 4, "conversion_percent": 4.2 } ]
}
```

| Maydon | Ekranda |
|---|---|
| `online_now` | «Hozir saytda: 2» (oxirgi 5 daqiqa). Sahifa ochiq turganda har 60 soniyada yangilang |
| `summary.visitors` | «Odamlar»: turli brauzerlar soni |
| `summary.sessions` | «Tashriflar»: bir odam bir necha marta kirishi mumkin |
| `summary.conversion_percent` | «Buyurtma bergan tashriflar», foiz |
| `summary.returning_visitors` | «Qaytib kelganlar»: shu davrdan oldin ham kirgan |
| `previous` | Oldingi shunday davr, ↑/↓ foiz. Oldingisi 0 bo'lsa foiz ko'rsatmang |
| `funnel` | Pog'onalar: Saytga kirdi → Taomni ochdi → Savatga qo'shdi → Rasmiylashtirishni boshladi → Buyurtma berdi. Taomni ochmasdan ham savatga qo'shish mumkin, shuning uchun keyingi pog'ona oldingisidan katta bo'lishi mumkin |
| `daily` | Grafik, tashrifsiz kunlar ham keladi |
| `hours` | Tashrif boshlangan soat, doim 24 ta |
| `dishes` | Jadval: ko'rilgan, savatga tushgan, foiz. `cart_percent` — sahifasini ochganlardan nechtasi qo'shgani |
| `sources` | «Qayerdan kelishadi»: `instagram`, `facebook`, `telegram`, `telegram_bot`, `tiktok`, `youtube`, `google`, `yandex`, `direct` (manzilni o'zi yozgan yoki manba noma'lum), `unknown` (hisob yoqilgunga qadar), boshqasi — belgi yoki domen |
| `campaigns` | `utm_campaign` li havolalar bo'yicha natija |
| `dishes[].attention` | `true` — sariq belgi: «Ko'p ko'riladi, kam olinadi. Narxi, rasmi yoki tavsifini ko'ring». Bunday taomlarni alohida blokda tepaga chiqaring |

Hisobot bo'sh bo'lsa (`sessions: 0`): «Hali ma'lumot yo'q».

## B12. Mijozlar hisoboti (ADMIN, SUPER_ADMIN)

`GET /staff/orders/analytics/customers?from=2026-12-01&to=2026-12-28&type=&q=&sort=spent&page=1`

Sanalar hisobotdagi kabi, berilmasa oxirgi 30 kun. `sort`: `spent` (ko'p xarid, standart), `orders` (ko'p buyurtma), `last` (oxirgi buyurtma). `q` — ism yoki telefon. Sahifada 10 ta.

```json
{
  "status": 200,
  "data": {
    "types": [ { "key": "delivery", "orders": 12, "revenue": 900000 } ],
    "payments": [ { "key": "cash", "orders": 14, "revenue": 1100000 } ],
    "places": [ { "lat": 40.5002, "lng": 68.7702, "address": "Gulzor 5", "orders": 5, "customers": 3, "revenue": 400000 } ],
    "records": [
      {
        "customer_id": 12, "full_name": "Ali Valiyev", "phone": "+998901234567",
        "orders": 3, "delivered": 2, "cancelled": 1, "spent": 150000, "average_check": 75000,
        "types": { "delivery": 2, "pickup": 1, "dine_in": 0 },
        "payment_method": "cash", "last_address": "Gulzor 5",
        "first_order_at": "...", "last_order_at": "...",
        "top_dishes": [ { "name": "Lavash", "quantity": 3 } ]
      }
    ],
    "pagination": { "currentPage": 1, "total_pages": 1, "total_count": 3 }
  }
}
```

| Savol | Ekranda |
|---|---|
| Kim | `full_name`, `phone`. Bosilganda mijoz oynasi (B5) ochiladi; `customer_id` `null` bo'lsa ochilmaydi |
| Nima | `top_dishes`: 5 tagacha, «Lavash × 3» |
| Qanday | `types`, `payment_method` (eng ko'p ishlatgani). Tepada umumiy `types` va `payments` |
| Qayerdan | `last_address`; tepada `places` — yetkazish eng ko'p so'ralgan 20 ta joy (~500 metr atrofi bitta joy), ro'yxat yoki xaritada |

`spent` va `revenue` — yetkazilgan buyurtmalardagi taomlar puli, yetkazish pulisiz. `top_dishes` va `places` ga bekor qilinganlar kirmaydi. Tepadagi `types`, `payments`, `places` `q` ga bog'liq emas.

## B13. Kafega kelganlar (ADMIN, SUPER_ADMIN)

`GET /staff/orders/analytics/guests?from=2026-12-01&to=2026-12-28`

```json
{
  "summary": {
    "parties": 84, "guests": 328, "booking": 6, "booking_guests": 22, "walk_in": 78, "walk_in_guests": 306,
    "no_show": 0, "estimated": 80, "average_guests_per_day": 11.7, "best_day": { "date": "2026-12-26", "guests": 90 }
  },
  "previous": { "parties": 0, "guests": 0, "booking": 0, "booking_guests": 0, "walk_in": 0, "walk_in_guests": 0, "no_show": 0 },
  "daily": [ { "date": "2026-12-26", "parties": 20, "guests": 90, "booking": 1, "booking_guests": 4, "walk_in": 19, "walk_in_guests": 86, "no_show": 0, "pickup_orders": 2, "dine_in_orders": 0 } ],
  "hours": [ { "hour": 0, "parties": 0, "guests": 0 } ]
}
```

| Maydon | Ekranda |
|---|---|
| `guests` | Asosiy raqam: «Mehmonlar», kishi |
| `parties` | «Band qilingan stollar» |
| `booking`, `walk_in` | «Bron bilan» va «Bronsiz» |
| `no_show` | «Kelmadi» |
| `estimated` | Odam soni sanalmagan stollar: ularda bron yoki stol o'rinlari soni olingan. 0 dan katta bo'lsa «taxminiy» izohi |
| `daily` | Grafik va jadval, mehmonsiz kunlar ham keladi. `pickup_orders`, `dine_in_orders` — o'sha kuni topshirilgan buyurtmalar, mehmonlar soniga **qo'shilmaydi** |
| `hours` | «Qaysi vaqtda kelishadi», doim 24 ta |
| `best_day` | `null` bo'lishi mumkin |

Sahifada izoh tursin: «Operator «Mehmon o'tirdi» yoki «Mehmon keldi» deb belgilagan stollar bo'yicha».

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
- [ ] Kuzatish sahifasi holatni o'zi yangilaydi; «yo'lda» bo'lganda kuryer (ma'lumoti kelgan bo'lsa) ko'rinadi.
- [ ] Bron: 30 daqiqalik vaqt, tasdiqdan keyin yaratiladi, oldindan taom qo'shsa bo'ladi.

**Panel**

- [ ] Har bir rol faqat o'z bo'limlarini ko'radi; brauzerda manzilni qo'lda yozib kirganda ham ma'lumot chiqmaydi.
- [ ] Socket ulangan: yangi buyurtma sahifani yangilamasdan 1 soniya ichida paydo bo'ladi.
- [ ] Yangi buyurtmada ovozli signal; ovoz yoqilmagan bo'lsa «Ovozni yoqish» tugmasi ko'rinadi.
- [ ] Internet uzilib qayta ulanganda ro'yxat o'zi yangilanadi.
- [ ] Chiqishda (logout) socket uziladi.
- [ ] Holat tugmalari `allowed_statuses` bo'yicha.
- [ ] To'lanmagan onlayn buyurtmani tayyorlashga o'tkazib bo'lmaydi; naqdga o'tkazish ishlaydi.
- [ ] Tasdiqlangan yetkazib berish buyurtmasida Tez Yetkaz holati ko'rinadi; `failed` da «Qayta yuborish» ishlaydi.
- [ ] Panelda kuryer roli, kuryer ekrani va kuryer tanlash qolmagan.
- [ ] Parol yoki login o'zgartirishda joriy parol so'raladi.

## Zal muharriri: ikki xato (backend endi qabul qiladi)

1. **Nusxa olish** (`copyItem`, `lib/plan.ts`): nusxaga asl narsaning `id` si ham ko'chib qolgan. Nusxada `id` bo'lmasligi kerak. Backend endi takror `id` ni xato demaydi: birinchisi asl narsa, keyingilari yangi narsa bo'lib yaratiladi.
2. **Shablondan yangi zal** (`components/panel/halls.tsx`): shablon narsalari `toBody` dan o'tmay yuborilgan, ichida `bare` bor. Backend endi `bare` ni qabul qiladi va stol uchun `style` oxiriga `_bare` qo'shib saqlaydi. Javobda `bare` alohida qaytmaydi, avvalgidek `style` dan o'qing.
