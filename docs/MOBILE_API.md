# Mondi Cafe — planshet ilovasi uchun API

Planshet kafeda **menyuni ko'rsatadi**: kategoriya → ichidagi taomlar. Buyurtma va mijoz profili ilovada yo'q, ular saytda.

> **2026-12-28:** stol tanlash, bron va ilovaning o'zi yangilanishi qo'shiladi — [planshet-bron/PLANSHET_BRON.md](planshet-bron/PLANSHET_BRON.md).

Ilova **internetsiz ishlaydi**. Xodim bir marta internetga ulab login qiladi, ilova menyu, rasmlar va dizaynni yuklab oladi. Keyin internet faqat yangilash uchun kerak.

- API manzili: `https://dev.mondicafe.uz/api`
- Rasmlar: `https://dev.mondicafe.uz/{image}` (`/api` siz)

## 2026-12-26 dagi o'zgarishlar

- [ ] **Chegirmali narx.** Taomda yangi `final_price` maydoni bor. Narx sifatida shuni ko'rsating. U `price` dan kichik bo'lsa, yonida `price` ni ustidan chizib ko'rsating (4-bo'lim).

## 2026-12-25 dagi o'zgarishlar

Yangi manzil yo'q, login ham o'zgarmadi. Faqat javoblarga maydon qo'shildi:

