# Mondi planshet ilovasi — mavzu (dizayn) API

Panelda admin dizaynni o'zgartirsa, planshet ham saytdagidek ko'rinishi kerak: ranglar, tabrik, qor kabi effekt, fon va o'yinchoqlar. Hammasi **bitta so'rovdan** keladi: `GET /theme`.

Login, menyu, rasmlar va internetsiz ishlash — `MOBILE_API.md` da. Mavzu bo'yicha **shu fayl** asosiy.

- API: `https://dev.mondicafe.uz/api`
- Namuna: https://mondicafe.uz
- Birga beriladi: `mondi-mavzu-rasmlar.zip` (13 ta o'yinchoq SVG, oq va moviy logo)

## Qisqacha: nima qilish kerak

- [ ] `GET /theme` ni o'qish va javobni planshet xotirasiga saqlash (1).
- [ ] Bugungi mavzuni tanlash (2) va butun ilova ranglarini almashtirish (3).
- [ ] Tabrik yozuvi va effekt (4).
- [ ] Admin tanlagan fon — `background` (5).
- [ ] O'yinchoqlar — `toys` (6).
- [ ] 7-bo'limdagi tekshiruvlardan o'tkazish.

## 1. `GET /theme`

Token kerak emas. 2026-12-25 dagi haqiqiy javob:

```json
{
  "mode": "manual",
  "theme": "new_year",
  "effects": true,
  "greeting_ru": null,
  "greeting_uz": null,
  "events": [],
  "background": { "from": "#007d9b", "to": "#00637c" },
  "toys": [
    { "kind": "candy", "x": 75.2, "y": 14, "size": 60, "color": null },
    { "kind": "snowflake", "x": 31.6, "y": 45.7, "size": 68, "color": null }
  ]
}
```

| Maydon | Turi | Ma'nosi |
|---|---|---|
| `mode` | `auto`, `manual`, `off` | Kalendar bo'yicha / admin tanlagan / bezaksiz |
| `theme` | matn yoki `null` | `manual` rejimidagi mavzu |
| `effects` | `true` / `false` | `false` — qor, barg kabi zarrachalar chizilmaydi |
| `greeting_ru`, `greeting_uz` | 80 belgigacha yoki `null` | `manual` rejimidagi tabrik |
| `events` | ro'yxat | Admin belgilagan bayramlar: `{ id, theme, date_from, date_to, greeting_ru, greeting_uz }`, sana `YYYY-MM-DD` |
| `background` | `null` yoki `{ from, to }` | Birinchi ekran foni (5) |
| `toys` | ro'yxat, 24 tagacha | Birinchi ekrandagi o'yinchoqlar (6) |

**Qachon so'raladi:** birinchi login paytida va «Yangilash» bosilganda, menyu bilan birga. Javob xotiraga yoziladi, keyin internet shart emas. Ilova ochilganda internet bo'lsa, fonda ham so'rash mumkin (faqat o'qish, mehmonga xato ko'rsatilmaydi). Panelda saqlangach, yangisi 1 daqiqagacha kechikishi mumkin. `ETag` bor: `If-None-Match` ga 304 kelsa, o'zgarish yo'q.

**Chidamlilik:** notanish maydonni tashlab keting, `background` yoki `toys` kelmasa — `null` va `[]` deb oling. Javob 8 soniyada kelmasa, saqlangan nusxa bilan ishlang.

## 2. Bugungi mavzuni tanlash

Bu **ilovaning ichida**, internetsiz hisoblanadi. Ilova ochilganda va Toshkent vaqti bilan yarim tunda (UTC + 5 soat) qayta hisoblang.

```kotlin
fun pickTheme(s: ThemeSettings, today: LocalDate): Picked {
    if (s.mode == "off") return Picked("default", greeting = null, effect = null, background = null, toys = emptyList())

    val theme: String
    var ru: String? = null
    var uz: String? = null
    if (s.mode == "manual" && isKnown(s.theme)) {
        theme = s.theme!!; ru = s.greeting_ru; uz = s.greeting_uz
    } else {                                   // auto yoki manual + notanish mavzu
        val e = s.events.firstOrNull { isKnown(it.theme) && it.date_from <= today && today <= it.date_to }
        if (e != null) { theme = e.theme; ru = e.greeting_ru; uz = e.greeting_uz }
        else theme = fixedHoliday(today) ?: seasonOf(today.monthValue)
    }
    // Bittasi yozilgan bo'lsa, ikkala tilda o'sha. Hech biri yo'q bo'lsa — mavzuning o'z tabrigi (jadvalda)
    val greeting = if (ru.isNullOrBlank() && uz.isNullOrBlank()) standardGreeting(theme)
                   else Greeting(ru = ru.orIfBlank(uz), uz = uz.orIfBlank(ru))
    return Picked(theme, greeting, if (s.effects) effectOf(theme) else null, s.background, s.toys)
}
```

`orIfBlank` — birinchisi bo'sh bo'lsa ikkinchisini oladigan yordamchi funksiya. Saqlangan javob umuman bo'lmasa — `mode = "auto"`, `effects = true`, qolgani bo'sh deb hisoblang.

| Mavzu | O'zi qachon yonadi | Effekt | Tabrik UZ / RU |
|---|---|---|---|
| `default` | `mode = off` | — | — |
| `winter` | dekabr – fevral | qor | — |
| `spring` | mart – may | gulbarglar | — |
| `summer` | iyun – avgust | yorug'lik dog'lari | — |
| `autumn` | sentabr – noyabr | barglar | — |
| `new_year` | 20-dekabr – 10-yanvar | qor | Yangi yil muborak! / С Новым годом! |
| `valentine` | 13–14-fevral | yuraklar | Sevishganlar kuni muborak! / С Днём влюблённых! |
| `women_day` | 6–8-mart | gulbarglar | 8-mart muborak! / С 8 Марта! |
| `navruz` | 18–24-mart | gulbarglar | Navro‘z muborak! / С праздником Навруз! |
| `independence` | 30-avgust – 1-sentabr | konfetti | Mustaqillik bayrami muborak! / С Днём независимости! |
| `ramadan` | faqat `events` yoki `manual` | yulduzlar | Ramazon muborak! / Рамазан муборак! |
| `eid` | faqat `events` yoki `manual` | yulduzlar | Hayit muborak! / С праздником Хайит! |

Sanalarda birinchi va oxirgi kun ham kiradi. `new_year` yil almashishidan o'tadi: sana ≥ 20-dekabr **yoki** ≤ 10-yanvar. Bayram fasldan ustun.

## 3. Mavzu ranglari

Ranglar API da kelmaydi, ilovaga kiritib qo'yiladi. Ekranlarda rangni to'g'ridan-to'g'ri yozmang, faqat **rol nomi** bilan ishlating. Mavzu o'zgarsa, ranglar 600 ms da silliq almashsin.

| Rol | Nimaga |
|---|---|
| `teal` | Birinchi ekran gradientining tepasi, tanlangan maydon ramkasi |
| `tealStrong` | Faol tugma va bo'lim (ustida oq matn) |
| `tealDeep` | Bosilgan holat, tabrik yozuvi foni |
| `heroGlow`, `heroMid`, `heroEnd` | Birinchi ekran: yorug'lik, o'rtasi, pasti |
| `page`, `tint`, `line` | Sahifa foni, rasm ostidagi och fon, ramkalar |
| `warm` | Urg'u: nuqtalar, «Yangi» belgisi |

Hamma mavzuda bir xil: matn `#06303D`, ikkinchi darajali matn `#45656F`, kartochka `#FFFFFF`.

| Mavzu | teal | tealStrong | tealDeep | heroGlow | heroMid | heroEnd | page | tint | line | warm |
|---|---|---|---|---|---|---|---|---|---|---|
| `default` | `#0093B5` | `#007A97` | `#00586E` | `#2CBCDC` | `#007D9B` | `#00637C` | `#F1F8FA` | `#DFF0F4` | `#D3E5EA` | `#FFB672` |
| `winter` | `#2F7FB8` | `#1F6AA5` | `#174F80` | `#8FD0F2` | `#2A70A8` | `#1C4F86` | `#F0F6FB` | `#DEECF7` | `#D0E1EE` | `#FFB672` |
| `spring` | `#12A388` | `#0B7D6C` | `#075C52` | `#86E3BB` | `#0E8A78` | `#0B6F6A` | `#F1F9F5` | `#DCF3E8` | `#CDE8DB` | `#FFB0C4` |
| `summer` | `#00A3B8` | `#007A97` | `#00586E` | `#FFD98A` | `#00829D` | `#006F8A` | `#F3F9F8` | `#DCF3F2` | `#CDE8E6` | `#FFC65C` |
| `autumn` | `#C06A2B` | `#A4521C` | `#7A3C14` | `#F5B866` | `#A9571F` | `#7C3F1F` | `#FBF6EF` | `#F6E7D3` | `#ECDCC6` | `#FFC46B` |
| `new_year` | `#138A72` | `#0C6B5E` | `#084A45` | `#36B596` | `#0F5A55` | `#0A3140` | `#F0F7F5` | `#DBEFE9` | `#CBE3DC` | `#FFD166` |
| `valentine` | `#D2456B` | `#B62D55` | `#8A1F41` | `#FFA3BA` | `#B93660` | `#8D2447` | `#FDF3F5` | `#FADFE6` | `#F1D0D9` | `#FFC2A8` |
| `women_day` | `#D65A96` | `#B03A7C` | `#84285E` | `#FFB8D5` | `#B84584` | `#8F2F6C` | `#FDF3F8` | `#F9DFEC` | `#F0D0E0` | `#FFD08A` |
| `navruz` | `#2C9A4B` | `#1F7D3C` | `#165C2E` | `#BDE673` | `#238546` | `#156B45` | `#F3F9EF` | `#E1F2D8` | `#D2E7C8` | `#FFD15C` |
| `independence` | `#0A7FC2` | `#0A6CAB` | `#084F80` | `#4CCAF2` | `#0D86A6` | `#1E9A52` | `#F0F7FC` | `#DCEDF9` | `#CDE1F0` | `#FFB672` |
| `ramadan` | `#4A45A8` | `#3D3A8F` | `#2B2A66` | `#7D70D6` | `#2B2A66` | `#14143A` | `#F3F2FB` | `#E4E2F6` | `#D6D3EE` | `#FFD166` |
| `eid` | `#12906E` | `#0C6B52` | `#084A3B` | `#5BD9A8` | `#0F7A5C` | `#0A4A3C` | `#F0F8F4` | `#DBF0E6` | `#CAE4D8` | `#FFD166` |

**Birinchi ekran foni:** 160° gradient — `teal` (0%) → `heroMid` (55%) → `heroEnd` (100%), ustida markazdan o'ngroqda katta yumshoq `heroGlow` yorug'ligi.

## 4. Tabrik va effekt

- **Tabrik:** birinchi ekrandagi sarlavha ustida yumaloq yozuv. Foni `tealDeep` (80%), matni oq, chapida `warm` rangli uchqun. Tabrik yo'q bo'lsa, yozuv ham yo'q, bo'sh joy qolmasin.
- **Effekt** faqat birinchi ekranda. 1440×900 ekranga zarrachalar soni: qor 200, gulbarg 62, barg 44, yurak 38, konfetti 84, yulduz 76, yorug'lik 34. Boshqa ekranda yuzaga mutanosib, jadvaldagining 42% idan kam va 140% idan ko'p emas.
- **Planshet qizib ketmasligi uchun:** 30 kadr/soniyadan oshmasin, har bir shakl bir marta rasmga chizilib, keyin tayyor rasm ishlatilsin, birinchi ekran ko'rinmasa yoki ilova yopiq bo'lsa animatsiya to'xtasin.
- Tizimda «animatsiyasiz» yoqilgan bo'lsa, zarracha va tebranish yo'q.
- **Qo'shimcha bezaklar** (xohishga ko'ra): `new_year` da kategoriyalar lentasi ostida lampochkalar, qishda lenta ustida qor chizig'i.

