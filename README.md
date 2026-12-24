# Bozor Qiroli

Mobil brauzer uchun **2–4 o‘yinchi** onlayn savdo simulyatori: do‘stlaring bilan bitta bozorga kirasiz, do‘kon ochasiz, narx qo‘yib savdo qilasiz va 7 kundan so‘ng kim qirol bo‘lishini aniqlaysiz.

- **Mijoz:** Vite + sof JavaScript (ES modullar) + Three.js (3D bozor ko‘chasi uchun). Tashqi rasm/shrift yuklanmaydi.
- **Server:** Node.js + Express + Socket.IO. Xona holati, 3D ko‘chadagi joylashuv, harakat, pul, ombor, taymer va natijalar faqat serverda hisoblanadi.
- **Til:** butun interfeys, tugmalar va xatolar — o‘zbek lotin yozuvida.
- **Ko‘rinish:** yorqin multfilm bozori uslubi — iliq palitra, yumaloq shrift, katta 3D tugmalar, ikonkalar, yumshoq animatsiyalar va WebAudio bosish tovushlari (tashqi rasm/shrift/audio fayllarsiz).
- **Holat:** **6-bosqich tugallandi** (doimiy hisoblar, Supabase Postgres, tangalar, reyting va top-50, ichiga kirib bo‘ladigan 3D «Moda uyi» do‘koni). 1–3-bosqich o‘yinlari o‘zgarishsiz ishlaydi.

---

## 1. Hozir nima ishlaydi (1–6-bosqich)

### Profil
- Ism (2–20 belgi) va familiya (2–24 belgi) kiritiladi; xatolar maydon ostida o‘zbekcha ko‘rsatiladi.
- Rasm: **Kamera** yoki **Galereya** orqali tanlanadi va telefonda avtomatik **128×128 px JPEG** qilib kesiladi; yoki 8 ta tayyor rasmdan biri tanlanadi.
- Ro‘yxatdan o‘tish yo‘q. Profil shu qurilmada `localStorage`da saqlanadi va «Profilni tahrirlash» orqali keyin o‘zgartiriladi (ism, familiya, rasm darhol ro‘yxat va lobbida yangilanadi).

### Xonalar
- **Xona ochish:** nom (3–28 belgi), ixtiyoriy parol (4–24 belgi), o‘yinchi soni (2/3/4).
- **Jonli ro‘yxat:** xona nomi, egasi, 4 harfli kod, band/maksimal joy soni, parol qulfi belgisi. To‘lgan yoki boshlangan xonalar o‘chirilgan holda ko‘rinadi.
- **Kirish usullari:** ro‘yxatdagi kartani bosish, 4 harfli kodni kiritish yoki taklif havolasi (`?xona=CODE`).
- **Parol:** serverda `scrypt` hash + salt ko‘rinishida saqlanadi va **hech qachon** boshqa o‘yinchilarga yuborilmaydi; ro‘yxatda faqat `hasPassword` belgisi bor.
- To‘la, boshlangan, topilmagan xonaga kirish va noto‘g‘ri parol serverda rad etiladi; xabarlar o‘zbekcha.
- Kod 4 harfdan iborat (`I`, `O` ishlatilmaydi), katta-kichik harf farqi yo‘q.

### Lobbi
- 2/3/4 o‘yinchi uchun joylar kartochkalari: rasm, ism-familiya, «Siz», «Egasi», «Bot» belgilari, tayyorlik va aloqa holati.
- **Tayyorman** tugmasi; tayyorlik darhol hammaga ko‘rinadi.
- **Egasi** boshqa o‘yinchini chiqarishi, bo‘sh joyga bot qo‘shishi va hamma tayyor bo‘lganda o‘yinni boshlashi mumkin. Boshlashda bo‘sh joylar avtomatik botlar bilan to‘ldiriladi.
- **Chat:** 160 belgigacha, 60 xabar tarixi, 350 ms yuborish chegarasi, tizim xabarlari; matn HTML sifatida emas, oddiy matn sifatida chiqariladi.
- **Uzilish:** aloqa uzilsa joy **60 soniya** saqlanadi, kartada qayta ulanish taymeri ko‘rinadi. Shu vaqt ichida sahifa yangilansa yoki aloqa qaytsa, o‘yinchi `sessionStorage`dagi maxfiy token bilan o‘z joyiga qaytadi. 60 soniya o‘tsa joy bo‘shaydi; egasi chiqib ketsa boshqaruv boshqa odamga o‘tadi; odam qolmasa xona o‘chadi.
- Bir xil token boshqa oynada ishlatilsa, eski oyna «boshqa oynadan kirildi» xabari bilan lobbidan chiqariladi.

