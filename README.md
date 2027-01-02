# BIRKASSA 1.2 — yangi brend, sessiya va uzluksiz skaner

- Ilovaning ko‘rinadigan nomi va logotipi BIRKASSA. EAS loyihasi, Android package, iOS bundle ID, SQLite, SecureStore, eski chek QR kodi, Supabase RPC/bucket va GitHub repo texnik nomlari saqlangan. Mavjud do‘konlar, tarix va logotipli cheklar o‘zgarmaydi.
- Hisob tokenlari SecureStore orqali saqlanadi; parol saqlanmaydi. Sovuq ishga tushishda Supabase sessiyasi tiklanadi va do‘kon/qurilma huquqi serverda tekshiriladi. Avval tanlangan do‘kon avtomatik ochiladi; birinchi yangilanishdan keyin uni bir marta tanlash kerak bo‘lishi mumkin. Tarmoq yoki xotira xatosida qayta tekshirish tugmasi chiqadi. Haqiqiy bekor qilingan yoki yo‘q sessiya uchun yana login kerak. Internet bilan ochish talab qilinadi; faol do‘kon sessiyasidagi avvalgi 4 soatgacha offline cheklov saqlanadi.
- Kassada kamera ruxsati OS tomonidan beriladi, har mahsulotdan so‘ng skaner to‘xtamaydi. Bir xil shtrix-kod kamerada turganda ketma-ket sanalmaydi. Keyingi yangi kod darhol qabul qilinadi; bir xil kodli navbatdagi mahsulotda kameradan uzoqlashtirib taxminan 2 soniya kuting yoki savatdagi + orqali miqdorni kiriting. Vaznli mahsulot va noma’lum kod uchun miqdor/ombor oynasi kerak. Kamera apparatida sinash talab etiladi.
- Mahsulot, sotuv va chek ma’lumotlari SQLite da, tokenga oid sirlar SecureStore da. SQLite bazasi alohida shifrlanmagan. Supabase maxfiy kalitlari APK/GitHubga kiritilmaydi. SQL/RLS, role va qurilma testlari bor; real serverda RLS, zaxira, hisobni bloklash va fizik telefon sinovlari ham kerak.

## 1.0 yoki 1.1 dan yangilash (Windows, Node 24)

1. Telefonning eski ilovasida do‘kon egasi sifatida SQLite va bulut zaxirasini saqlang. Eski APKni o‘chirmang.
2. Avvalgi ishlaydigan loyiha papkasidan quyidagini bajaring:

```powershell
Invoke-WebRequest "https://raw.githubusercontent.com/Zuhriddin1330/TEZKASSA/v1.2.0/update-1.2.mjs" -OutFile ".\update-1.2.mjs" -UseBasicParsing
node .\update-1.2.mjs
npm ci
npm run typecheck
npm test
npx eas-cli@latest build --platform android --profile preview
```

3. Mavjud EAS loyiha va eski keystore ishlatilishi shart. Yangi APKni eski APK ustiga o‘rnating, o‘chirmang. Internet orqali login/do‘konni bir marta tekshiring, ilovani to‘liq yopib oching. Skanerda turli mahsulotlar, bir xil kod, qoldiq nazorati va chekni sinang. Supabase migratsiyasini qayta ishlatish shart emas.
4. iOS uchun Apple imzolash va qurilma ruxsatlari kerak; Android APK iPhone'ga o‘rnatilmaydi.

---

# TEZKASSA 1.1 — Chek dizayni

- Do‘kon egasi Sozlamalar → Chek dizayni orqali nom va ixtiyoriy logotipni belgilaydi. Kassirlar o‘zgartira olmaydi.
- Nomi dastlab ro‘yxatdan o‘tgan do‘kon nomidan olinadi. Yangi cheklar savdo vaqtidagi nom va logotipga bog‘lanadi. Oldingi versiyadagi cheklarda ro‘yxatdagi do‘kon nomi, logotipsiz chiqadi.
- Logo mahalliy SQLite va uning zaxirasiga kiradi. Bir xil rasm bitta marta saqlanadi. PDF, tizim printeri/AirPrint va Android SPP ESC/POS chop etishda ko‘rinadi. Termal printer oq-qora chiqadi.
- Yangilashda avval zaxira oling. Eski APKni o‘chirmang, bir xil EAS loyihasi va mavjud keystore bilan yangilang. Paket nomi o‘zgarmagan. Android versionCode=2. Bluetooth logotipli chek uchun yangi native build zarur.
- Haqiqiy do‘konda sotishdan avval 58/80 mm printerni sinov cheki bilan tekshiring. Chek fiskal emas.

# TEZKASSA 1.0 · Android va iOS

## 0.9 dan yangilash

1. O‘rnatilgan ilovani o‘chirmang. Egasi sifatida Sozlamalar → SQLite zaxira nusxasini saqlash orqali nusxani boshqa joyga saqlang. Imkon bo‘lsa bulutga ham zaxiralang. Hali ishlayotgan eski va yangi ilovalarda bir vaqtda savdo qilmang.
2. Git nusxasida `git pull --ff-only origin main`. ZIP bilan ishlasangiz yangisini alohida papkaga oching. Eski loyiha papkasidan `.env.local` yoki `.env` faylini yangi `package.json` yoniga ko‘chiring. URL va publishable key saqlanadi. 0.9 dagi hisoblar uchun Supabase SQL ni takrorlash shart emas.
3. Node 24 bilan `npm ci`, `npm run typecheck`, `npm test`, `npx expo start --go -c`. Expo Go’da loyihani oching. Yangi baza bo‘sh ko‘rinsa savdo boshlashdan oldin to‘g‘ri hisob, loyiha va qurilmani tekshiring. Eski bazaga yozib yubormang. Ilova ochilganda eski mahsulotlarning birligi avtomatik dona sifatida o‘qiladi.
4. 0.9 va 1.0 bir xil do‘kon bazasidan foydalansa eski dasturda yangi vaznli yozuvlarni ochmang. 1.0 zaxirasini faqat 1.0 yoki mos keyingi versiya bilan tiklang.

