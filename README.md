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