### 3D bozor ko‘chasi va birgalikdagi harakat (2-bosqich)
- Xona egasi o‘yinni boshlashi bilan lobbi o‘rnini **3D bozor ko‘chasi** egallaydi: markazda favvora va gulzor, atrofda do‘konlar (gumbazli peshtoqlar, chodirlar, chiroqlar), savdo rastalar, archalar, daraxtlar, skameykalar, chiroq ustunlari, kamalak bayroqchalar va ufqda shahar silueti. Hammasi primitiv geometriyadan (low-poly) yasalgan; teksturalar brauzer canvas’ida chiziladi — tashqi fayl yuklanmaydi.
- Har bir o‘yinchi (va bot) o‘ziga xos **3D qahramon** bilan sahnada turadi: rasm/avatar ranglariga mos kiyim, yuradigan oyoq-qo‘llar, yurish animatsiyasi. Ustida o‘zbekcha **ism belgisi** («Siz», «Egasi», «Bot» teglari, o‘qilmagan belgi) turadi; belgilar kamera orqasida qolsa yashiriladi.
- **Boshqarish:**
  - Telefonda: chap pastdagi **virtual joystik**ni barmoq bilan suring; o‘ng pastdagi tugma odatda **Sakra**, auktsion yoki rasta yonida esa **Auktsion / Rasta** (bosib panel ochiladi/yopiladi).
  - Kompyuterda: **WASD** yoki **strelka** tugmalari (kameraga nisbatan yo‘nalish), **Space** — sakrash, **E** — yaqin ob’ekt amali (auktsion yoki o‘z rastasi paneli), **Shift** — Shift Lock rejimi (kamera yelka ortidan, sichqoncha qahramonni va kamerani aylantiradi, ekranda nishon ko‘rinadi; **Esc** chiqadi). Klaviatura fizik `event.code` bo‘yicha o‘qiladi, shuning uchun o‘zbek/kirill klaviatura tartibida ham ishlaydi. Oyna fokusdan chiqsa yoki sahifa yashirinsa, barcha tugmalar va joystik bo‘shatiladi.
  - **Kamera:** oddiy rejimda sahnani barmoq/sichqoncha bilan surib aylantirasiz (kompyuterda sichqoncha g‘ildiragi yoki telefonda ikki barmoq bilan chimchilash — yaqinlashtirish/uzoqlashtirish). Shift Lock rejimida sichqoncha harakati bevosita kamerani va qahramon yo‘nalishini boshqaradi. Kamera to‘siqlardan o‘tib ketmasligi uchun tekshiriladi.
- **Telefon ekrani:** o‘yin ochilganda brauzer imkon bersa **to‘liq ekran** va **landscape** rejimga o‘tishga urinadi; birinchi tegishda qayta uriniladi. Yon ekranga o‘tib bo‘lmasa yoki telefon tik turgan bo‘lsa, «Telefonni yon tomonga buring» eslatmasi ko‘rsatiladi. Barcha teginish nishonlari kamida 48 px, sahifa aylanmaydi va masshtablanmaydi.
- **Server vakolati:** harakat serverda 50 ms oraliqda hisoblanadi. Mijoz faqat yo‘nalish kiritmasini (`game:input`) yuboradi; server to‘siqlar (favvora, do‘konlar, rastalar, daraxtlar, ustunlar), devor chegaralari va tezlikni o‘zi tekshiradi, kirish normallashtiriladi, sekundiga 45 tadan ortiq kiritma rad etiladi, 320 ms kiritma kelmasa o‘yinchi to‘xtaydi. Server `game:state` ni barcha o‘yinchilarga tarqatadi (3 xona aniqlikda yaxlitlab).
- **Mijozda silliqlash:** o‘z harakatingiz darhol ko‘rinadi (bashorat), so‘ng server holati bilan moslashtiriladi; boshqa o‘yinchilar va botlar holati yumshoq lerp bilan harakatlanadi.
- **Botlar:** bo‘sh joylar boshlashda botlar bilan to‘ladi; ular favvora atrofidagi 8 nuqta bo‘ylab mustaqil sayr qiladi, to‘siqlarga urilmaydi.
- **O‘yin ichida chat:** o‘ng yuqoridagi **Chat** tugmasi chat panelini ochadi/yopadi (Escape ham yopadi). Yopiq bo‘lganda kelgan yangi odam xabarlari uchun tugmada qizil **o‘qilmagan xabarlar** belgisi chiqadi (tizim xabarlari uchun emas, 99+ gacha). Yuborilganda mobil qurilmada klaviatura yopiladi.
- **Chiqish/yopish:** egasida «Xonani yopish» (tasdiqdan so‘ng xona o‘chadi, hamma xonalar ro‘yxatiga qaytadi), mehmonda «Chiqish» (tasdiqdan so‘ng o‘yinchi xonadan chiqadi). Xona yopilganda, sizni chiqarishganda yoki boshqa oynadan kirilganda 3D sahna tozalanadi.
- **Aloqa:** o‘yin paytida aloqa uzilsa, yuqorida qizil ogohlantirish chiqadi; boshqa o‘yinchi uzilsa, uning qaytish taymeri ko‘rsatiladi. Ulanish qaytganda o‘yinchi 60 soniya ichida o‘z joyidan davom etadi (sahifa yangilansa ham). 3D sahna qayta yaratilmaydi.
- **WebGL bo‘lmasa:** sahna o‘rnida o‘zbekcha xato xabari va «Qayta urinish» tugmasi ko‘rsatiladi; o‘yin ekranidan chiqish baribir mumkin.

### Bozor o‘yini: auktsion, rasta va 7 kun (3-bosqich)

