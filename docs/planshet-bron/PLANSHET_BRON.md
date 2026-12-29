# Mondi planshet ilovasi: stol tanlash, bron va o'zi yangilanish

Ilovaning hozirgi dizayni o'zgarmaydi. Unga **uchta narsa** qo'shiladi:

1. **«Stol tanlash»**: mehmon necha kishi ekanini va stolni tanlaydi, «O'tirdim» ni bosadi yoki keyinga bron qiladi (3-bo'lim).
2. **3D zal**: tayyor fayl beriladi, uni qayta chizish kerak emas (4-bo'lim).
3. **O'zi yangilanish**: yangi APK ni ilova o'zi yuklab, o'zi o'rnatadi (6-bo'lim).

- API manzili: `https://dev.mondicafe.uz/api`
- APK va rasmlar: `https://dev.mondicafe.uz/{file}` (`/api` siz)
- Menyu, dizayn va login avvalgidek: `MOBILE_API.md`, `MOBILE_THEME_API.md`.

Papkada: `mondi-hall.html` (3D zal), uchta rasm (namuna).

## 1. Kerakli API lar

| So'rov | Vazifasi | Token |
|---|---|---|
| `POST /tablet/register` | Planshetni ulash, bir marta | xodim tokeni (OPERATOR, ADMIN, SUPER_ADMIN) |
| `GET /halls` | Zallar va stollar | — |
| `GET /halls/busy?at=...` | Shu vaqtga band stollar | — |
| `GET /ordering` | Bron qabul qilinyaptimi | — |
| `POST /tablet/seat` | «O'tirdim» | `tablet_token` |
| `POST /tablet/bookings` | Keyinga bron | `tablet_token` |
| `POST /tablet/reservations/{id}/undo` | «Xato bosdim» | `tablet_token` |
| `GET /tablet/app?version_code=9` | Yangi versiya bormi | `tablet_token` |

## 2. Planshetni ulash

Mehmon login qilmaydi. Planshet umumiy, shuning uchun mijoz akkaunti unda ochiq qolib ketmasligi kerak. Buning o'rniga **planshetning o'zi** bir marta ulanadi:

1. Xodim odatdagidek kiradi: `POST /admin/login` (OPERATOR, ADMIN yoki SUPER_ADMIN). Super admin bo'lsa javobda token emas, `login_token` keladi: Telegram kodini kiritadigan oyna chiqaring (`MOBILE_API.md`). Ilovada rolni tekshirib to'smang, buni server hal qiladi.
2. Xodimdan planshet nomini so'rang: «Planshet 5».
3. `POST /tablet/register`, `Authorization: Bearer <access_token>`:

```json
{ "name": "Planshet 5" }
```

Javob:

```json
{
  "message": "Tablet registered",
  "tablet": { "id": 5, "name": "Planshet 5" },
  "tablet_token": "tab_9fK..."
}
```

4. `tablet_token` ni ilovaning yopiq xotirasida saqlang. U **faqat shu javobda** ko'rinadi va muddatsiz.
5. Xodimning `access_token` va `refresh_token` ini **saqlamang**, xotiradan o'chiring. Mehmon qo'lidagi planshetda admin tokeni turmasin.

Keyingi `/tablet/...` so'rovlarida: `Authorization: Bearer tab_9fK...`

- **Hozir ishlab turgan planshetlar:** ular kirgan, lekin `tablet_token` yo'q. Menyu ishlayversin. «Stol tanlash» bosilganda bir marta xodim kirishini so'rang.
- **401 (`error: "TabletUnknown"`):** kalit o'chirilgan. `tablet_token` ni tozalab, xodim kirishini so'rang. Menyu ishlayversin.

## 3. Ekranlar

Ranglar, shrift va tugmalar ilovanikidek. Faqat tartib muhim. Matnlar ilova tilida (o'zbekcha va ruscha).

### 3.1. Kirish joyi

Asosiy ekranda **«Stol tanlash»** tugmasi. Internet yo'q bo'lsa tugma xira, ostida «Internet yo'q» (5-bo'lim).

### 3.2. 1-qadam: necha kishi

«Necha kishisiz?» va katta tugmalar **1–10**, yonida «10 dan ko'p» maydoni (50 gacha). **Hech biri oldindan tanlanmagan bo'lsin**: shu son kafe hisobotiga tushadi.

Ostida ikkita yo'l: **«Hozir o'tiramiz»** va **«Keyinga bron»**.

### 3.3. 2-qadam: stol (3D zal)

- Tepada zallar: `зал`, `Terrasa`, `balkon`. Nom va soni `GET /halls` dan keladi, kodga yozmang.
- O'rtada 3D zal (4-bo'lim).
- Burchakda tugmalar: «Tepadan / 3D», «+», «−».
- Pastda belgilar: Bo'sh, Band, Joy kam, Sizning stolingiz.
- Tanlangach pastda: **«5-stol · Terrasa · 4 o'rin»** va asosiy tugma.
- 3D ochilmasa, o'rniga stollar ro'yxati chiqsin.

**«Hozir o'tiramiz»** da: `GET /halls/busy?at=<hozir>` ro'yxatidan tashqari hamma stol tanlanadi. Yaqin 2 soatda broni bor stol ham band chiqadi. O'rinlar soni yetmasa ham tanlasa bo'ladi (stul qo'shiladi).

**«Keyinga bron»** da: avval kun va vaqt, keyin stol. `busy` ga tanlangan vaqt beriladi. `is_bookable: false` yoki `seats` kishidan kam stol tanlanmaydi. Stol tanlash **ixtiyoriy**: «Farqi yo'q» bosilsa, stolni operator beradi.

### 3.4. «O'tirdim»

`POST /tablet/seat`

```json
{ "table_id": 14, "guests": 3 }
```

Javob (201):

```json
{
  "message": "Guest seated",
  "reservation": {
    "id": 210, "status": "seated", "guests": 3,
    "reserved_at": "2026-12-28T10:12:00.000Z",
    "table": { "id": 14, "label": "5", "seats": 4, "hall_id": 3, "hall_name": "Terrasa" }
  }
}
```

- Tugma bosilgach uni darhol o'chiring: ikki marta ketmasin.
- Muvaffaqiyat: **«Xush kelibsiz! 5-stol sizniki»**, «Menyuni ochish» va kichik **«Xato bosdim»**.
- «Xato bosdim»: `POST /tablet/reservations/210/undo`, tanasiz. Faqat **5 daqiqa** ichida va faqat shu planshetdan.
- Mehmon ketganda stolni **operator** bo'shatadi, ilovada bunday tugma yo'q.

### 3.5. Keyinga bron

1. Kun: bugundan 30 kun oldinga.
2. Vaqt: 30 daqiqalik qadam (`19:00`, `19:30`), **kamida 30 daqiqadan keyin**. Ro'yxat **07:00–23:30**. Server ish vaqtiga tushmaydigan vaqtga 400 qaytaradi, `message` ni ko'rsating.
3. Stol (ixtiyoriy), 3D zaldan.
4. **Ism** va **telefon**. Kod yuborilmaydi, login yo'q.

`POST /tablet/bookings`

```json
{
  "table_id": 14,
  "reserved_at": "2026-12-30T19:00:00+05:00",
  "guests": 4,
  "full_name": "Ali",
  "phone": "+998901234567",
  "comment": "Tug'ilgan kun"
}
```

`table_id` va `comment` shart emas: bo'lmasa **maydonni umuman yubormang**. Vaqt doim `+05:00` bilan.

Javobda `status: "pending"`. Ekranda **«Bron yuborildi. Operator tasdiqlaydi»** deb yozing, «tasdiqlandi» demang. Operator panelida ovoz chiqadi, u shu raqamga qo'ng'iroq qilishi mumkin.

Ekran yopilgach yoki 60 soniya tegilmasa, **ism va telefonni tozalang**: keyingi mehmon ko'rmasin.

### 3.6. Panelda qanday ko'rinadi

Bunday yozuvda **«Planshetdan: Planshet 5»** belgisi turadi. Ilova buning uchun hech narsa yubormaydi, server kalitdan biladi.

### 3.7. Xatolar

```json
{ "statusCode": 409, "error": "TableSeated", "message": "Bu stolda hozir mehmon o'tiribdi. ..." }
```

`message` matn **yoki matnlar ro'yxati** bo'lishi mumkin.

| Kod | `error` | Nima qilish |
|---|---|---|
| 400 | — | `message` ni ko'rsating |
| 401 | `TabletUnknown` | Xodim qayta ulaydi (2-bo'lim) |
| 409 | `TableSeated` | «Bu stol band. Boshqasini tanlang», bandlikni qayta so'rang |
| 409 | `TableBooked` | «Bu stol yaqin vaqtga bron qilingan», bandlikni qayta so'rang |
| 409 | `TooLate` | «Xodimga ayting» |
| 429 | — | «Birozdan keyin urinib ko'ring». Bir raqamda 3 tagacha faol bron |
| boshqa | — | `message` ni ko'rsating |

Javob kelmay internet uzilsa, **o'zingiz qayta yubormang**: so'rov serverga yetgan bo'lishi mumkin. Bandlikni qayta so'rang va mehmonga «Stol belgilanganini xodimdan so'rang» deb ayting.

`GET /ordering` da `booking.is_open` `false` bo'lsa, kafe bronni to'xtatgan: «Keyinga bron» ni yashiring va `booking.message_uz` (yoki `message_ru`) bo'lsa ko'rsating. «Hozir o'tiramiz» ishlayveradi.

## 4. 3D zal

![Holatlar](3d-holatlar.jpg)

`mondi-hall.html` — saytdagi 3D zalning o'zi, bitta faylda (607 KB). Uni `app/src/main/assets/` ga qo'ying va `WebView` da oching. **Internetsiz ham ishlaydi**, tashqi manzilga murojaat qilmaydi. Zal ma'lumotini ilova beradi, shuning uchun panelda zal o'zgarsa faylni almashtirish kerak emas.

> **2026-12-29: `mondi-hall.html` yangilandi.** 2.6.2 dagi fayl planshetda sekin edi (aylantirganda ~11–15 kadr/s). Yangisi tinch turganda umuman chizmaydi, aylantirganda yengilroq, sekin qurilmada aniqlikni o'zi pasaytiradi. Buyruqlar va hodisalar **o'zgarmagan**: `assets` dagi faylni almashtirish kifoya. Keyingi versiya: `versionCode` 13 yoki undan katta.

### 4.1. Ulash (Compose)

```kotlin
class HallBridge(private val onEvent: (JSONObject) -> Unit) {
    // Bu metod asosiy oqimda chaqirilmaydi
    @JavascriptInterface
    fun onEvent(json: String) {
        Handler(Looper.getMainLooper()).post { onEvent(JSONObject(json)) }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun HallView(onReady: (WebView) -> Unit, onEvent: (JSONObject) -> Unit, modifier: Modifier = Modifier) {
    AndroidView(
        modifier = modifier,
        factory = { ctx ->
            WebView(ctx).also { web ->
                web.settings.javaScriptEnabled = true
                web.setBackgroundColor(Color.TRANSPARENT) // android.graphics.Color
                web.addJavascriptInterface(HallBridge { e ->
                    if (e.getString("type") == "ready") onReady(web)
                    onEvent(e)
                }, "MondiApp")
                web.loadUrl("file:///android_asset/mondi-hall.html")
            }
        },
        onRelease = { it.destroy() },
    )
}
```

Ko'prik nomi aynan **`MondiApp`** bo'lsin. Bu `WebView` da boshqa sahifa ochmang.

### 4.2. Ilova → 3D

`web.evaluateJavascript("MondiHall....", null)` bilan, **`ready` kelgandan keyin**:

| Buyruq | Vazifasi |
|---|---|
| `MondiHall.load(<GET /halls javobi>)` | Zallarni berish. Ikkinchi parametr: qaysi zal ochilsin (`id`) |
| `MondiHall.hall(3)` | Boshqa zalga o'tish |
| `MondiHall.set({mode:'seat', guests:3, busy:[14,16], selected:null})` | Holat. Faqat o'zgarganini yuborsa ham bo'ladi |
| `MondiHall.view('top')` / `view('3d')` | Tepadan yoki 3D |
| `MondiHall.zoom(1.35)` / `zoom(0.74)` | «+» va «−» |
| `MondiHall.night(true)` | Kechki yorug'lik (ixtiyoriy) |
| `MondiHall.awake(false)` | Ekran yopilganda, batareya uchun |

`mode`: `seat` — hozir o'tirish, `book` — bron (o'rni kam stollar xira bo'ladi). `busy` — `table_ids` ning o'zi. `selected` — tanlangan stol `id` si.

### 4.3. 3D → ilova

| `type` | Qachon | Maydonlar |
|---|---|---|
| `ready` | Sahna tayyor | — |
| `loaded` | Zallar qabul qilindi | `halls: [{id, name}]`, `hall_id` |
| `table` | Stol bosildi | `id`, `label`, `seats`, `hall_id`, `hall_name`, `state` |
| `fail` | 3D ochilmadi | — → stollar ro'yxatini ko'rsating |

`state`: `free` — tanlang va `set({selected: id})` yuboring; `busy` — «Bu stol band»; `small` — «Bu stolga joy yetmaydi».

3D o'zi hech narsani tanlamaydi, faqat bosilganini aytadi.

### 4.4. Ko'rinishi

![Tepadan](tepadan.jpg)
![Kechqurun](kechqurun.jpg)

- Barmoq bilan surilsa aylanadi, ikki barmoq bilan yaqinlashadi.
- 3D ga ekranning kamida yarmini bering.
- Orqa fon shaffof, ostiga ilova foni yoki shu gradient: markazi tepa-o'rtada, `#FFFFFF` → `#E6F3F6` (55%) → `#CFE5EA`.

| Belgi | Rang |
|---|---|
| Bo'sh | `#007A97` |
| Band | `#8B9AA0` |
| Joy kam | `#D5E1E5` |
| Sizning stolingiz | `#EF7D1A` |
| Tanlangan stol qatori: fon / matn | `#FFF3E6` / `#7A3D06` |

### 4.5. `GET /halls`

```json
[{
  "id": 3, "name": "Terrasa", "sort": 2, "width": 1500, "length": 1000,
  "floor": "wood", "walls": "low", "wall_color": null, "is_public": true,
  "items": [
    { "id": 79, "kind": "table", "x": 300, "y": 400, "width": 110, "depth": 60, "rotation": 270,
      "label": "16", "seats": 4, "shape": "rect", "is_bookable": true, "style": null, "color": null }
  ]
}]
```

Ilovaga faqat `kind: "table"` larning `id`, `label`, `seats`, `is_bookable` maydonlari kerak (ro'yxat uchun). Qolgani 3D uchun, uni **o'zgartirmasdan** `load` ga bering.

## 5. Internet bor va yo'q payt

| Narsa | Qayerdan | Internetsiz |
|---|---|---|
| Menyu, rasmlar, dizayn | xotira | ishlaydi |
| Zallar va stollar joylashuvi | xotira, o'zi yangilanadi | ko'rinadi |
| Qaysi stol band | **faqat server** | **ko'rsatilmaydi** |
| «O'tirdim» va bron | **faqat server** | **ishlamaydi** |

- **Zallar o'zi yangilansin.** Panelda zal, terrasa yoki balkon o'zgarsa, ilova yangisini «Yangilash» tugmasisiz olsin: ilova ochilganda, internet qaytganda (`ConnectivityManager.NetworkCallback`) va «Stol tanlash» ochilganda. Javobdagi `ETag` ni `If-None-Match` da yuboring, 304 kelsa o'zgarish yo'q.
- **Bandlikni xotiraga yozmang.** Mijozlar saytdan ham bron qiladi, operator ham stol band qiladi: eski ro'yxat yolg'on ko'rsatadi. «Stol tanlash» ekrani ochiq turganda `GET /halls/busy` ni **20 soniyada bir** so'rang, ekran yopilsa to'xtating. Tez-tez so'ramang: kafedagi hamma qurilmaga bitta umumiy cheklov bor (daqiqasiga 600 so'rov).
- `at` ni URL uchun kodlang, `+` belgisi buziladi: `at=2026-12-30T19%3A00%3A00%2B05%3A00`.
- **Internet yo'q bo'lsa** «O'tirdim» va «Bron» o'chsin: «Internet yo'q. Stolni xodim belgilaydi». Bronni **navbatga qo'yib keyin yubormang**: u paytga stolni boshqa odam olgan bo'lishi mumkin.
- Tanlab turgan stol band bo'lib qolsa, tanlovni bekor qiling: «Bu stol hozirgina band bo'ldi».
- Zal o'zgarib, tanlangan stol yo'qolsa ham shunday.

## 6. Ilovaning o'zi yangilanishi

Planshetlar Device Owner, shuning uchun ilova o'zini **hech narsa so'ramasdan** yangilay oladi.

### 6.1. Tekshirish

`GET /tablet/app?version_code=9` (`BuildConfig.VERSION_CODE`), ilova ochilganda va keyin har soatda:

```json
{
  "update": {
    "version_code": 10,
    "version_name": "2.6.0",
    "file": "3f2a1b7c-....apk",
    "size": 2469566,
    "sha256": "9c1e...",
    "notes": "Stol tanlash qo'shildi"
  }
}
```

Yangisi bo'lmasa `{ "update": null }`.

### 6.2. Tartibi

1. `https://dev.mondicafe.uz/{file}` ni `cacheDir` ga yuklang. Uzilsa, keyingi tekshiruvda qaytadan.
2. Hajmi va **SHA-256** mos kelmasa, o'chirib tashlang va o'rnatmang.
3. **Mehmon ishlatayotganda o'rnatmang.** Ekranga 5 daqiqa tegilmaganda o'rnating. O'rnatish paytida ilova yopilib ochiladi.
4. `PackageInstaller` bilan o'rnating.
5. O'rnatilgach ilova o'zi ochilsin, **qulf (kiosk)** saqlansin.
6. Bitta versiya 3 marta o'rnatilmasa, 24 soat to'xtang: planshet aylanib qolmasin.

```xml
<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />

<receiver android:name=".InstallReceiver" android:exported="false" />
<receiver android:name=".UpdatedReceiver" android:exported="false">
    <intent-filter><action android:name="android.intent.action.MY_PACKAGE_REPLACED" /></intent-filter>
</receiver>
```

```kotlin
fun installUpdate(ctx: Context, apk: File) {
    val installer = ctx.packageManager.packageInstaller
    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
        setAppPackageName(ctx.packageName)
        if (Build.VERSION.SDK_INT >= 31)
            setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
    }
    val id = installer.createSession(params)
    installer.openSession(id).use { session ->
        session.openWrite("app.apk", 0, apk.length()).use { out ->
            apk.inputStream().use { it.copyTo(out) }
            session.fsync(out)
        }
        val mutable = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
        val result = PendingIntent.getBroadcast(
            ctx, id, Intent(ctx, InstallReceiver::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or mutable,
        )
        session.commit(result.intentSender)
    }
}

/** Natija: EXTRA_STATUS == STATUS_SUCCESS bo'lmasa, xato sanog'ini oshiring. */
class InstallReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (status != PackageInstaller.STATUS_SUCCESS) UpdateStore.failed(ctx, status)
    }
}

class UpdatedReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        ctx.startActivity(Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
```

### 6.3. Imzo kaliti — eng muhimi

Android yangi APK ni **faqat avvalgi kalit bilan imzolangan bo'lsa** o'rnatadi. Avval kalit bir marta almashgan (2.4.0 da) va ilovani o'chirib qayta o'rnatishga to'g'ri kelgan. Endi bunday bo'lmasin:

- Paket: `uz.ikpydev.menu_online`
- Hozirgi versiya: `versionCode 9` (2.5.1). Keyingisi **10 yoki undan katta**, har safar oshsin.
- Imzo sertifikatining SHA-256 i (2.5.1 niki):

```
6fef47c7f836473090c740b53cb8daec51dbcf9d4826180f32cccb034ca7750a
```

Tekshirish: `apksigner verify --print-certs app-release.apk`. Kalit faylini (`.jks`) va parolini zaxiralab qo'ying: yo'qolsa, hamma planshetni qo'lda qayta o'rnatish kerak bo'ladi.

### 6.4. Birinchi safar

Hozirgi 2.5.1 o'zini yangilay olmaydi. Shu imkoniyat bor birinchi versiya planshetlarga **USB orqali** o'rnatiladi, undan keyingilari o'zi keladi. APK ni backendchiga yuborasiz, u serverga qo'yadi.

## 7. Tekshirish

Serverda haqiqiy stollar turibdi. Sinovda ismga **TEST** deb yozing, «O'tirdim» dan keyin darhol «Xato bosdim» ni bosing va kafeni ogohlantiring.

- [ ] Xodim bir marta kirgach planshet ulanadi; xotirada admin tokeni qolmaydi.
- [ ] Odam soni oldindan tanlanmagan.
- [ ] Zallar almashadi, stol 3D da va ro'yxatda tanlanadi.
- [ ] Band stol tanlanmaydi, bosilsa sababi chiqadi.
- [ ] «O'tirdim» dan keyin stol saytda va panelda band bo'ladi, panelda «Planshetdan» belgisi turadi.
- [ ] «Xato bosdim» stolni bo'shatadi.
- [ ] Bron «Operator tasdiqlaydi» deb chiqadi; ism va telefon keyin tozalanadi.
- [ ] Saytda bron qilingan stol planshetda ham shu vaqtga band ko'rinadi.
- [ ] Internet o'chirilsa menyu ishlaydi, bron tugmalari o'chadi.
- [ ] Panelda zal o'zgarsa, internet bor planshetda o'zi yangilanadi.
- [ ] Yangi versiya o'zi o'rnatiladi, ilova qayta ochiladi, qulf saqlanadi.
- [ ] Buzuq yoki yarim yuklangan APK o'rnatilmaydi.