## 5. Fon — `background`

`null` — mavzuning o'z foni. Berilgan bo'lsa **faqat birinchi ekran foni** o'zgaradi, qolgan ekranlar mavzu ranglarida qoladi. `mode = off` da hisobga olinmaydi.

1. `from = #007d9b` va `to = #00637c` bo'lsa (katta-kichik harf farqsiz) — `default` ranglarini aynan oling: tepa `#0093B5`, yorug'lik `#2CBCDC`, o'rta `#007D9B`, past `#00637C`. **Hozir serverda aynan shu turibdi.**
2. Boshqa rang bo'lsa, oq matn o'qilishi uchun kerak bo'lsa qoraytiring:

```kotlin
// Kanallar kasr son bo'lib qoladi. Yorqinlik har safar butun songa yaxlitlangan rangdan hisoblanadi.
fun readable(c: Rgb): Rgb {
    var rgb = c
    repeat(40) { if (luminance(rgb.rounded()) <= 0.18) return rgb.rounded(); rgb = rgb * 0.93 }
    return rgb.rounded()
}
// luminance (WCAG): v = kanal / 255; v <= 0.03928 -> v / 12.92, aks holda ((v + 0.055) / 1.055)^2.4
// natija = 0.2126 R + 0.7152 G + 0.0722 B
```