- **Maqsad:** 7 kun davomida savdogar bo‘lib ishlaysiz. Har kuni 45 soniya (testlarda qisqartiriladi); kun tugagach auktsion narxlari va lotlari yangilanadi. 7-kun oxirida **eng ko‘p puli** bo‘lgan o‘yinchi **Bozor Qiroli** bo‘ladi (teng pulda savdo tushumi, sotilgan dona va zaxira hisobga olinadi).
- **Auktsion:** koordinatalar `(4.8, 6.8)` atrofidagi auktsion peshtaxtasiga yaqinlashing, **E** (yoki telefonda amal tugmasi) ni bosing. Har bir tovar (Ziravorlar, Mevalar, Matolar, Nonlar) uchun kunlik 25 dona, 5 donalik lotlarda sotiladi; narx har kuni va xona kodiga qarab barqaror (deterministik) o‘zgaradi. Lotni olish pulni kamaytiradi va omborga 5 dona qo‘shadi (ombor sig‘imi 40 dona).
- **Rasta va tokcha:** har bir o‘yinchiga alohida rasta biriktirilgan (2–4-o‘yinchi uchun 4–7-rastalar). O‘z rastangizga yaqinlashib **E** ni bosing: ombordagi tovarni tokchaga qo‘yasiz (har tovar uchun tokcha sig‘imi 12 dona) va narxni **− / +** tugmalari bilan belgilaysiz (bozor narxidan 55%–180% gacha). Arzon narx xaridorni tez tortadi, qimmat narx ko‘proq foyda beradi.
- **NPC xaridorlar:** tokenlangan tovar bo‘lsa, xaridorlar rastaga kelib 1–3 dona sotib oladi; pul va savdo tushumi darhol o‘yinchiga qo‘shiladi, tokcha kamayadi. Xaridor tanlashi narx va qoldiq miqdorga bog‘liq. Bot savdogarlar ham auktsiondan olib, tokchaga qo‘yib, xaridorlarga sotadi.
- **Yordamchi interfeys:** yuqorida doim **kun / pul / taymer** ko‘rinadi. «**Hozir nima qilish kerak**» banneri keyingi vazifani va kun taymerini ko‘rsatadi, 3D sahnada yorqin o‘q auktsion yoki o‘z rastangiz oldiga olib boradi. Yaqin ob’ekt yonida «**E ni bosing**» (telefonda tugma) chaqiruvi chiqadi. Birinchi kirishda **30 soniyalik qo‘llanma** ochiladi (o‘tkazib yuborish mumkin), qadamlari o‘yin holatiga qarab yangilanadi.
- **Panel va natijalar:** auktsion/rasta paneli modal emas — yurib ketishingiz bilan yopiladi; **Esc** ham yopadi. O‘yin tugagach barcha boshqaruv yashirilib, **g‘olib va yakuniy reyting** ekrani chiqadi (savdo tushumi, sotilgan dona, zaxira va pul), u yerdan xonani yopish/chiqish mumkin.
- **Server vakolati:** pul, ombor, tokcha, narxlar, auktsion lotlari, xaridorlar, kunlar va g‘olib faqat serverda hisoblanadi (`game:auction:buy`, `game:stall:stock`, `game:stall:price`, `game:sale`). Amallar masofa va egalik bo‘yicha tekshiriladi; server `market.js` dagi umumiy qoidalardan foydalanadi.

### Hisoblar, tangalar, reyting va Moda uyi (6-bosqich)

- **Hisob (ixtiyoriy):** foydalanuvchi nomi (3–20 belgi: harflar, raqamlar, `_`) va parol (6–64 belgi) bilan ro‘yxatdan o‘tish/kirish mumkin. Mehmon bo‘lib o‘ynash avvalgidek qoladi. Hisob ochilganda joriy ism, familiya va rasm profil sifatida hisobga saqlanadi; profilni keyin tahrirlash ham hisobga yoziladi.
- **Parol va sessiya:** parollar serverda `scrypt` xesh + tuz bilan saqlanadi, ochiq parol hech qayerda yo‘q. Sessiya tokeni 30 kun amal qiladi, bazada faqat uning xeshi saqlanadi; brauzerda token `localStorage`da turadi va keyingi tashrifda hisob avtomatik tiklanadi. O‘yin paytida hisobga kirsangiz, hozirgi o‘yinchi darhol hisobga bog‘lanadi; hisobdan chiqsangiz — uziladi.
- **Ma’lumotlar bazasi:** bepul **Supabase Postgres** (`DATABASE_URL` muhit o‘zgaruvchisi orqali, faqat Render serverida). Server ishga tushganda `bq_accounts`, `bq_sessions`, `bq_inventory` jadvallarini o‘zi yaratadi. `DATABASE_URL` berilmasa (masalan, lokal testlarda) hisoblar xotirada ishlaydi va `/api/health` buni `accounts: "memory"` bilan ko‘rsatadi. Kalitlar mijoz kodida ham, repoda ham yo‘q.
- **Tangalar:** o‘yin pulidan (`so‘m`) butunlay alohida. Tangalar faqat serverda, o‘yin tugagach bir marta beriladi: 1–4-o‘rinlar uchun `config.js` dagi `rewards` bo‘yicha (g‘olibga ko‘proq). Agar o‘yinda faqat bitta odam bo‘lsa (qolganlari bot), tanga va reyting juda kam beriladi. Mehmonlar va botlar tanga olmaydi.
- **Reyting va top-50:** har bir yakunlangan o‘yin uchun o‘rin bo‘yicha reyting ballari qo‘shiladi; o‘yinlar soni, g‘alabalar, top-3, eng yaxshi o‘rin va yig‘ilgan tangalar statistika sifatida saqlanadi. **Reyting** tugmasi top-50 jadvalini, jami hisoblar sonini va o‘z o‘rningizni ko‘rsatadi (top-50 dan tashqarida bo‘lsangiz ham).
- **Moda uyi (4-do‘kon):** xaritadagi to‘rtinchi do‘kon endi ro‘yxat/modal emas — **ichiga kirib bo‘ladigan 3D do‘kon**. Eshikdan kirib, tokchalar oldiga yurasiz: orqa devorda — bosh kiyimlar (do‘ppi, salla, qalpoq, toj, olma), o‘ngda — kiyimlar (chapan, kashta, kostyum, xalat), chapda — 6 xil rang palitrasi. Tokcha oldida turganingizda ekran pastida **inventar peshtaxtasi** chiqadi: faqat shu tokcha buyumlari, narxi, egalik/kiyilgan holati va tanga balansi. Xarid qilinganda yangi buyum tokchaga sakrab tushadi va qahramon darhol kiyadi; egalikdagi buyumlar tokchada ko‘rinadi, kiyilgani yorqinroq turadi.
- **Server vakolati (Moda uyi):** `shop:purchase` va `shop:equip` amallari faqat o‘yin paytida, **Moda uyi ichida** va **aynan shu buyumning tokchasi zonasi oldida** bajariladi; narx va tanga serverda hisoblanadi. Tashqaridan, boshqa tokchadan yoki yetarli tanga bo‘lmasa — rad etiladi. HTTP `/api/shop/*` faqat xonadan tashqarida (masalan, profilda) zaxira yo‘l sifatida qoladi.
- **Kiyim qahramonda:** hisobli o‘yinchilar, shu jumladan botlar ham Moda uyi buyumlari bilan 3D sahnada yuradi; boshqa o‘yinchilar kiyim o‘zgarganini darhol ko‘radi.