- [ ] **`GET /theme`** — yangi `background` (fon ranglari) va `toys` (o'yinchoqlar). Birinchi ekranda ko'rsating (5-bo'lim).
- [ ] **`GET /category` va `GET /menu`** — yangi `is_archived`. Bu ro'yxatlarda u doim `false`: arxivdagi taom va kategoriya umuman kelmaydi. Ilovada tekshirish shart emas.
- [ ] **Yangilashda yo'qolganlarini o'chiring.** Avval yuklangan, lekin yangi ro'yxatda yo'q taom, kategoriya va rasm planshetdan ham o'chsin. Bugun 18 ta taom va 3 ta kategoriya (PAKET, SUVLAR, KARTOSHKA FRI) arxivlandi, hozir 234 ta taom va 33 ta kategoriya keladi.
- [ ] **Bo'sh kategoriya** kelsa (ichida taom yo'q), uni ko'rsatmang.
- [ ] JSON modeli notanish maydon kelganda xato bermasin: keyin ham maydon qo'shilishi mumkin.

## 1. Kerakli API lar

| So'rov | Vazifasi | Token |
|---|---|---|
| `POST /admin/login` | Kirish (admin, super admin) | — |
| `POST /admin/login/verify` | Super admin: Telegram kodi | — |
| `POST /admin/login/resend` | Super admin: kodni qayta yuborish | — |
| `GET /category` | Kategoriyalar | shart emas |
| `GET /menu` | Barcha taomlar | shart emas |
| `GET /theme` | Dizayn (mavzu) | shart emas |

Ilovadan hech narsa o'zgartirilmaydi: menyu va dizayn veb-paneldan tahrirlanadi.

## 2. Ilova qanday ishlaydi

1. **Birinchi ochilish:** ma'lumot yo'q → login ekrani.
2. Login muvaffaqiyatli → `GET /category`, `GET /menu`, `GET /theme` va barcha rasmlar yuklanadi, foiz ko'rsatiladi.
3. Hammasi planshet xotirasiga yoziladi va menyu ochiladi.
4. **Keyingi ochilishlar:** login so'ralmaydi, menyu xotiradan ochiladi, internet shart emas.
5. **Yangilash:** «Yangilash» tugmasi bosilganda 2-qadam takrorlanadi. Uchta `GET` ga token kerak emas, shuning uchun qayta login shart emas.

Kirilganini ilova o'zi eslab qoladi (masalan `is_logged_in = true`). Token muddati (12 soat) tugashi ilovaga ta'sir qilmaydi.

## 3. Login

`POST /admin/login`

```json
{ "phone": "+998901234567", "password": "..." }
```

### Admin

Javobda darhol token keladi:

```json
{
  "message": "Admin logged in",
  "admin": { "id": 3, "name": "Ali", "phone": "+998901234567", "role": "ADMIN", "is_active": true },
  "tokens": { "access_token": "eyJ...", "refresh_token": "eyJ..." },
  "background": [],
  "category": []
}
```

**`admin.role` ni tekshiring:** faqat `ADMIN` va `SUPER_ADMIN` kirsin. `OPERATOR` ga ham backend token beradi, uni ilovaning o'zi «Ruxsat yo'q» deb to'xtatishi kerak.

Javobdagi `background` va `category` ni ishlatmang, ma'lumotni 4- va 5-bo'limdagi so'rovlardan oling.

### Super admin

Token o'rniga Telegram kodi so'raladi:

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

`two_factor: true` kelsa, 5 xonali kod maydonini oching va `POST /admin/login/verify` yuboring:

```json
{ "login_token": "...", "code": "12345" }
```

Javob admin javobi bilan bir xil. Qo'shimcha:

- `status: "telegram_required"` — raqam hali botga ulanmagan. `bot_url` ni ko'rsating: super admin o'z telefonida botni ochib «📱 Raqamni yuborish» ni bosadi, kod o'sha yerga keladi.
- Qayta yuborish: `POST /admin/login/resend`, `{ "login_token": "..." }`, daqiqada 1 marta.

### Xatolar

```json
{ "statusCode": 401, "error": "Unauthorized", "message": "Login yoki parol noto'g'ri", "path": "/api/admin/login", "timestamp": "..." }
```

`message` ni ekranda ko'rsating. U matn **yoki matnlar ro'yxati** bo'lishi mumkin.

| Kod | Ma'nosi |
|---|---|
| 400 | Kod noto'g'ri, muddati tugagan yoki so'rov xato |
| 401 | Login yoki parol noto'g'ri |
| 403 | Akkaunt bloklangan |
| 429 | Ko'p urinish. `retry_after` (soniya) kelsa, shuncha kutish. 5 marta xato parol — 15 daqiqa blok |

### Muhim

- **Planshet uchun alohida `ADMIN` akkaunt oching.** Bitta akkauntda faqat oxirgi kirish uzaytiriladi: planshetda login qilinsa, shu akkaunt bilan ochilgan veb-panel keyinroq chiqarib yuborilishi mumkin.
- **`POST /admin/logout` ni chaqirmang:** u akkauntni barcha qurilmalardan chiqaradi. «Chiqish» kerak bo'lsa, planshet xotirasini tozalash yetadi.
- Parolni saqlamang. Token kerak bo'lmasa, uni ham saqlamang.

## 4. Kategoriya va menyu

### `GET /category`

`sort` bo'yicha tartiblangan ro'yxat:

```json
[
  { "id": 52, "name": "Завтраки", "image": "762db620-88ad-472f-9803-36f3dfcd0aac.jpg", "sort": 1, "is_archived": false, "createdAt": "...", "updatedAt": "..." }
]
```

### `GET /menu`

Barcha taomlar bitta ro'yxatda, sahifasiz:

```json
[
  {
    "id": 312,
    "name": "Омлет с помидором",
    "price": "33000",
    "discount": "",
    "final_price": 33000,
    "type": false,
    "new": false,
    "description": "Tuxum va qaymoqdan tayyorlangan mayin omlet...",
    "image": "386742b0-6369-452f-b2dd-9b59387758a9.jpg",
    "sort": 1,
    "is_available": true,
    "is_archived": false,
    "category_id": 52,
    "category": { "id": 52, "name": "Завтраки" }
  }
]
```

| Maydon | Ma'nosi |
|---|---|
| `category_id` | Taom qaysi kategoriya ichida turishi |
| `final_price` | Mijoz to'laydigan narx, so'mda, **son**. Ekranda `33 000 so'm`. `null` bo'lsa `price` ni ko'rsating |
| `price` | Chegirmasiz asl narx, **matn** (`"33000"`) |
| `type` | `true` — «Xit» belgisi |
| `new` | `true` — «Yangi» belgisi |
| `is_available` | `false` — hozircha yo'q: «Hozircha yo'q» deb ko'rsating |
| `is_archived` | Doim `false`, ishlatish shart emas |
| `description` | Bo'sh bo'lishi mumkin |
| `discount` | Chegirma foizi, matn (`"20"`). `null`, `""` yoki `"0"` — chegirma yo'q. Narxni o'zingiz hisoblamang, `final_price` tayyor |

Kategoriya ichida taomlarni `sort` bo'yicha **ilovaning o'zi** tartiblaydi (`0` yoki `null` — oxirida). Nomlar bitta tilda keladi, tarjimasi yo'q.

## 5. Dizayn — `GET /theme`

Backend **qaysi mavzu tanlanganini** beradi. **To'liq qo'llanma — ranglar, fon hisobi, o'yinchoqlar joylashuvi va tekshiruvlar: `MOBILE_THEME_API.md`.** Quyida qisqachasi.

```json
{
  "mode": "auto",
  "theme": null,
  "effects": true,
  "greeting_ru": null,
  "greeting_uz": null,
  "events": [
    { "id": 1, "theme": "ramadan", "date_from": "2027-02-08", "date_to": "2027-03-09", "greeting_ru": null, "greeting_uz": null }
  ],
  "background": { "from": "#b3202e", "to": "#5c0f1c" },
  "toys": [
    { "kind": "bauble", "x": 86.5, "y": 34, "size": 68, "color": null }
  ]
}
```

| Maydon | Ma'nosi |
|---|---|
| `mode` | `auto` — kalendar bo'yicha, `manual` — admin tanlagan, `off` — bezaksiz |
| `theme` | `manual` rejimidagi mavzu kaliti |
| `effects` | `false` — qor, barg kabi effektlar o'chiq, ranglar qoladi |
| `greeting_ru`, `greeting_uz` | Admin yozgan tabrik. `null` — mavzuning o'z tabrigi |
| `events` | Admin belgilagan sanalar, birinchi va oxirgi kun ham kiradi |
| `background` | Admin tanlagan fon yoki `null` |
| `toys` | O'yinchoqlar ro'yxati (24 tagacha) yoki `[]` |

**Fon.** `from` — tepadagi, `to` — pastdagi rang (gradient). `null` bo'lsa mavzuning o'z ranglari. Och rang tanlansa matn o'qilishi uchun fonni biroz qoraytiring.

**O'yinchoqlar.** Ro'yxatdagi tartibda chiziladi, keyingisi oldingisining ustida turadi.

| Maydon | Ma'nosi |
|---|---|
| `kind` | `bauble`, `bell`, `lantern`, `star`, `snowflake`, `gift`, `tree`, `snowman`, `candy`, `heart`, `balloon`, `flower`, `moon`. Notanish tur kelsa, tashlab keting |
| `x`, `y` | Birinchi ekran eni va bo'yiga nisbatan foiz, 0–100, **kasr son** bo'lishi mumkin (`86.5`) |
| `size` | Katta ekrandagi o'lcham, piksel, 28–200 |
| `color` | `#rrggbb` yoki `null` (o'yinchoqning o'z rangi) |

Backend faqat ro'yxatni beradi, rasmini emas. SVG fayllar `mondi-mavzu-rasmlar.zip` da. Osilgan o'yinchoqlarda (`bauble`, `bell`, `lantern`) `y` — pastki cheti, qolganlarida `x`, `y` — markazi.

**Mavzuni tanlash** (ilova ichida, internetsiz, har kuni qayta hisoblanadi):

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
| `ramadan`, `eid` | faqat `events` dan yoki `manual` da |

Ilova bilmaydigan kalit kelsa: `events` da tashlab keting, `manual` da `auto` dagidek kalendar bo'yicha tanlang (sayt ham shunday qiladi).

Admin panelda dizaynni o'zgartirsa, planshet uni **keyingi yangilashda** oladi. Saqlangandan keyin javob 1 daqiqagacha keshda turishi mumkin.

## 6. Yuklab olish va yangilash

- Hozir jami **267 ta rasm, taxminan 32 MB**. Bir vaqtda 4–6 tadan yuklang, uzilsa qayta urining.
- Rasm almashsa, uning fayl nomi ham o'zgaradi. Yangilashda faqat planshetda **yo'q** fayllarni yuklang, ro'yxatda qolmaganlarini o'chiring.
- Yangi ma'lumotni avval alohida joyga yuklang, **hammasi tugagach** eskisi o'rniga qo'ying. Internet yarmida uzilsa, eski menyu ishlayversin.
- O'zgargan-o'zgarmaganini bilish: har bir `GET` javobida `ETag` bor. Uni saqlab, keyingi safar `If-None-Match` da yuboring. 304 kelsa, o'zgarish yo'q.
- ID larni kodga yozib qo'ymang, ular o'zgaradi.

## 7. Tekshirish

- [ ] Birinchi ochilishda login so'raladi; operator akkaunti kira olmaydi.
- [ ] Super admin Telegram kodi bilan kiradi.
- [ ] Yuklangandan keyin internet o'chirilsa ham menyu, rasmlar va dizayn ochiladi.
- [ ] Ilova qayta ochilganda login so'ralmaydi.
- [ ] Panelda narx, rasm yoki mavzu o'zgartirilsa, «Yangilash» dan keyin planshetda ham o'zgaradi.
- [ ] Yangilash paytida internet uzilsa, eski menyu buzilmaydi.
- [ ] Panelda fon va o'yinchoq qo'yilsa, «Yangilash» dan keyin planshetda ham chiqadi; `background: null` va `toys: []` da oddiy mavzu ko'rinadi.
- [ ] Arxivlangan taom va kategoriya «Yangilash» dan keyin planshetdan yo'qoladi.