3. `heroMid = readable(from)`, `heroEnd = readable(to)`.
4. `heroGlow` = `heroMid` + 38% oq. Gradient tepasi = `heroMid` + 14% oq. Aralashtirish: `a + (255 − a) × ulush`, yaxlitlanadi.

Natija aynan shunday chiqishi kerak:

| `from` → `to` | tepa | yorug'lik | o'rta | past |
|---|---|---|---|---|
| `#b3202e` → `#5c0f1c` | `#be3f4b` | `#d0757d` | `#b3202e` | `#5c0f1c` |
| `#1d3557` → `#0b132b` | `#3d516f` | `#738297` | `#1d3557` | `#0b132b` |
| `#ffd166` → `#f4a261` | `#968151` | `#b3a482` | `#856d35` | `#9e693f` |
| `#ffffff` → `#e0e0e0` | `#878787` | `#a8a8a8` | `#737373` | `#757575` |

## 6. O'yinchoqlar — `toys`

Ro'yxatdagi tartibda chiziladi, keyingisi oldingisining ustida. Mavzuga bog'liq emas: mavzu almashsa ham qoladi. `mode = off` da ko'rinmaydi.

| Maydon | Ma'nosi |
|---|---|
| `kind` | Turi. Notanish bo'lsa, tashlab keting |
| `x`, `y` | Birinchi ekranning eni va bo'yidan foiz, 0–100, **kasr son** bo'ladi |
| `size` | 1440 kenglikdagi ekranda o'yinchoq eni, 28–200. Planshetda: `max(size × ekran_eni_dp / 1440, size × 0.6)`. Bo'yi SVG nisbatida |
| `color` | `null` — o'z rangi. `#rrggbb` — SVG dagi «asosiy rang»ga teng hamma joyni shu rangga almashtiring |