### Barcha sozlamalar bitta joyda
O‘yin balansi, limitlar, kod alifbosi, taymerlar, chat chegaralari, hisob/mukofot qoidalari va saqlash kalitlari — [`config.js`](config.js) faylida. Server ham, mijoz ham shu faylni o‘qiydi. Moda uyi katalogi — [`cosmetics.js`](cosmetics.js), do‘kon geometriyasi — [`world.js`](world.js) (`FASHION_HOUSE`).

---

## 2. Talablar

- **Node.js 22.12 yoki yuqori** (Node 22/24 tavsiya etiladi) va npm.
- Zamonaviy mobil brauzer (Chrome/Safari). Kamera orqali rasm olish uchun brauzer **HTTPS** (yoki `localhost`) talab qiladi; oddiy HTTP’da galereyadan rasm tanlash ishlayveradi.
- O‘yin **landscape** (yotiq) telefonga moslashtirilgan. Telefon tik turgan bo‘lsa, aylantirish haqida eslatma chiqadi.

---

## 3. Kompyuterda ishga tushirish

```bash
npm install
npm run dev
```

- Brauzerda oching: `http://localhost:5173` (Vite; `/socket.io` va `/api` so‘rovlarini `127.0.0.1:3001`dagi serverga uzatadi).
- Server alohida: `npm run dev:server` (3001-port).
- Telefondan shu kompyuter bilan bir Wi-Fi’da sinash: `npm run dev` chiqargan «Network» manzilini telefonda oching (masalan `http://192.168.1.20:5173`). Kamera bu holatda ochilmasligi mumkin — galereya ishlaydi, yoki tunnel/HTTPS dan foydalaning.

Ishlab chiqarish rejimida lokal:

```bash
npm run build
npm start                # http://localhost:3001
# yoki portni o‘zgartirish: PORT=4000 npm start   (Windows PowerShell: $env:PORT=4000; npm start)
```

`npm start` bitta Node jarayoni sifatida `dist/` dagi tayyor mijozni, `/api/health` ni va Socket.IO ni birgalikda beradi.

---

## 4. Testlar

### Avtomatik server testlari (12 ta — 1-bosqich, 7 ta — 2-bosqich, 8 ta — 3-bosqich, 11 ta — 6-bosqich)

```bash
npm run test:stage1
npm run test:stage2
npm run test:stage3
npm run test:stage6
```