## Ombor va kassa

- Egasi → Ombor → Yangi mahsulot → Kodsiz. Masalan, Olma, Mevalar, kg, tannarx 9000, sotish 12000, qoldiq 20. Kamera yoki galereyadan surat va xohlasangiz muddat bering. Nom, kategoriya, shtrix-kod va o‘ram kodidan qidirish mumkin. Tez tanlashda belgilanganlar, so‘ng sotuv miqdori (qaytarish ayrilgan) bo‘yicha 8 tagacha mavjud mahsulot chiqadi.
- Kg, litr, metr uchta kasr xonasigacha kiritiladi. 500 g uchun 0,5 yozing yoki 500 g tugmasini bosing. Tarozi qo‘lda o‘qiladi. Qoldiqlar gramm, millilitr va millimetrda butun saqlanadi. Qator summasi butun so‘mga yaxlitlanadi.
- Dona → Blok yoki Quti. Bir o‘ram hajmi 6, butun blok sotilishi 68000, blok tannarxi 54000, donalik sotish 12000, kirim 10 blok. Natija 60 dona, donalik tannarx 9000. Tannarx teng bo‘linmasa eng yaqin butun so‘mga yaxlitlanadi. Bitta mahsulotda bitta turdagi o‘ram va ixtiyoriy alohida kod. Mavjud mahsulotda Tahrirlash orqali o‘ramni biriktiring. + Kirim mavjud donalik tannarxda ishlaydi.
- Dona kodi 1 dona, o‘ram kodi o‘ram hajmini qo‘shadi. Qo‘lda + Savat orqali turini tanlang. Oltita donani alohida skanerlashda dona narxi saqlanadi. Aralash qaytarishda avval alohida donalar, so‘ng o‘ram narxi mutanosib hisoblanadi. Alohida sotilgan birlik yo‘q bo‘lsa savatdagi minus bir o‘ramni olib tashlaydi.
- EAN, UPC, raqamli Code 128, ITF-14, qo‘llab-quvvatlangan GS1 (01) GTIN, id.gs1.org/01/ va mahsulot QR kodlari. Tasodifiy URL ochilmaydi. Ombor → QR yorliq ichki mahsulot kodini chiqaradi. Rasmiy markirovka, seriya tekshiruvi va fiskal integratsiya yo‘q.

## Printer va telefon sinovi

Kassa → Printer yoki Sozlamalar → Chek printeri. 58 yoki 80 mm ni tanlab sinov chekini chiqaring. Qog‘ozni tekshiring. Chek chiqmasa savdoni qayta yaratmang, Hisobot → eski chek orqali qayta chop eting.

- Android APK: mos Bluetooth Classic SPP ESC/POS printerni telefon sozlamasida juftlang, ruxsat bering, ro‘yxatdan tanlang, ulaning. Expo Go ichida tizim chop etishi/PDF bor, mahalliy Bluetooth moduli alohida build talab qiladi.
- iPhone/iPad: AirPrint mos printer va telefon bir Wi-Fi tarmog‘ida bo‘lsin. AirPrint printerini tanlash → Sinov chekini chiqarish. Bluetooth-only SPP printer iOS orqali bevosita qo‘llanmaydi. PDF ulashish muqobil usuli mavjud.
- Android test APK: `npx eas-cli@latest build --platform android --profile preview`. iOS sinov qurilmasi uchun Apple imzolash ruxsatlari va EAS hisobi bilan `npx eas-cli@latest device:create`, so‘ng `npx eas-cli@latest build --platform ios --profile preview`. EAS muhitida EXPO_PUBLIC_SUPABASE_URL va EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY kerak. Apple bundle ID sifatida uz.tezkassa.app tanlangan, mavjudligi va imzolash tekshirilishi kerak.
- 0.9 qurilma bog‘lash qoidasi saqlangan. Bir do‘kon bir faol telefonga bog‘lanadi. Yangi qurilmaga o‘tishda avval zaxira, keyin admin orqali eski telefonni bo‘shatish, yangi telefonda egasi kirishi va bo‘sh bazaga tiklash kerak. Jonli ko‘p kassa sinxronizatsiyasi mavjud emas.

## Hisoblar va dastlabki server sozlamalari

# TEZKASSA 0.9 — do‘konlar va xavfsiz hisoblar

**Joriy holat:** Android POS kodi, Supabase server sxemasi, admin va xodimlar paneli tayyor. Supabase loyihasiga migratsiya va Edge Function joylashtirilmaguncha login ishlamaydi. 0.9 — bitta do‘konga bitta kassa telefoni; jonli ko‘p qurilmali sinxronizatsiya emas.

## 1. Supabase serverini birinchi marta sozlash

