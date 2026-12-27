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