- **1-bosqich testlari** haqiqiy Socket.IO serverini vaqtincha ishga tushiradi (qayta ulanish muddati testda qisqartiriladi) va quyidagilarni tekshiradi: maydon validatsiyasi, parolning hech qayerda oshkor bo‘lmasligi, noto‘g‘ri/to‘g‘ri parol, to‘la xona, chat va uning chegaralari, tayyorlik, faqat egasi boshlashi, boshlangan xonaga kirishni rad etish, xonani yopish, bot qo‘shish/chiqarish, 60 soniyalik joy saqlash va token bilan qaytish, muddat o‘tgach joyning bo‘shashi, xona egasining o‘tishi, xonaning o‘chishi, yollanma botlar bilan to‘ldirish va bir xil tokenni boshqa oynada ishlatish.
- **2-bosqich testlari** serverni qisqa tick va qisqa ulanish muddati bilan ishga tushirib, 3D harakatni tekshiradi: boshlanganda hamma spawn nuqtalarida turishi va `game:state` tarqalishi (3 xona aniqlikda yaxlitlash), odam kiritmasi tezligi va to‘xtash, `inputTimeoutMs` dan keyin to‘xtash, favvora to‘sig‘i va devor bo‘ylab sirg‘alish, chegara devorlari, kiritma normallashtirilishi (100 emas, 1 tezlik), noto‘g‘ri sonlar va buzuq paketlar, sekundiga 45 kiritma chegarasi, botning 8 nuqta bo‘ylab to‘siqsiz sayri, aloqa uzilganda joy saqlanishi va token bilan qaytganda o‘sha joydan davom etish, xona yopilganda sikl to‘xtashi va resurslar bo‘shashi.
- **3-bosqich testlari** 2 odamli xonada to‘liq o‘yin kunini tekshiradi: boshlang‘ich pul/rasta/ombor/narx va auktsion lotlari, uzoqdan va begona rastada amal qilishni rad etish, buzuq so‘rovlar xavfsizligi, auktsiondan lot olish va lotning tugashi, tokchaga qo‘yish (qism va to‘liq) hamda to‘la tokcha, narx chegaralari, NPC xaridor kelib sotib olishi va pulning qo‘shilishi, kun almashinuvi va auktsion yangilanishi, 7-kun oxirida reyting/g‘olib va amallarning bloklanishi, bot savdogarning auktsiondan olib sotishi.
- **6-bosqich testlari** xotira ombori bilan ishlaydi (`DATABASE_URL` talab qilmaydi) va quyidagilarni tekshiradi: `/api/health` hisob ombori rejimi, Moda uyi katalogi, ro‘yxatdan o‘tish validatsiyasi + parol xeshi (ochiq parol yo‘q) + sessiya tokeni, kirish/chiqish va sessiyaning bekor qilinishi, profilni saqlash, HTTP xarid/kiyish qoidalari (tanga, egalik, `NOT_OWNED`, `ALREADY_OWNED`, `NOT_ENOUGH_COINS`), top-50 reyting va mehmon uchun `me=null`, mehmonni `account:link` bilan hisobga bog‘lash, Moda uyi eshigi/ichi/tokcha zonalari va serverning joylashuv bo‘yicha rad etishlari (`TOO_FAR`, `WRONG_SHELF`, `GAME_NOT_RUNNING`, `NOT_AUTHENTICATED`), 7 kunlik o‘yin yakunida tanga/reyting mukofoti (yakka odamga kam, 2 odamga to‘liq, bot/mehmonga yo‘q) hamda Moda uyining 3D geometriyasi (eshikdan kirish, devordan o‘tib bo‘lmasligi).

### Qo‘lda sinash — 6-bosqich (hisob, tangalar, reyting, Moda uyi)

1. Xonalar ekranida yuqoridagi hisob chizig‘ida **Hisobga kirish** yoki **Ro‘yxatdan o‘tish** ni bosing; yangi foydalanuvchi nomi va parol kiriting. Sahifani yangilang — hisob avtomatik tiklanadi.
2. **Moda uyi** (4-do‘kon)gacha yuring va eshikdan kiring. Pastda inventar peshtaxtasi chiqadi; tokchalar orasida yurganda faqat shu tokcha buyumlari ko‘rinadi.
3. Tokcha oldida turib buyum sotib oling — tanga yetmasa xabar chiqadi; yetarli bo‘lsa buyum tokchaga tushadi va qahramon kiyadi. Do‘stingizning ekranida ham kiyim yangilanadi.
4. O‘yin tugagach natijalar ekranida `+tanga · +reyting` mukofotingizni ko‘ring; **Reyting** tugmasida top-50 va o‘z o‘rningizni tekshiring.
5. Supabase ulangan bo‘lsa, sahifani yangilang yoki boshqa qurilmada kiring — tangalar, reyting, kiyimlar va egalik saqlanib qoladi.

### Qo‘lda sinash — 1-bosqich (2 ta qurilma yoki 2 ta brauzer oynasi)

1. Kompyuterda `http://localhost:5173` (yoki deploy havolasini) oching. DevTools → telefon rejimi, **844×390** yoki **667×375** landscape.
2. Profilni to‘ldiring: ism, familiya, rasm (galereya/kamera yoki tayyor rasm) → **Saqlash va boshlash**.
3. **Yangi xona ochish**: nom bering, parol qo‘ying (masalan `olma123`), 3 o‘yinchi tanlang → xona ochiladi.
4. Ikkinchi brauzer oynasida (yoki boshqa telefonda) havolani oching, o‘z profilingizni yarating. Ro‘yxatda xona qulf belgisi va `1/3` bilan ko‘rinadi.
5. Xonaga kiring: parol so‘raladi. Avval noto‘g‘ri parolni sinab xato xabarini ko‘ring, keyin to‘g‘risini kiriting.
6. Lobbi: ikkinchi o‘yinchida chatga xabar yozing — birinchisida darhol ko‘rinadi. Ikkalangiz ham **Tayyorman** ni bosing; egasida **Botlar bilan boshlash** faollashadi. Bosing — ikkalasida ham 3D bozor ko‘chasi ochiladi, bo‘sh joy bot bilan to‘ladi. Egasida **Xonani yopish** xonani o‘chirib, ikkalangizni ro‘yxatga qaytaradi.
7. **Taklif havolasi:** egasi «Taklif qilish» tugmasini bosadi va havolani nusxalaydi. Ikkinchi qurilma shu havolani (`...?xona=KOD`) ochsa, to‘g‘ridan-to‘g‘ri xonaga tushadi (parolli bo‘lsa, parol so‘raladi).
8. **Qayta ulanish:** mehmon lobbida turganida sahifani yangilang — qisqa «Xonaga qaytilmoqda…» dan so‘ng yana o‘sha xonaga qaytadi. Yoki telefonda internetni 60 soniyadan kamroq o‘chirib yoqing — qaytadi; 60 soniyadan oshsa, uning joyi bo‘shaydi va kartada taymer bilan «Aloqasiz» ko‘rinadi.
9. **Profilni tahrirlash:** xonalar ekranining o‘ng yuqoridagi profil chipini bosing, ism/rasmni o‘zgartiring, saqlang — darhol yangilanadi. «Bekor qilish» hech narsani o‘zgartirmaydi.

