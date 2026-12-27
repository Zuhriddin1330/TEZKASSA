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
