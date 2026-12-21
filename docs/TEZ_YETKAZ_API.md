# Mondi Cafe × Tez Yetkaz — integratsiya

## Jarayon

1. Mijoz Mondi Cafe saytida yetkazib berish buyurtmasini beradi.
2. Kafe xodimi taomlar borligini tekshirib, tasdiqlaydi.
3. Tasdiqlangan zahoti buyurtma **Tez Yetkaz API'siga** yuboriladi.
4. Tez Yetkaz buyurtmani oshxonaga yo'naltiradi va kuryer jo'natadi.
5. Tez Yetkaz holat o'zgarganda **Mondi API'siga** xabar beradi. Mijoz va kafe jarayonni saytda ko'radi.

---

## 1. Tez Yetkazdan bizga kerak bo'ladigan narsalar

| Nima | Izoh |
|---|---|
| Buyurtma qabul qiladigan manzil (POST, `https://`) | majburiy |
| Token | `Authorization: Bearer <token>` ko'rinishida yuboramiz |
| Bekor qilish manzili | ixtiyoriy. Bo'lmasa kafe xodimi qo'ng'iroq qiladi |
| Sinov (test) manzili yoki sinov tokeni | ixtiyoriy, lekin tavsiya etiladi |

API'ingiz formati quyidagidan boshqacha bo'lsa, hujjatingizni yuboring — o'zimiz moslaymiz.

### Biz yuboradigan buyurtma

```json
{
  "order_id": 152,
  "customer_name": "Ali Valiyev",
  "customer_phone": "+998901234567",
  "address": "Guliston sh., 4-mikrorayon, 12-uy, 5-xonadon",
  "lat": 40.4897,
  "lng": 68.7842,
  "comment": "Domofon ishlamaydi",
  "scheduled_at": null,
  "payment_method": "cash",
  "is_paid": false,
  "to_collect": 70000,
  "items_total": 60000,
  "delivery_fee": 10000,
  "total": 70000,
  "items": [
    { "menu_id": 36, "name": "Капучино", "price": 30000, "quantity": 2 }
  ],
  "created_at": "2026-12-21T14:20:00.565Z"
}
```

| Maydon | Izoh |
|---|---|
| `order_id` | Mondi buyurtma raqami. Holat yuborishda shu raqam ishlatiladi |
| `to_collect` | **Kuryer mijozdan oladigan summa.** Oldindan to'langan bo'lsa `0` |
| `payment_method` | `cash`, `card_on_delivery`, `payme`, `click` |
| `scheduled_at` | Mijoz tanlagan vaqt (ISO 8601) yoki `null` — imkon qadar tezroq |
| `comment` | bo'lmasligi mumkin (`null`) |

Barcha summalar butun so'mda.

**Kutiladigan javob:** istalgan `2xx` — qabul qilindi. Javobda `{ "id": "..." }` bo'lsa, uni sizning raqamingiz sifatida saqlaymiz.

**Takroriy so'rov.** 10 soniyada javob kelmasa yoki `5xx`, `408`, `425`, `429` qaytsa, so'rovni 10 soniya, 30 soniya, 1, 2 va 5 daqiqadan keyin takrorlaymiz. Shuning uchun **bir xil `order_id` ikkinchi marta kelsa yangi buyurtma yaratmang** va `2xx` qaytaring. Xuddi shu qiymat `Idempotency-Key: mondi-152` sarlavhasida ham bor. Boshqa `4xx` da takrorlamaymiz, kafe xodimini ogohlantiramiz.

### Bekor qilish (manzil berilgan bo'lsa)

Kafe yuborilgan buyurtmani bekor qilsa, POST qilamiz:

```json
{ "order_id": 152, "reason": "Mijoz voz kechdi" }
```

Manzilda raqam bo'lishi mumkin: `https://.../orders/{order_id}/cancel`.

---

## 2. Holatni Mondi Cafe'ga yuborish

`POST https://dev.mondicafe.uz/api/partners/tez-yetkaz/orders/{order_id}/status`

```
Authorization: Bearer <Mondi bergan token>
Content-Type: application/json
```

```json
{ "status": "on_the_way", "courier_name": "Jasur", "courier_phone": "+998901234567" }
```

| `status` | Qachon yuboriladi |
|---|---|
| `preparing` | Oshxona tayyorlayapti (buyurtma bizda tasdiqlangandan beri shu holatda) |
| `ready` | Taom tayyor |
| `on_the_way` | Kuryer oldi, yo'lda |
| `delivered` | Mijozga topshirildi (yakuniy) |
| `cancelled` | Bekor qilindi (yakuniy). `reason` ni ham yuboring |

| Maydon | Majburiy | Izoh |
|---|---|---|
| `status` | ha | yuqoridagi qiymatlardan biri |
| `courier_name` | yo'q | 100 belgigacha. Mijozga «yo'lda» holatida ko'rinadi |
| `courier_phone` | yo'q | `+998901234567` |
| `reason` | yo'q | 255 belgigacha |

Oraliq holatni tashlab ketish mumkin (masalan, `preparing` dan to'g'ri `on_the_way` ga). Jadvalda yo'q maydon yuborilsa 400 qaytadi.

**Javob — `200`:**

```json
{ "order_id": 152, "status": "on_the_way", "applied": true }
```

`applied: false` — bu holat allaqachon qo'yilgan yoki kechikib kelgan (buyurtma undan oldinga o'tgan). Bu xato emas, takrorlash kerak emas.

| Kod | Sabab | Nima qilish kerak |
|---|---|---|
| 400 | Maydon noto'g'ri | So'rovni tuzating |
| 401 | Token noto'g'ri | Tokenni tekshiring |
| 404 | Bunday buyurtma sizga yuborilmagan | `order_id` ni tekshiring |
| 409 | Buyurtma yakunlangan yoki holat ayni paytda boshqa joydan o'zgardi | Yakunlangan bo'lsa to'xtating, aks holda bir marta takrorlang |
| 429 | Limit: soniyasiga 10, daqiqasiga 120 so'rov | `retry_after` soniyadan keyin |
| 5xx | Bizda nosozlik | 5–10 soniyadan keyin takrorlang |

```bash
curl -X POST https://dev.mondicafe.uz/api/partners/tez-yetkaz/orders/152/status \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"on_the_way","courier_name":"Jasur","courier_phone":"+998901234567"}'
```

Tokenni faqat serveringizda saqlang. Tarqalib ketsa darhol xabar bering — yangisini beramiz.

Aloqa: Mondi Cafe, +998 91 501 24 24.