### Qo‘lda sinash — 2-bosqich (3D ko‘cha, 2 ta oyna)

1. Yuqoridagi kabi 2 kishi bilan xona ochib, ikkalangiz ham tayyor bo‘ling va egasi o‘yinni boshlasin. Ikkala oynada ham «Bozor darvozalari ochildi!» banneri bilan 3D ko‘cha yuklanadi (yuklanish paytida «Bozor ko‘chasi yuklanmoqda…» ko‘rinadi).
2. **Kompyuterda:** o‘yin maydoniga bir marta bosing, **W/A/S/D** yoki strelkalar bilan yuring — qahramon kameraga nisbatan harakatlanadi, oyoqlari qadam tashlaydi. Ikkinchi oynada ham birinchi o‘yinchining yurishi darhol ko‘rinadi.
3. **Telefonda:** chap pastdagi joystikni barmoq bilan torting; o‘ng pastdagi **Sakra** tugmasini bosing — qahramon sakrab, aylanadi. Sahifani barmoq bilan surib kamerani aylantiring, ikki barmoq bilan chimchilab (yoki g‘ildirak bilan) yaqinlashtiring. Kompyuterda sahifani sichqoncha bilan surib kamera aylantiriladi. O‘yin ochilganda telefon imkon bersa to‘liq ekran va landscape rejimga o‘tadi; tik ushlansa «Telefonni yon tomonga buring» eslatmasi chiqadi.
4. **To‘siqlar:** favvora, do‘konlar, rastalar, daraxtlar va ustunlar ichidan o‘tib bo‘lmaydi; devor bo‘ylab sirg‘alib yoniga o‘tish mumkin. Ko‘cha chegarasidan tashqariga chiqib bo‘lmaydi.
5. **Bot:** bo‘sh joyga qo‘shilgan bot favvora atrofida o‘zi aylanib yuradi; unga tegsa ham o‘tib ketmaydi.
6. **Chat:** o‘ng yuqoridagi **Chat** tugmasini bosing, xabar yozing — ikkinchi oynada matn paydo bo‘ladi. Chat yopiq paytda kelgan xabar uchun tugmada qizil raqamli belgi chiqadi; chatni ochsangiz belgi yo‘qoladi. **Escape** ham chatni yopadi.
7. **Aloqa va qayta ulanish:** bir oynada sahifani yangilang — «Xonaga qaytilmoqda…» dan so‘ng yana 3D ko‘chaga o‘sha joyingizdan qaytasiz. Ikkinchi oynada esa siz «Aloqasiz» bo‘lganingizda yuqorida qizil ogohlantirish va taymer ko‘rinadi.
8. **Chiqish:** mehmon «Chiqish» → tasdiq → xonalar ro‘yxatiga qaytadi, egasining ko‘chasida mehmon yo‘qoladi va hisoblagich `2/2` bo‘ladi. Egasi «Xonani yopish» → tasdiq → xona yopiladi.
9. **WebGL xatosi:** brauzerda WebGL o‘chirilgan bo‘lsa (yoki qo‘llab-quvvatlanmasa), «3D ko‘cha ochilmadi» xabari va «Qayta urinish» tugmasi chiqadi; chiqish/yopish ishlayveradi.

---

## 5. Onlayn joylashtirish: do‘stlaring bilan internet orqali o‘ynash

Loyiha **bitta Node xizmati** sifatida ishlaydi: u qurilgan mijozni (`dist/`) va Socket.IO ni birgalikda beradi. Bepul/arzon variant sifatida **Render** bo‘yicha qadam-baqadam:

### 5.1. Kodni GitHub’ga qo‘yish

```bash
git init
git add .
git commit -m "Bozor Qiroli — 1–2-bosqich"
git branch -M main
git remote add origin https://github.com/<SIZNING-USER>/bozor-qiroli.git
git push -u origin main
```

> `node_modules` va `dist` repoga qo‘shilishi shart emas — Render ularni o‘zi yig‘adi (`.gitignore` ga qarang).

### 5.2. Render’da xizmat yaratish