| `kind` | SVG o'lchami | Asosiy rang | Harakati |
|---|---|---|---|
| `bauble` | 60×60 | `#e63946` | ipda osilgan, tebranadi |
| `bell` | 60×62 | `#ffd166` | ipda osilgan, tebranadi |
| `lantern` | 40×68 | `#ffd98a` | ipda osilgan, tebranadi |
| `star` | 60×60 | `#ffd166` | miltillaydi, 2,8 s |
| `snowflake` | 60×60 | `#ffffff` | aylanadi, 26 s da bir marta |
| `gift` | 60×60 | `#e63946` | qimirlamaydi |
| `tree` | 60×78 | `#1f9d6b` | qimirlamaydi |
| `snowman` | 60×78 | `#e63946` | pastki nuqtasi atrofida ±4° |
| `candy` | 46×78 | `#e63946` | pastki nuqtasi atrofida ±4° |
| `flower` | 60×60 | `#ffb0c4` | pastki nuqtasi atrofida ±4° |
| `heart` | 60×56 | `#ff5d8a` | tepaga-pastga 20dp |
| `balloon` | 50×100 | `#5ad1ff` | tepaga-pastga 20dp |
| `moon` | 60×60 | `#ffd98a` | tepaga-pastga 20dp |

- **Osilganlar** (`bauble`, `bell`, `lantern`): ekran tepasidan `x` nuqtada oq ip (1,5dp, 55%) tushadi, o'yinchoqning **pastki cheti** `y` balandlikda turadi. Ip bilan birga ±4,5° tebranadi, 4–6 s.
- **Qolganlari:** o'yinchoqning **markazi** (`x`, `y`) nuqtada.
- **Qatlamlar pastdan tepaga:** fon → mavzu bezagi → kofe piyolasi → o'yinchoqlar → matn va tugmalar → zarrachalar. O'yinchoq matnni yopmaydi va bosishni ushlamaydi.

**Namuna:** `candy`, `x` 75.2, `size` 60, ekran eni 1280dp → eni 53dp, bo'yi 90dp, markazi chapdan 963dp.

## 7. Tekshirish

| `GET /theme` javobi | Sana | Natija |
|---|---|---|
| `mode: off` | istalgan | `default`, tabrik, effekt va o'yinchoq yo'q, oddiy fon |
| `auto`, `events: []` | 25.12 | `new_year`, qor, «Yangi yil muborak!» |
| `auto`, `events: []` | 15.01 | `winter`, qor, tabrik yo'q |
| `auto`, `events: []` | 08.03 | `women_day`, gulbarglar |
| `auto`, bugunga `ramadan` | bugun | `ramadan`, yulduzlar |
| `manual`, `autumn` | 25.12 | `autumn`, barglar |
| `manual`, `greeting_ru: "A"`, `greeting_uz: null` | istalgan | ikkala tilda «A» |
| `manual`, notanish mavzu | 25.12 | `auto` dagidek: `new_year` |
| `effects: false` | istalgan | zarracha yo'q, rang va tabrik joyida |
| `background: #b3202e → #5c0f1c` | istalgan | birinchi ekran qizil, menyu mavzu rangida |
| `background` va `toys` yo'q | istalgan | ilova ishlaydi, mavzu foni, o'yinchoq yo'q |

- [ ] Panelda fon, o'yinchoq yoki mavzu o'zgartirilib saqlansa, 1 daqiqadan keyin «Yangilash» bosilganda planshetda ham o'zgaradi.
- [ ] Internet o'chirilsa ham oxirgi mavzu saqlanib turadi.