1. [Supabase Dashboard](https://supabase.com/dashboard) orqali TEZKASSA uchun yangi, alohida loyiha yarating. AMORIA bazasidan foydalanmang.
2. SQL Editor → New query → `supabase/migrations/202612290001_accounts.sql` faylining **hammasini** nusxalang va Run bosing. Bu migratsiya qayta ishlatilishi mumkin.
3. Authentication → Users orqali o‘zingizning haqiqiy email manzilingiz va kuchli parolingiz bilan foydalanuvchi yarating (email tasdiqlangan bo‘lsin). Authentication sozlamalarida ommaviy ro‘yxatdan o‘tishni o‘chiring (Allow new users to sign up). Email/password login yoqilgan bo‘lsin.
4. SQL Editor’da faqat o‘zingizning emailingizni yozib, quyidagini bajaring:

```sql
insert into public.tk_platform_admins(user_id)
select id from auth.users
where lower(email)=lower('YOUR_REAL_EMAIL')
on conflict do nothing;
```

5. Node.js 24, Git va PowerShell yordamida loyiha papkasida Supabase CLI bilan server funksiyasini joylashtiring. CLI login browser orqali amalga oshadi; loyiha ref URL ichidagi subdomen. Edge Function tokenni o‘zi serverda tekshiradi, shuning uchun gateway JWT tekshiruvi o‘chiriladi; endpoint anonim amallarni bajarmaydi.

```powershell
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase functions deploy tez-admin --no-verify-jwt
```

## 2. Telefon sinovi

Dashboard Project Settings / API Keys dan Project URL va publishable key oling. Service role, secret key, DB paroli hech qachon ilovaga yoki GitHubga kiritilmaydi. Legacy anon key ishlatilsa `EXPO_PUBLIC_SUPABASE_ANON_KEY` deb belgilang va publishable qatorini olib tashlang.

```powershell
git pull origin main
npm ci
Copy-Item .env.example .env
notepad .env
npm test
npm run typecheck
npx expo start --go -c
```

`.env` ni faqat birinchi sozlashda nusxalang. Expo Go QR kodini skanerlang. Admin email/parol bilan kiring.

## 3. Do‘konlarga tarqatish

- Admin → Yangi do‘kon: do‘kon nomi, egasining tasdiqlangan emaili, obuna kunlari. Yaratilgan vaqtinchalik parolni faqat egasiga xavfsiz usulda bering.
- Egasi o‘z emaili va vaqtinchalik paroli bilan kiradi, yangi parol belgilaydi, qayta kiradi, do‘konni tanlaydi. Birinchi kirgan telefon kassa qurilmasi bo‘ladi.
- Egasi → Sozlamalar → Xodimlar: kassir uchun alohida email va vaqtinchalik parol yaratadi. Kassir aynan shu telefonda login qiladi; nazorat, ombor, xarajat, hisobot va zaxira bo‘limlari faqat egasi uchun. Kassir kassa va printerdan foydalanadi.
- Admin aktivlik, obuna muddati, telefonni bo‘shatish, do‘kon egasi parolini tiklashni boshqaradi. Egasi kassirni faolsizlantirishi va parolini tiklashi mumkin. Obuna to‘lovi qo‘lda boshqariladi; avtomatik to‘lov tizimi yo‘q.
- Birinchi kirish / ilovani qayta ochish uchun internet shart; faol kassada 4 soatgacha (obuna muddatidan oshmagan holda) vaqtinchalik offline ish bor. Server ruxsatlari odatda 60 soniyada tekshiriladi, offline paytida bloklash darhol ishlamaydi.
- Har bir do‘kon UUID bilan ajratilgan mahalliy SQLite faylga ega. Bu telefonda saqlangan baza shifrlanmagan; qurilma PIN/qulfini yoqing. Serverda a'zolik va zaxira ruxsatlari cheklangan, boshqa do‘kon egasi zaxirani o‘qiy olmaydi. Lokal menyu cheklovlari root qilingan qurilmadan himoya emas.

## 4. Zaxira va eski baza

Do‘kon egasi → Sozlamalar → Bulut zaxirasi. Bulutga zaxiralash oxirgi nusxani almashtiradi, 6 MB gacha, bo‘sh bazadan yuklash yo‘q. Bulutdan tiklash faqat bo‘sh bazada ishlaydi (avvalgi savdolar ustiga yozmaydi). Kassa almashtirishdan oldin egasi zaxira olishi, admin eski telefonni bo‘shatishi, egasi yangi telefonda kirib tiklashi kerak. Mahalliy zaxirani ham vaqti-vaqti bilan saqlang. Mahalliy mahsulot rasmlari nusxaga kiradi; umumiy Open Food Facts kesh qayta yuklanadi. Tiklangach printerni qayta tanlang.

Eski 0.8 SQLite ma’lumotlari avtomatik o‘tkazilmaydi. Ilovani o‘chirmang. Mavjud telefonning aynan shu Expo loyihasi doirasida yangi do‘kon egasi sifatida kirib, Sozlamalar → Eski 0.8 bazasini ko‘chirish. Eski yozuvlar aynan shu do‘konniki ekanini tekshiring. Bo‘sh yangi baza kerak; eski baza saqlanadi va boshqa do‘konga qayta ko‘chirish bloklanadi. Expo Go ma’lumoti mustaqil APKga avtomatik o‘tmaydi.

## 5. Bitta APK, barcha do‘konlar uchun

Server to‘liq sozlanib, real qurilmada login, savdo, ikki do‘kon ajratilishi, zaxira/tiklash va printer tekshirilgach, Expo hisobida EAS build yarating. EAS preview muhitiga URL/publishable key ni ham sozlang; maxfiy server key emas.

```powershell
npx eas-cli@latest login
npx eas-cli@latest build --profile preview --platform android
```

Barcha do‘konlar bir xil APKni o‘rnatadi, alohida hisob bilan kiradi. Printer native ESC/POS moduli Expo Go'da ishlamaydi; EAS APKda mos 58/80 mm printerda sinov zarur. Ichki savdo cheki fiskal chek emas. Haqiqiy savdoga chiqarishdan oldin amaldagi fiskal integratsiya talablarini alohida tekshiring.

## 6. Tekshiruv

`npm test`: SQLite ledger, checkout, QR/PDF, printer job, expiry, mahsulot tasviri; mahalliy bazalar ajratilishi, secure storage, offline muddat; PGlite PostgreSQL’da migratsiya, admin/owner/cashier huquqlari, qurilma bog‘lash va Storage RLS. `npm run typecheck`: TypeScript. PGlite sinovi haqiqiy Supabase Auth/Storage yoki Android printer sinovini almashtirmaydi. Serverga deploy va real APK sinovi alohida kerak.

---

## Avvalgi versiyalar tarixi

# TEZKASSA 0.1 — mahalliy sinov

Node.js 24 va Expo SDK 58 bilan mos Expo Go kerak. Windows PowerShell orqali package.json turgan papkada ishga tushiring.

```powershell
npm ci
npm test
npm run typecheck
npx expo start --go -c
```

Kompyuter va telefonni bitta Wi-Fi tarmog‘iga ulang. QR kodni Expo Go orqali o‘qing.

1. Kassa oynasida yangi mahsulot qo‘shing. Sinov kodi 001, nomi Suv, kelish narxi 9000, sotish narxi 12000, soni 50.
2. Saqlagach +1 ni uch marta bosing. To‘lovga o‘ting va 50000 kiriting.
3. Tasdiqlang. Chekda 36000 jami va 14000 qaytim chiqishi kerak. Omborda 47 dona, birinchi kun hisobotida 9000 yalpi foyda qoladi.
4. Ilovani qayta ochib hisobotni tekshiring. Kamera sinovi uchun qadoqdagi haqiqiy shtrix-kodni skanerlang. Noma’lum kod mahsulot yaratish oynasini ochadi. Saqlagach qayta skanerlang.

Bu bitta telefon uchun sinov versiyasi. Faqat donali mahsulotlar va naqd savdo. Ma’lumotlar mahalliy SQLite bazasida. Ilova ma’lumotlarini o‘chirish yozuvlarni yo‘qotishi mumkin. Hisobot telefonning mahalliy sanasiga asoslangan. Omborga qo‘shimcha kirim, narx tahriri, server, zaxiralash, rollar, qarzlar, printer va fiskal tizim hali ulanmagan. Haqiqiy savdo hisobini bu versiyaga ko‘chirmang.

## 0.3 — Kassa yangilanishi

Windows PowerShell yordamida GitHub papkasida `git pull`, `npm ci`, `npx expo start --go -c` buyruqlarini bajaring. Testlar uchun Node.js 24 va `npm test`, `npm run typecheck` ishlating.

- Kassa panelida mahsulot va miqdor, jami, chegirma va naqd to‘lov hisoblanadi.
- Kamera bir kodni o‘qigach tasodifiy takroriy savdoni oldini olish uchun pauza qiladi. Keyingi mahsulotni skanerlash tugmasini bosing. Noma’lum kod uchun mahsulot nomi, ikki narx va qoldiqni kiriting.
- Chegirma butun so‘mda kiritiladi. Miqdor kamayganda chegirma va naqd pul qayta kiritilishi kerak.
- Savdo muvaffaqiyatli saqlanishi bilan savat, naqd pul, chegirma va qidiruv tozalanadi. Chek oynasi ochiladi. Yopish yoki Yangi savdo orqali bo‘sh kassaga qayting.
- Hisobotdan eski chekni oching, chop eting yoki PDF ulashing. QR kod ichki chek ID sini saqlaydi, fiskal QR emas.
- Savatdagi Qaytarish mahsulot qatorini savatdan olib tashlaydi. Sotilgan mahsulot uchun Hisobot → Chek → Qaytarish orqali miqdor va qaytariladigan naqd pulni tasdiqlang. Bu faqat sotishga yaroqli mahsulot omborga qaytarilganda ishlatiladi. Chegirma mutanosib hisoblanadi, takroriy ortiqcha qaytarish bloklanadi. Asl chek o‘zgarmaydi, qaytarish alohida saqlanadi. Qaytarish hisobotga uning amalga oshirilgan sanasida ta’sir qiladi.
- Android chop etish dialogidan tizim tanigan printer yoki PDF tanlanadi. Bluetooth ESC/POS printerlari uchun alohida mos drayver / native integratsiya va haqiqiy printerda sinov zarur.
- SQLite bazasi nomi o‘zgarmadi. Qaytarish jadvali mavjud bazaga zarar yetkazmasdan yaratiladi. Foydalanuvchi ilovani o‘chirmasligi yoki ilova ma’lumotlarini tozalamasligi kerak. Expo Go ichida boshqa loyiha identifikatori ostidagi ma’lumotlar ko‘rinmasligi mumkin. Server zaxirasi hali yo‘q.

## 0.4 — Ombor, kunlik hisobot va printer

Yangilash: `git pull origin main`, `npm ci`, `npx expo start --go -c`.

- Hisobotda Toshkent vaqti bo‘yicha kunlar tanlanadi. Tushum, tannarx, yalpi foyda, qaytarishlar, kiritilgan joriy xarajatlar va hisoblangan foyda ko‘rinadi. Tarixdan har bir chek qayta ochiladi. Mahsulot xarid tannarxini xarajatlar bo‘limiga qayta kiritmang. Soliqlar va kiritilmagan xarajatlar hisobga olinmaydi.
- Omborda qoldiq, tannarx va sotish qiymati ko‘rsatiladi; 1–5 dona qolsa ogohlantirish, 0 dona bo‘lsa arxivlash mavjud. Arxivlash mahsulot va savdo tarixini saqlaydi. Arxivdan tiklash mumkin; sotilgan mahsulot qaytarilsa u avtomatik faol bo‘ladi. Kirim mavjud kelish narxi bo‘yicha ishlaydi.
- Eski SQLite jadvali saqlanadi. Savdo, qaytarish va xarajatlar sanalari bilan yoziladi. Telefon ilova ma’lumotlari o‘chirilsa, mahalliy tarix yo‘qolishi mumkin. Bulutga zaxiralash hali mavjud emas.

### Android Bluetooth ESC/POS printer

Expo Go orqali Sozlamalar → Bluetooth sozlamalarini ochish va PDF/Android tizim chop etish oynasidan foydalanish mumkin. Bevosita Bluetooth Classic SPP printer uchun custom Android build kerak.

Windows PowerShell (Android Studio talab etilmaydi):

```powershell
npx eas-cli@latest login
npx eas-cli@latest build --profile development --platform android
```

EAS so‘rasa loyiha konfiguratsiyasini tasdiqlang va APK tayyor bo‘lgach telefonga o‘rnating. Keyin `npx expo start --dev-client -c` bilan QR kodni development buildda oching. Expo Go va alohida development APK mahalliy bazalari boshqa sandboxlarda bo‘lishi mumkin; eski yozuvlarni ko‘chirish hali qo‘llab-quvvatlanmaydi.

1. Printerni yoqing. Android Bluetooth sozlamalaridan juftlang.
2. TEZKASSA → Sozlamalar → Juftlangan qurilmalarni qidirish. Bluetooth ruxsatini bering.
3. Printeringizni tanlang, 58 mm (384 dot) yoki 80 mm (576 dot) kengligini belgilang.
4. Ulanishni tekshiring, keyin sinov chekini yuboring. Ulanish tekshiruvi real RFCOMM socket ochib yopadi. Chop etish alohida socket orqali yuboriladi.
5. Chekda Bluetooth chop etish tugmasini bosing. Yuborish savdoni takrorlamaydi.

Native printer moduli 384/576 dot ESC/POS raster rejimini qo‘llaydigan Bluetooth Classic SPP qurilmalariga mo‘ljallangan. BLE, USB va boshqa protokollar qo‘llab-quvvatlanmaydi. Qog‘oz chiqishini qurilmada tasdiqlash kerak. Android JavaScript bundling va modul autolinking tekshiruvlari native Kotlin APK kompilyatsiyasi va fizik printer sinovi o‘rnini bosmaydi. Chek fiskal emas.

## 0.5 — Hisobdan chiqarish, ombor tarixi va zaxira

1. **Ombor → Olib tashlash**: qoldig‘i 0 bo‘lsa mahsulot arxivlanadi. Qoldiq mavjud bo‘lsa miqdorni va sababni kiriting (buzilgan, muddati o‘tgan, yo‘qolgan yoki hisobni tuzatish). Barcha qoldiqni hisobdan chiqarish va arxivlash imkoniyati ham bor. Tasdiqlashdan oldin son va tannarx ko‘rsatiladi. Savatdagi mahsulot bilan mos kelmagan qoldiq o‘zgarishi bloklanadi. Miqdordan ortiq yoki takroriy operatsiya bajarilmaydi.
2. Hisobdan chiqarilgan tannarx kunlik hisobotda zarar sifatida ajratiladi. Tushum va eski savdo cheklari o‘zgarmaydi. Qaytarilgan mahsulot omborga kirim qilinadi. Haqiqiy hisoblangan foyda = yalpi foyda - kiritilgan xarajatlar - hisobdan chiqarilgan mahsulot tannarxi. Soliq va yozilmagan xarajatlar hisobga olinmagan.
3. **Tahrirlash**: mahsulot nomi va sotish narxini o‘zgartiring. Qoldiq mavjud bo‘lsa kelish narxi bloklangan; qoldiq 0 bo‘lganda yangi kelish narxini kiritish mumkin. Oldingi cheklar o‘zgarmaydi.
4. **Ombor harakatlari tarixi**: yangi mahsulot, kirim, savdo, qaytarish, hisobdan chiqarish, tahrirlash, arxivlash va tiklash vaqt va qoldiq bilan saqlanadi. Eski versiyaning harakatlari qayta yaratilmaydi; uning joriy qoldig‘i boshlang‘ich yozuv bo‘lib saqlanadi.
5. Ombor, harakatlar va kunlik hisobotni Excel ochadigan CSV faylga ulashing. **Sozlamalar → SQLite zaxira nusxasini saqlash** orqali bazaning alohida faylini o‘zingizga ishonchli joyga saqlang. Fayl tijoriy ma’lumotlarni o‘z ichiga oladi, boshqalarga yuborishda ehtiyot bo‘ling. Ilovada avtomatik tiklash va bulut sinkronizatsiyasi hali mavjud emas. PDF, Bluetooth va SQLite fayl ulashishni real Android telefonda tekshirish kerak.

Sinash: 10 dona mahsulot qo‘shing (tannarx 9 000, sotuv 12 000). 3 dona soting, 2 donani buzilgan deb hisobdan chiqaring. Savdo tushumi 36 000, yalpi foyda 9 000, hisobdan chiqarish tannarxi 18 000, qoldiq 5 dona, xarajat bo‘lmasa hisoblangan foyda −9 000 bo‘ladi. Qayta ishga tushirganda tarix saqlanishi kerak.

## 0.6 — Chek va printer soddalashtirildi

- Savdo bazaga yozilgach ochiladigan alohida Chek sahifasida **Chekni chop etish** va **Yangi savdo** tugmalari doim ko‘rinadi. Yangi savdo tugmasi chop etish tugashini kutmaydi. Avvalgi chek Hisobotda qoladi.
- Chek avval telefonda 58 yoki 80 mm PDF fayl sifatida yaratiladi. Unda mahsulotlar, narxlar, jami, chegirma, naqd, qaytim va ichki QR bor. Internet talab qilinmaydi. QR fiskal emas.
- Chop etish kutishi Bluetooth uchun 35, Android/PDF uchun 45 soniya bilan cheklangan. Kutishni to‘xtatish yoki yangi savdoga o‘tish mumkin. Bu allaqachon printerga yuborilgan ma’lumotni bekor qilish kafolati emas. Qayta yuborishdan oldin qog‘ozni tekshiring.
- Expo Go: chek sahifasida **Chekni chop etish**, keyin Android tanigan printer yoki PDF saqlash. Bluetooth juftlashning o‘zi Android chop etish xizmatini o‘rnatmaydi. Printer uchun mos Android print service bo‘lmasa, PDF ulashishdan yoki quyidagi APK usulidan foydalaning.
- Alohida TEZKASSA APK: yuqoridagi EAS development build yo‘riqnomasiga amal qiling. Sozlamalar → Bluetooth sozlamalarini ochish → juftlash → Juftlangan printerlarni ko‘rish → Tanlash → 58/80 mm → Sinov chekini chiqarish. Sinov cheki chiqsa, kassaga qayting, savdoni yakunlang va **Chekni chop etish**ni bosing. Ilova tanlangan mos ESC/POS printerga yuboradi. Fizik printerda sinov va model mosligini tekshirish zarur.
- Eski yozuvlar saqlanadi. Expo Go va alohida APK bazalari turli bo‘lishi mumkin. Ilova ma’lumotlarini tozalamang. 0.5 versiyadagi zaxira nusxasini saqlash funksiyasi mavjud, avtomatik tiklash hali yo‘q.
- 0.5 da Chek oynasi qotsa, ilovani Android yaqindagi ilovalar ro‘yxatidan yoping va qayta oching. Savdoni yangidan yozmang, avval Hisobotni tekshiring. GitHub papkasida `git pull origin main`, `npm ci` va `npx expo start --go -c` orqali yangilang.

## 0.7 — Do‘kon nazorati, yaroqlilik muddati, yangi printer sahifasi

Yangilash: `git pull origin main`, `npm ci`, `npx expo start --go -c`. Ma’lumotlar uchun avval Sozlamalar → SQLite zaxira nusxasini saqlash tavsiya etiladi.

- **Nazorat** pastki menyuda: bugun / 7 kun / 30 kun bo‘yicha qaytarishlar chegirilgan tushum, hisoblangan foyda, savdolar soni va oldingi teng davrga nisbatan farq. Grafik oxirgi yetti Toshkent kunidagi haqiqiy savdo ma’lumotlari. Kam qolgan, tugagan va muddat ogohlantirishlari tegishli ombor ro‘yxatini ochadi. Soliqlar va kiritilmagan xarajatlar hisobga olinmaydi.
- **Ombor → Yaroqlilik muddati**: yangi mahsulot yoki kirimda qadoqdagi haqiqiy YYYY-MM-DD sanani ixtiyoriy kiriting. Bir mahsulot turli muddatli alohida partiyalarda hisoblanadi. Qoldiq eskining sanasi noma’lum bo‘lsa Sanasiz guruhiga ko‘chadi, taxminiy sana kiritilmaydi. Partiyani bosib muddat va tegishli sonni tuzating; bu umumiy qoldiqni o‘zgartirmaydi. Skaner savatga qo‘shmasdan mahsulot partiyalarini topadi. Qizil — o‘tgan; sariq — bugun yoki keyingi 7 kun ichida tugaydigan partiya. Sanalar kun oxirigacha yaroqli deb olinadi.
- Savdoda muddatli partiyalar eng yaqin sanadan boshlab (FEFO), keyin muddati noma’lum partiyadan kamayadi. Mahsulotni jismonan mos partiyadan oling. Muddati o‘tgan partiyasi bor mahsulot savdosi bloklanadi; avval tekshiring, zarur miqdorni aynan o‘sha partiyadan hisobdan chiqaring yoki noto‘g‘ri kiritilgan sanani tuzating. Qaytarishda haqiqiy sanani kiriting; bo‘sh bo‘lsa sanasiz partiyaga qaytadi. Tovar yaroqlilik holatini fizik tekshirish baribir zarur. Ombordagi oddiy olib tashlash eng yaqin muddatdan boshlanadi, aniq partiyadan chiqarish uchun Yaroqlilik muddati ro‘yxatini oching.
- **Sozlamalar → Chek printeri**: alohida sahifa, tanlangan qurilma nomi, 58/80 mm, test cheki ko‘rinishi, sinov chekini chiqarish va kassaga qaytish. Test cheki savdo emas va bazaga savdo sifatida yozilmaydi. Bluetooth tekshiruv natijasi doimiy ulanishni anglatmaydi. Expo Go'da tizim printer/PDF orqali, alohida development APK'da mos Bluetooth Classic SPP ESC/POS orqali chop etiladi. Fizik printerda sinash zarur.
- Yangi jadvallar mavjud SQLite ma’lumotlarini o‘chirmaydi. Ombor va tarix odatdagidek saqlanadi. 0.7 hali server/bulut sinxronizatsiyasini qo‘shmaydi.

Sinov: 10 dona sutni ikki muddatli partiyaga bo‘lib kiriting; yaqin muddatli partiya oldin kamayishini tekshiring. Muddati o‘tgan partiya bo‘lsa savdo bloklanishi, chiqarilgach qolgan yaroqli partiya sotilishi kerak. Nazorat panelida tushum va hisobot bir xil qiymatga ega bo‘lishi kerak. Printer sinovi oddiy savdo yozuvini yaratmasligi kerak.

## 0.8 — Mahsulot fotosuratlari va Bluetooth printer ulash

### Mahsulot rasmi
- Kassada shtrix-kod skanerlanganda nom, narx, savat miqdori va rasmli kartochka ko‘rinadi. Ombor, savat, qidiruv va yaroqlilik ro‘yxatida ham rasm ko‘rinadi. Rasm yo‘q bo‘lsa mahsulot ikonkasini bosing.
- Avtomatik qidiruv standart xalqaro GTIN kodidagi tekshiruv raqami to‘g‘ri bo‘lsagina Open Food Facts API v2 orqali ishlaydi. U faqat mahsulot tasvirini so‘raydi, savdo yoki shaxsiy ma’lumotlar jo‘natilmaydi. Narx/nom hech qachon katalogdan avtomatik almashtirilmaydi. Internet sekin bo‘lsa savdo to‘xtamaydi. Qidiruv cheklangan tezlikda, vaqt chegarasi va takroriy so‘rovni kamaytirish bilan ishlaydi.
- Katalog barcha O‘zbekiston mahsulotlarini qamrab olmaydi. Topilmasa yoki rasm boshqa qadoqqa tegishli bo‘lsa, **Kamera** yoki **Galereya** orqali haqiqiy rasmni tanlab saqlang. O‘z rasmingiz katalogdan ustun turadi. Saqlangan rasm internetsiz ham chiqadi. Rasmni o‘chirish/gizlash yoki almashtirish narx va qoldiqni o‘zgartirmaydi.
- Mahsulotlarning o‘z rasmlari kichraytirilgan JPEG sifatida asosiy SQLite bazasida (zaxira nusxasiga kiradi) saqlanadi. Open Food Facts tasvirlari alohida tezkassa-catalog-images.db keshida, manba URL va litsenziya bilan saqlanadi; savdo/katalog bazalari birlashtirilmaydi. Katalog keshini boshqa telefonda qayta yuklash mumkin. Tasvirlar: Open Food Facts contributors, CC BY-SA 3.0, https://creativecommons.org/licenses/by-sa/3.0/ . Katalog API: https://openfoodfacts.github.io/documentation/docs/Product-Opener/v2/products/get-product-by-code/ . Tijoriy tarqatishdan oldin API foydalanish shaklini va tegishli litsenziya shartlarini tekshiring.
- **Sozlamalar → Rasmlarni internetdan qidirish** tugmasidan avtomatik so‘rovni o‘chirib qo‘yish mumkin. O‘z rasmingiz tashqi serverga yuklanmaydi.

### Printerni bir marta ulash va haqiqiy APK
- Expo Go ichida bevosita Bluetooth Classic ESC/POS ishlamaydi. PDF yoki Android chop etish xizmatidan foydalanish mumkin. 0.8 yangi kamera/galereya modullarini ham qo‘shgani sababli avvalgi development APK ni qayta yig‘ish kerak. Android Studio talab qilinmaydi.
- Windows PowerShell: loyiha GitHub papkasiga kiring, `git pull origin main`, `npm ci`, `npx eas-cli@latest login`, `npx eas-cli@latest build --profile preview --platform android`. EAS konfiguratsiya/keystore so‘rasa o‘z loyihangiz uchun tasdiqlang. Tayyor APK havolasini telefoningizda ochib o‘rnating. Preview APK Metro yoki Expo Go talab qilmaydi. EAS hisobi, tarifdagi kvota va qurilma ruxsatlari zarur.
- Eski Expo Go va alohida APK bazalari turli sandboxlarda bo‘lishi mumkin. Expo Go ma’lumotlarini tozalamang; avval SQLite zaxira faylini saqlang. Avtomatik import hali yo‘q.
- Android APK → Sozlamalar → Chek printeri → 1. Bluetooth orqali printerni juftlash → Android sozlamasida juftlang, PIN bo‘lsa printer qo‘llanmasiga qarang. Ilovaga qaytganda juftlangan ro‘yxat yangilanadi yoki 2. Juftlangan qurilmalarni ko‘rish tugmasini bosing.
- Qurilma yonidagi **Ulanish** orqali haqiqiy SPP socket tekshiriladi. Muvaffaqiyatli tekshiruvdan so‘ng printer saqlanadi. 58 yoki 80 mm ni tanlang, 4. Sinov chekini chiqarish tugmasini bosing. Qog‘oz chiqqanini ko‘rib tasdiqlang. Savdodan keyingi Chop etish tugmasi tanlangan qurilmaga yuboradi. Ulanish har bir chekda alohida ochiladi, doimiy ulanish ko‘rsatilmaydi.
- Native modul avval xavfsiz RFCOMM, ulanish muvaffaqiyatsiz bo‘lsa mos juftlangan Classic SPP qurilma uchun insecure RFCOMM ulanishini sinaydi. Qisman yuborilgan chek qayta yuborilmaydi. BLE-only, USB, Wi-Fi yoki boshqa protokolli printerlarni bu modul qo‘llamaydi. Fizik printer modeli bilan tekshirish zarur. Bu fiskal chek emas.

## BIRKASSA 1.3.1 — Google Gemini bepul AI tezkor ombor

**Ombor → + Tezkor kirim**: maxfiy bo‘lmagan mahsulot rasmi yoki oddiy nomlar ro‘yxati → AI takliflari → nom, miqdor va rasmlarni ko‘rib tasdiqlash → skaner (har bir mahsulot uchun haqiqiy kod) → sotish narxi → saqlash va keyingi mahsulot. Agar miqdor noma’lum bo‘lsa, ko‘rinadigan standart 1 dona; tannarx ma’lum bo‘lmasa uni bo‘sh qoldirish mumkin (hisobotda foyda noma’lum, eski cheklar o‘zgarmaydi). Mavjud kodga yangi mahsulot yaratilmaydi, alohida tasdiqlangan kirim qo‘shiladi; narx/tannarx o‘zgarmaydi. Mahsulot fotosi manba rasmdan qirqiladi yoki avvalgi GTIN katalogidan qidiriladi, topilmaganiga soxta rasm yaratilmaydi. Noto‘g‘ri rasmni tekshirib olib tashlash mumkin.

Internet/AI yo‘q bo‘lsa nomlarni qatorlab yozish, CSV/TSV va Excel (.xlsx) mavjud. Bir import 100 qatorgacha, 2 MB; shablon birinchi varaq, A–E ustunlar: kod,nom,son,kelish,sotish. Kod ustunini matn formatida saqlang (boshlang‘ich nollar yo‘qolmasin). Bo‘sh tannarx noma’lum; formula o‘rniga qiymat. Katalogda faqat administrator tekshirgan mahsulotlar ko‘rinadi; katalog boshida bo‘sh, do‘konlarning narxlari/qoldiqlari umumlashtirilmaydi. Til tanlash kirish va Sozlamalarda: lotin, kirill, ruscha; asosiy navigatsiya va tezkor kirim tarjima qilingan, eski matnlar, dinamik xabarlar va chek hujjatlarida ayrim o‘zbekcha matnlar saqlanishi mumkin.

### Server — bir marta, egasi bajaradi
1. Supabase SQL Editor: `supabase/migrations/202701020001_intake.sql` ni to‘liq ishga tushiring (1.0 accounts migratsiyasi avval ishlagan bo‘lishi kerak). Qo‘shimcha jadvallar, eski savdo va loginlarga zarar yo‘q. 
2. Supabase Edge Functions: `birkassa-intake` nomi bilan `supabase/functions/birkassa-intake/index.ts` ni deploy qiling. JWT tekshiruvi funksiyada `auth.getUser(token)` bilan bajariladi. Legacy JWT gateway yangi signing key bilan xato bersa, aynan shu funksiya uchun gateway legacy verify sozlamasini o‘chirib, ichki tekshiruvni saqlang.
3. Google AI Studio (https://aistudio.google.com/api-keys) da alohida, Billing tier = Free ko‘rsatilgan Google loyihasida API kaliti yarating. Billing, kredit, paid plan ulanmang. Supabase Edge Functions → Secrets: `GEMINI_API_KEY` (kalit), `BIRKASSA_AI_FREE_CONFIRMED=true` (faqat billing ulanishi yo‘qligini tekshirgandan keyin), `BIRKASSA_AI_ENABLED=true`. Model `gemini-3.1-flash-lite` kodda qat'iy belgilangan, pullik modelga / OpenAI'ga avtomatik o'tish yo‘q. API kalitini APK, GitHub, chat yoki rasmga qo‘ymang. Jarayon mavjud SQL dagi egasi, faol obuna, biriktirilgan qurilma, do‘kon uchun 25/kun va 8 soniya oraliq himoyalarini saqlaydi. Google loyihasining haqiqiy umumiy bepul kvotasi barcha do‘konlar o‘rtasida bo‘linadi; 429 holatida AI to‘xtaydi, Excel yoki qo‘lda ishlash davom etadi. Google hisobingizni keyinchalik pullik rejaga o‘tkazsangiz API chaqiruvi pulli bo‘lishi mumkin; BIRKASSA provider billing holatini dasturiy tekshira olmaydi. Shuning uchun ushbu loyihada billingni doimo o‘chiq saqlang.
   **Maxfiylik:** bepul Gemini'ga jo‘natilgan ma'lumotlar Google tomonidan xizmatlarni yaxshilashda ishlatilishi va insonlar tomonidan ko‘rilishi mumkin. Faqat maxfiy bo‘lmagan mahsulot qadoqlari yoki oddiy mahsulot nomlari ro‘yxatini, har rasm uchun alohida tasdiq bilan yuboring. Nakladnoy, narxlar, do‘konning maxfiy qoldiqlari, odamlar va mijoz ma'lumotlari yuborilmaydi; ular uchun lokal Excel/qo‘lda kirim. AI tannarxni hech qachon qaytarmaydi. Eski 1.3.0 mijozida yangi tasdiq mavjud emasligi uchun AI upload rad etiladi — 1.3.1ga yangilang. Shartlar: https://ai.google.dev/gemini-api/terms .
4. Android qurilmasida haqiqiy login → rasm → skaner → narx → ombor → savdo → zaxira; iOS qurilmasida ham alohida sinash kerak. APKni eskisini o‘chirmasdan, o‘sha imzo bilan yangilang.

### Lokal tekshiruv va APK
```powershell
npm ci
npm run typecheck
npm test
npx eas-cli@latest build --platform android --profile preview
```