1. [dashboard.render.com](https://dashboard.render.com) ga kiring → **New +** → **Web Service**.
2. GitHub repongizni ulang va tanlang.
3. Sozlamalar:
   - **Name:** `bozor-qiroli` (ixtiyoriy)
   - **Language / Runtime:** `Node`
   - **Region:** o‘zingizga yaqinrog‘i (masalan `Frankfurt`)
   - **Branch:** `main`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Instance Type:** `Free` (sinov uchun) yoki `Starter` (doimiy, uxlab qolmaydi)
4. **Environment Variables** bo‘limida qo‘shing:
   - `NODE_VERSION` = `22.12.0` (yoki undan yuqori, masalan `24.19.0`) — Node 22.12+ talab qilinadi.
   - `DATABASE_URL` = Supabase Postgres’ning **Session pooler** ulanish satri (6-bosqich; hisoblar, tangalar, reyting va egalikni saqlash uchun). `pooler.supabase.com:5432` manzilini ishlating, oxirida `?sslmode=require` bo‘lsin. Bu **maxfiy** qiymat: faqat Render muhit o‘zgaruvchilariga yoziladi, repoga yoki mijoz kodiga hech qachon qo‘yilmaydi. `DATABASE_URL` berilmasa, sayt ishlayveradi, lekin hisoblar server uxlaganda o‘chib ketadigan xotirada saqlanadi (`/api/health` da `accounts: "memory"`).
   - `PORT` ni **qo‘lda kiritmang**: Render uni avtomatik beradi, server esa `process.env.PORT` ni tinglaydi.
5. **Create Web Service** → «Deploy» tugmasini bosing. Render `npm install && npm run build` ni bajaradi, so‘ng `npm start` bilan xizmatni ko‘taradi (`0.0.0.0:$PORT`).
6. Deploy tugagach, yuqorida `https://bozor-qiroli-ja5p.onrender.com` kabi manzil beriladi. `https://<manzil>/api/health` ni ochib `{"ok":true,"rooms":0,...}` javobini ko‘rishingiz kerak.
7. Shu HTTPS havolani do‘stlaringga yuboring — telefonda oching, landscape’ga aylantiring, profil yarating va xona oching. Xona ochilgach «Taklif qilish» orqali havolani nusxalab do‘stlaringga tashlang. Kamera ham HTTPS’da ishlaydi.

### 5.3. Render Blueprint bilan bir bosishda

Repoda `render.yaml` tayyor: u bepul (`plan: free`) Node veb-xizmatini, `npm ci && npm run build` build buyrug'ini, `npm start` ishga tushirish buyrug'ini, `/api/health` tekshiruvini va `NODE_VERSION=22.12.0` muhit o'zgaruvchisini belgilaydi. Render dashboard'da **New +** -> **Blueprint** -> GitHub repongizni tanlang -> **Apply** tugmasini bosing. Shu bilan xizmat va avtomatik deploy sozlanadi. Qo'lda sozlash uchun yuqoridagi 5.2-qadamlar ham amal qiladi.

### 5.4. Qidiruv tizimlari (SEO)

- `index.html` da o'zbekcha `<title>`, `description`, `keywords`, canonical havola, Open Graph va Twitter kartochka teglari, shuningdek `WebSite` va `VideoGame` JSON-LD ma'lumotlari bor.
- `public/og-image.png` (1200x630) ijtimoiy tarmoqlarda havola ko'rinishi uchun rasm.
- `public/favicon.svg`, `public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png` va `public/site.webmanifest` — belgi va PWA ma'lumotlari.
- `public/robots.txt` qidiruv botlariga ruxsat beradi va sitemap manzilini ko'rsatadi; `public/sitemap.xml` asosiy sahifani o'z ichiga oladi.
- Sayt joylashtirilgach, Google Search Console'da domenga egalik tasdiqlanadi va `https://bozor-qiroli-ja5p.onrender.com/sitemap.xml` yuboriladi.

### 5.5. Muhim eslatmalar

- **Xizmat bitta nusxada (1 instance) bo‘lsin.** Xonalar hozircha xotirada saqlanadi; bir nechta nusxaga horizontal scaling qilinsa, o‘yinchilar turli serverlarga tushib qolishi mumkin. Keyingi bosqichlarda kerak bo‘lsa, umumiy saqlash (masalan Redis) qo‘shiladi.
- **Render Free** rejasi ~15 daqiqa harakatsizlikdan keyin xizmatni uxlatadi; uyg‘onganda barcha xonalar yo‘qoladi. **Hisoblar, tangalar, reyting va Moda uyi egaligi** esa `DATABASE_URL` ulangan bo‘lsa Supabase’da saqlanadi va qayta deploydan keyin ham joyida qoladi; profil brauzerda `localStorage`da ham turadi. Do‘stlar bilan jiddiy o‘ynash uchun `Starter` yoki shunga o‘xshash doimiy reja ishlatsangiz bo‘ladi. Boshqa provayderlar (Fly.io, Railway, VPS) uchun ham qoida bir xil: build `npm install && npm run build`, start `npm start`, `PORT` va `DATABASE_URL` muhit o‘zgaruvchilari, Node 22.12+.
- **Socket.IO / WebSocket** Render’da qo‘shimcha sozlashsiz ishlaydi.
- Xizmatga faqat bitta port kerak; HTTPS sertifikatini provayder o‘zi beradi.

---

## 6. Bosqichlar rejasi

| Bosqich | Mazmuni | Holat |
| --- | --- | --- |
| 1 | Profil, xonalar, parol, taklif havolasi, lobbi, chat, tayyorlik, botlar, 60 s qayta ulanish | **Tugallandi** |
| 2 | 3D ko‘cha (Three.js, low-poly primitivlar), o‘yinchilarning birga harakatlanishi | **Tugallandi** |
| 3 | Auktsion, rastalar, tokcha, narxlar, NPC xaridorlar, pul, 7 kun, g‘olib ekrani, qo‘llanma va yo‘naltirish | **Tugallandi** |
| 4 | Qo‘shimcha voqealar, tun hisoboti, kreditlar, binolar | Rejalashtirilgan |
| 5 | Ovoz, sayqallash, qo‘shimcha rejimlar, yakuniy deploy | Rejalashtirilgan |
| 6 | Doimiy hisoblar (Supabase Postgres), tangalar, reyting va top-50, ichiga kiriladigan 3D «Moda uyi» do‘koni | **Tugallandi** |

Har bir bosqichdan so‘ng ish to‘xtatiladi: siz sinab ko‘rasiz, keyin keyingi bosqichga o‘tamiz.

---

## 7. Loyiha tuzilishi

```
config.js               Barcha sozlamalar va o‘yin balansi (profil, xona, tarmoq, world, market, hisob va mukofotlar)
cosmetics.js            Moda uyi katalogi: bosh kiyimlar, kiyimlar, ranglar, narxlar, boshlang‘ich to‘plam, mukofot qoidalari (server + mijoz)
world.js                Bozor ko‘chasi sxemasi, Moda uyi geometriyasi, to‘siqlar, spawn nuqtalari, harakat yechimi (server + mijoz)
market.js               Bozor qoidalari: tovarlar, kunlik auktsion narxlari, rasta nuqtalari, narx chegaralari (server + mijoz)
index.html              Sahifa qobig'i (viewport, SEO meta/OG/JSON-LD, banner, modal/toast ildizlari)
render.yaml             Render Blueprint: bepul Node veb-xizmat, build/start/health-check sozlamalari
.node-version           Node.js versiyasi (22.12.0)
public/
  favicon.svg           Brauzer belgisi (inline SVG)
  icon-192.png          PWA ikonkasi
  icon-512.png          PWA ikonkasi (maskable)
  apple-touch-icon.png  iOS bosh ekran ikonkasi
  og-image.png          Open Graph / Twitter kartochka rasmi (1200x630)
  site.webmanifest      PWA manifesti
  robots.txt            Qidiruv botlari qoidalari va sitemap havolasi
  sitemap.xml           Qidiruv tizimlari uchun sitemap
vite.config.js          Vite konfiguratsiyasi, dev proxy
server/
  index.js              Express + Socket.IO, statik mijoz, /api/health, hisob va do‘kon API’lari, game:input, ishga tushirish
  roomManager.js        Xonalar, o‘yinchilar, parollar, chat, tayyorlik, taymerlar, 3D o‘yin sikli, Moda uyi amallari (vakolatli mantiq)
  accountStore.js       Hisoblar ombori: xotiradagi zaxira va Postgres (hisoblar, sessiyalar, inventar, reyting)
src/
  main.js               Holat mashinasi, ekranlar, modal/toast, socket hodisalari, 3D sahna ulanishi
  templates.js          Ekran va komponentlarning xavfsiz HTML shablonlari
  styles.css            Asosiy tuzilma va mobil-landscape moslashuvi
  theme.css             Yorqin multfilm bozori mavzusi: palitra, 3D tugmalar, animatsiyalar, HUD
  sfx.js                WebAudio bosish/toast/sakrash tovushlari (tashqi audio faylsiz)
  display.js            Telefonda to‘liq ekran + landscape urinishi va tik holat eslatmasi
  world3d.js            BazaarWorld: Three.js renderer, iliq yorug‘lik, sahna, sinxronizatsiya (lazy chunk)
  world/
    shared.js           Palitra, kamera sozlamalari, canvas teksturalar, yordamchilar
    ground.js           Maydon, plitka, favvora, gulzorlar
    buildings.js        Do‘konlar, rastalar, chodirlar, daraxtlar, chiroqlar, archalar, bayroqchalar
    fashionHouse.js     Ichiga kiriladigan 3D «Moda uyi»: devor, eshik, tokchalar, oyna, maneken, buyum animatsiyalari
    skyline.js          Ufq silueti, o‘rmon, bulutlar, quyosh
    scenery.js          Qo‘shimcha bezaklar
    character.js        Low-poly qahramon modeli, Moda uyi kiyimlari va yurish animatsiyasi
    controls.js         Joystik, klaviatura, kamera surish/zoom boshqaruvi
  avatars.js            8 ta inline SVG tayyor rasm + rasm manzili
  icons.js              Inline SVG ikonkalar va yangi brend belgisi
  dom.js                Yordamchi DOM funksiyalari (esc, formatTime, focus trap)
  profileStore.js       Profil/sessiya saqlash, rasmni 128×128 ga keltirish
  socket.js             Socket.IO mijozi va so‘rov/ack yordamchisi
scripts/
  test-stage1.mjs       1-bosqich server integratsiya testlari
  test-stage2.mjs       2-bosqich harakat va o‘yin sikli integratsiya testlari
  test-stage3.mjs       3-bosqich savdo, auktsion va 7 kunlik o‘yin testlari
  test-stage6.mjs       6-bosqich hisoblar, tangalar, reyting va Moda uyi testlari
```

Xavfsizlik: barcha foydalanuvchi matnlari HTML’ga `esc()` orqali chiqariladi; parollar faqat `scrypt` xesh ko‘rinishida saqlanadi; taymer/xona sessiya tokenlari `sessionStorage`da (har bir tab uchun alohida), hisob tokeni esa `localStorage`da saqlanadi va bazada uning xeshi yoziladi; `DATABASE_URL` faqat server muhitida turadi; server har bir amalni a’zolik, egasi, boshlanganlik va joylashuv bo‘yicha tekshiradi.
