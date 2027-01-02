import labels from "./ui-strings.json";
export type Locale="uz"|"uz-Cyrl"|"ru";
const normalize=(s:string)=>s.trim().replace(/['ʻʼ’]/g,"‘");
const dictionary:Record<string,string>={};
const entries=`
Ilova tili|Язык приложения
Kassa|Касса
Ombor|Склад
Savdo|Продажи
Savdolar|Продажи
Hisobot|Отчёты
Hisobotlar|Отчёты
Sozlamalar|Настройки
Sozlama|Настройки
Chek|Чек
Yangi savdo|Новая продажа
Kirish|Войти
Chiqish|Выйти
Kassaga kirish|Войти в кассу
Elektron pochta|Электронная почта
Email|Эл. почта
Parol|Пароль
Hisobdan chiqish|Выйти из аккаунта
Do‘konni almashtirish|Сменить магазин
Do‘koningizni tanlang|Выберите магазин
Do‘konlar|Магазины
Do‘kon nomi|Название магазина
Do‘kon egasi|Владелец магазина
Do‘kon nazorati|Управление магазином
Do‘kon holati|Статус магазина
Do‘kon logotipi|Логотип магазина
Xodimlar|Сотрудники
Xodimlar · kassirlar|Сотрудники · кассиры
Hisob va do‘kon|Аккаунт и магазин
Hisob xavfsizligi|Безопасность аккаунта
Obuna:|Подписка:
Skaner|Сканер
Qidiruv|Поиск
Qidirish|Найти
Mahsulot nomi|Название товара
Mahsulot nomi yoki kodi|Название или код товара
Mahsulot nomi yoki shtrix-kod|Название или штрихкод
Yangi mahsulot|Новый товар
+ Yangi mahsulot|+ Новый товар
+ Tezkor kirim · AI / Excel / skaner|+ Быстрый приход · ИИ / Excel / сканер
Mahsulotlarni tez kiriting|Быстрое добавление товаров
AI tahlili|Анализ ИИ
AI ishlamadi|Ошибка ИИ
AI mahsulotlarni aniqlayapti…|ИИ распознаёт товары…
Excel yoki CSV|Excel или CSV
Fayl tanlash|Выбрать файл
Excel shablonini ulashish|Поделиться шаблоном Excel
Har qatorda bitta mahsulot|Один товар в строке
Importdan avval ro‘yxatni tekshiring.|Проверьте список перед импортом.
Importni tasdiqlang|Подтвердите импорт
Import to‘xtadi|Импорт остановлен
Katalog ochilmadi|Каталог недоступен
Kodni kameraga qarating|Наведите камеру на код
Kodni qayta skanerlash|Сканировать код повторно
Kodni skanerlang|Сканируйте код
Kod biriktirildi. Sotish narxini kiriting.|Код привязан. Укажите цену продажи.
Kamera ruxsati kerak|Необходим доступ к камере
Kamera ruxsatini bering|Разрешите доступ к камере
Kamera yoki galereyadan mahsulot rasmini qo‘shing.|Добавьте фото с камеры или из галереи.
Mahsulot rasmi|Фото товара
Mahsulot rasmi yo‘q|Нет фото товара
Mahsulot rasmini qo‘shish|Добавить фото товара
Mahsulot topilmadi|Товар не найден
Mahsulot topilmadi.|Товар не найден.
Mahsulotlar yo‘q.|Нет товаров.
Mahsulot omborda mavjud|Товар уже на складе
Sotish narxi|Цена продажи
Kelish narxi|Закупочная цена
Kelish narxi (ixtiyoriy)|Закупочная цена (необязательно)
Tannarx|Себестоимость
Miqdor|Количество
Dona|Шт.
Dona soni|Количество штук
Blok soni|Количество упаковок
Blokdagi dona|Штук в упаковке
Bir o‘ramdagi dona|Штук в упаковке
Qoldiq|Остаток
Boshlang‘ich qoldiq|Начальный остаток
Kategoriya|Категория
Kategoriya (ixtiyoriy)|Категория (необязательно)
+ Kirim|+ Приход
Kirim|Приход
Kirim miqdori|Количество прихода
Kirimni saqlash|Сохранить приход
Qaytarish|Возврат
O‘chirish|Удалить
Tahrirlash|Редактировать
Saqlash|Сохранить
Tasdiqlash|Подтвердить
Bekor qilish|Отмена
Yopish|Закрыть
Orqaga|Назад
Davom etish|Продолжить
Keyingi mahsulotlar|Следующие товары
Jami|Итого
Chegirma|Скидка
Chegirma ✎|Скидка ✎
To‘lov|Оплата
Naqd|Наличные
Naqd pul|Наличные
Karta|Карта
Qaytim|Сдача
To‘lovni yakunlash|Завершить оплату
Chekni chop etish|Печатать чек
Chek printeri|Принтер чеков
Chek printerini ulash|Подключить принтер чеков
Chek dizayni|Оформление чека
Chekdagi do‘kon nomi|Название магазина на чеке
Chek kengligi|Ширина чека
Savdo cheki|Чек продажи
PDF ulashish|Поделиться PDF
Bulut zaxirasi|Облачная копия
Bulutdan tiklash|Восстановить из облака
Bulutga zaxiralash|Копировать в облако
Kunlik hisobot|Отчёт за день
Haftalik tushum|Недельная выручка
Foyda|Прибыль
Hisoblangan foyda|Расчётная прибыль
Tushum|Выручка
Xarajat|Расход
+ Xarajat|+ Расход
Bugungi xarajat|Расходы сегодня
Kam qolgan|Мало товара
Tugagan|Нет в наличии
Yaroqlilik muddati|Срок годности
Arxivlangan mahsulotlar|Архив товаров
Arxiv bo‘sh.|Архив пуст.
Savat|Корзина
+ Savat|+ В корзину
Bo‘shatish|Очистить
Ko‘rish|Посмотреть
Bajarilmoqda…|Выполняется…
Kirilmoqda…|Вход…
Tayyor|Готово
Bugun|Сегодня
Kecha|Вчера
Barchasi|Все
Galereyadan rasm tanlash|Выбрать фото из галереи
Kamera orqali rasmga olish|Сделать фото
Do‘kon yaratish|Создать магазин
Dastlabki server sozlamasi|Первоначальная настройка сервера
Rasm orqali AI|Распознавание по фото
Faqat maxfiy bo‘lmagan mahsulot qadoqlari yoki oddiy nomlar ro‘yxati rasmini tanlang. Nakladnoy uchun Excel ishlating.|Выберите только фото общедоступной упаковки товаров или простого списка названий. Для накладных используйте Excel.
Ro‘yxat va katalog|Список и каталог
Nomlar|Названия
Katalog|Каталог
Ro‘yxat yaratish|Создать список
Ro‘yxatni tasdiqlang|Подтвердите список
Soni|Количество
Tasdiqlash va skanerga o‘tish|Подтвердить и открыть сканер
Skanerni ochish|Открыть сканер
Shtrix-kod|Штрихкод
Skanerlang yoki kiriting|Сканируйте или введите
✓ Kod kiritildi|✓ Код введён
Sotish narxi (so‘m)|Цена продажи (сум)
Noma’lum|Неизвестно
Tannarx noma’lum|Себестоимость неизвестна
Kiritilmagan|Не введено
Ustama %|Наценка %
Hisoblash|Рассчитать
Saqlash va keyingi mahsulot|Сохранить и перейти к следующему
Mavjud mahsulotga kirim va keyingi|Добавить к остатку и продолжить
Barcha yangi mahsulotlarni import qilish|Импортировать все новые товары
Saqlandi|Сохранено
Skanerlash kutilmoqda|Ожидание сканирования
Omborga qaytish|Вернуться на склад
✓ Tayyor!|✓ Готово!
Rasm mos emas · olib tashlash|Фото не подходит · удалить
AI taxminini tekshiring. Miqdor bo‘sh bo‘lsa, keyingi bosqichda 1 dona belgilanadi. Tannarx noma’lum bo‘lsa, foyda aniq chiqarilmaydi.|Проверьте результат ИИ. Если количество не указано, будет выбрана 1 шт. Без себестоимости прибыль не вычисляется точно.
Faqat ko‘rsatilgan mahsulotni kameraga qarating. Boshqa mahsulot bo‘lsa pastdagi ro‘yxatdan tanlang.|Поднесите к камере указанный товар. Другой товар выберите в списке ниже.
Noma’lum tannarxli mahsulotlar uchun hisobot aniq foyda chiqarmaydi. Uni tahrirlashdan to‘ldiring.|Для товаров с неизвестной себестоимостью прибыль не рассчитывается точно. Укажите себестоимость при редактировании.
`;
for(const line of entries.trim().split("\n")){const [key,value]=line.split("|");if(key&&value)dictionary[normalize(key)]=value}
const known=new Set([...labels,"Ilova tili",...Object.keys(dictionary)].map(normalize));
function cyrl(s:string){
 const m:Record<string,string>={"o‘":"ў","g‘":"ғ","sh":"ш","ch":"ч","yo":"ё","yu":"ю","ya":"я","ye":"е","a":"а","b":"б","d":"д","e":"е","f":"ф","g":"г","h":"ҳ","i":"и","j":"ж","k":"к","l":"л","m":"м","n":"н","o":"о","p":"п","q":"қ","r":"р","s":"с","t":"т","u":"у","v":"в","x":"х","y":"й","z":"з","‘":"ъ"};
 return s.replace(/\b(?:BIRKASSA|AI|Excel|CSV|PDF|AirPrint|Bluetooth|Android|iOS|QR|GTIN|API|Supabase)\b|o‘|g‘|sh|ch|yo|yu|ya|ye|[a-z‘]/gi,c=>{const v=m[c.toLowerCase()];return v?(c[0]===c[0].toUpperCase()&&c[0]!==c[0].toLowerCase()?v.toUpperCase():v):c});
}
export function translate(s:string,locale:Locale){if(locale==="uz")return s;const key=normalize(s);if(!known.has(key))return s;const next=locale==="ru"?dictionary[key]:cyrl(key);return next?s.replace(s.trim(),next):s}
