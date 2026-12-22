// Shared by the Vite entry and the packaged Laravel frontend.
// Only complete interface phrases are matched. Never modify form values or API data.
(() => {
const entries = `Телеграм уведомления|Telegram хабарландырулары|Telegram notifications
Получайте уведомления о статусах заказа в Telegram|Тапсырыс күйі туралы Telegram арқылы хабарлама алыңыз|Receive order updates via Telegram
Учет всех заказов|Барлық тапсырыстарды есепке алу|Order tracking
Вся история ваших заказов в одном месте|Барлық тапсырысыңыздың тарихы бір жерде|See your full order history in one place
Онлайн каталог|Онлайн каталог|Online catalog
Просматривайте и заказывайте товары онлайн|Тауарларды онлайн қарап, тапсырыс беріңіз|Browse and order products online
Получайте скидки и бонусы за покупки|Сатып алғаныңыз үшін жеңілдіктер мен бонустар алыңыз|Earn discounts and rewards on purchases
✏️ Другой город (ввести вручную)|✏️ Басқа қала (қолмен енгізу)|✏️ Other city (enter manually)
Введите название города|Қала атауын енгізіңіз|Enter a city
Произошла ошибка|Қате орын алды|Something went wrong
Перезагрузить страницу|Бетті қайта жүктеу|Reload page
Детали ошибки|Қате туралы мәліметтер|Error details
Алматы|Алматы|Almaty
Астана|Астана|Astana
Шымкент|Шымкент|Shymkent
Караганда|Қарағанды|Karaganda
Актобе|Ақтөбе|Aktobe
Тараз|Тараз|Taraz
Павлодар|Павлодар|Pavlodar
Усть-Каменогорск|Өскемен|Oskemen
Семей|Семей|Semey
Атырау|Атырау|Atyrau
Костанай|Қостанай|Kostanay
Кызылорда|Қызылорда|Kyzylorda
Уральск|Орал|Oral
Петропавловск|Петропавл|Petropavl
Актау|Ақтау|Aktau
Темиртау|Теміртау|Temirtau
Туркестан|Түркістан|Turkistan
Кокшетау|Көкшетау|Kokshetau
Талдыкорган|Талдықорған|Taldykorgan
Экибастуз|Екібастұз|Ekibastuz
Попробуйте изменить параметры поиска|Іздеу шарттарын өзгертіп көріңіз|Try changing your search
О нашей компании|Біздің компания туралы|About us
Мы в социальных сетях|Әлеуметтік желілердегі парақшаларымыз|Follow us
Комментарий к заказу|Тапсырысқа түсініктеме|Order notes
Стандарт|Стандарт|Standard
Серебро|Күміс|Silver
Золото|Алтын|Gold
Все клиенты магазина с историей заказов|Дүкен клиенттері мен тапсырыс тарихы|Store customers and their order history
Все клиенты|Барлық клиенттер|All customers
Клиенты не найдены|Клиенттер табылмады|No customers found
В магазине пока нет клиентов с заказами|Дүкенде әзірше тапсырыс берген клиент жоқ|No customers have placed orders yet
Клиент имеет личный кабинет|Клиенттің жеке кабинеті бар|Registered customer
Клиент без личного кабинета (заказы по телефону)|Жеке кабинеті жоқ клиент (телефон арқылы тапсырыс)|Guest customer (phone orders)
Отозвать доступ к ценам|Бағаларды көру рұқсатын қайтарып алу|Revoke price access
Дать доступ к ценам|Бағаларды көруге рұқсат беру|Grant price access
С бронированием|Резерві бар|With reservations
Создать первый заказ|Алғашқы тапсырысты жасау|Create the first order
Номер|Нөмір|Number
В работе|Орындалуда|In progress
Готов|Дайын|Ready
Возвращен|Қайтарылды|Returned
История заказов|Тапсырыстар тарихы|Order history
Открыть|Ашу|Open
Открыть заказ|Тапсырысты ашу|Open order
Позвонить в магазин|Дүкенге қоңырау шалу|Call the store
Выйти из аккаунта|Аккаунттан шығу|Sign out
Заблокировать клиента|Клиентті бұғаттау|Block customer
Разблокировать клиента|Клиентті бұғаттан шығару|Unblock customer
Остатки товаров|Тауар қалдықтары|Stock levels
Забронированные|Резервке қойылғандар|Reserved items
К заказам с бронированием|Резерві бар тапсырыстарға өту|View reserved orders
На брони|Резервте|Reserved
БРОНЬ|РЕЗЕРВ|RESERVED
Низкий остаток|Қалдық аз|Low stock
Нет на складе|Қоймада жоқ|Out of stock
Управление задачами и делегирование|Тапсырмаларды басқару және бөлу|Manage and assign tasks
Новая задача|Жаңа тапсырма|New task
Завтра|Ертең|Tomorrow
История|Тарих|History
Заметки|Жазбалар|Notes
Заметка самому себе|Өзіме жазба|Note to self
Сохранение|Сақталуда|Saving
История задач|Тапсырмалар тарихы|Task history
Нет завершенных задач|Аяқталған тапсырмалар жоқ|No completed tasks
Нет задач|Тапсырма жоқ|No tasks
Название задачи|Тапсырма атауы|Task title
Введите название задачи|Тапсырма атауын енгізіңіз|Enter a task title
Добавьте описание задачи|Тапсырма сипаттамасын қосыңыз|Add a description
Срок выполнения|Орындау мерзімі|Due date
Приоритет|Басымдық|Priority
Низкий|Төмен|Low
Средний|Орташа|Medium
Высокий|Жоғары|High
Основная информация|Негізгі ақпарат|Basic information
Название магазина|Дүкен атауы|Store name
Ограниченный доступ к ценам|Бағаларды көруді шектеу|Restrict price access
Товары видны всем, цены только проверенным оптовым клиентам|Тауарларды барлығы, ал бағаларды тек расталған көтерме клиенттер көреді|Everyone can see products. Only verified wholesale customers see prices
Оформление|Безендіру|Appearance
Основной цвет магазина|Дүкеннің негізгі түсі|Store color
Контактная информация|Байланыс ақпараты|Contact information
Валюта и оплата|Валюта және төлем|Currency and payment
Финансовые настройки|Қаржы баптаулары|Financial settings
Программа лояльности|Адалдық бағдарламасы|Loyalty program
Изображения|Суреттер|Images
Цены|Бағалар|Prices
Остатки|Қалдықтар|Stock
Модификации|Нұсқалар|Variants
Авто|Авто|Auto
Введите артикул|Артикул енгізіңіз|Enter SKU
Без категории|Санатсыз|Uncategorized
Мин. количество|Ең аз саны|Minimum quantity
Минимальное количество, которое клиент может заказать|Клиент тапсырыс бере алатын ең аз сан|Minimum quantity a customer can order
Стикер|Жапсырма|Badge
Продается только упаковками|Тек қаптамамен сатылады|Sold in packs only
Тип упаковки|Қаптама түрі|Packaging type
Основное изображение|Негізгі сурет|Main image
Загрузить фото|Фото жүктеу|Upload photo
Камера|Камера|Camera
Загрузить|Жүктеу|Upload
Цена продажи|Сату бағасы|Sale price
Используется для расчета маржи в отчетах|Есептерде маржаны есептеу үшін қолданылады|Used to calculate margins in reports
Тип даты|Күн түрі|Date type
По дате обновления|Жаңартылған күні бойынша|By update date
По дате создания|Жасалған күні бойынша|By creation date
Активные фильтры|Белсенді сүзгілер|Active filters
Выбрано|Таңдалды|Selected
Выбрать все на странице|Беттегінің барлығын таңдау|Select all on this page
В наличии (>10)|Қоймада бар (>10)|In stock (>10)
Мало (1-10)|Аз (1-10)|Low (1-10)
Закончились (0)|Таусылды (0)|Out of stock (0)
Информация о сотруднике|Қызметкер туралы ақпарат|Staff details
Дата добавления|Қосылған күні|Date added
Статус доступа|Қолжетімділік күйі|Access status
Сменить пароль сотрудника|Қызметкердің құпиясөзін ауыстыру|Change staff password
Новый пароль|Жаңа құпиясөз|New password
Не подключен|Қосылмаған|Disconnected
Добавлен|Қосылды|Added
сотрудников|қызметкер|staff members
Сохранить изменения|Өзгерістерді сақтау|Save changes
Создать заказ|Тапсырыс жасау|Create order
Панель|Басқару тақтасы|Dashboard
На сборку|Жинауға|To pick
Каталог|Каталог|Catalog
Публикации|Жарияланымдар|Publications
Заказы|Тапсырыстар|Orders
База клиентов|Клиенттер базасы|Customers
Клиенты|Клиенттер|Customers
Склад|Қойма|Warehouse
Задачи|Тапсырмалар|Tasks
Аналитика|Талдау|Analytics
Отчеты|Есептер|Reports
Закупки|Сатып алу|Purchases
Сотрудники|Қызметкерлер|Staff
AI Аналитика|ЖИ талдауы|AI analytics
Уведомления|Хабарландырулар|Notifications
Настройки|Баптаулар|Settings
Руководство пользователя|Пайдаланушы нұсқаулығы|User guide
Выйти|Шығу|Sign out
Выход|Шығу|Sign out
Магазин|Дүкен|Store
Мой магазин|Менің дүкенім|My store
На сайт|Сайтқа өту|Visit site
Сайт|Сайт|Website
Профиль|Профиль|Profile
Мой профиль|Менің профилім|My profile
Мои заказы|Менің тапсырыстарым|My orders
Главная|Басты бет|Home
Добро пожаловать|Қош келдіңіз|Welcome
Обзор вашего магазина и статистика|Дүкенге шолу және статистика|Store overview and statistics
Всего заказов|Барлық тапсырыстар|Total orders
Новые заказы|Жаңа тапсырыстар|New orders
В обработке|Өңделуде|Processing
Завершено|Аяқталды|Completed
Все заказы|Барлық тапсырыстар|All orders
Новый|Жаңа|New
Завершен|Аяқталды|Completed
Отменен|Бас тартылды|Cancelled
Сборка|Жинау|Picking
На сборке|Жиналуда|Being picked
Собран|Жиналды|Picked
Отправлен|Жіберілді|Shipped
Доставлен|Жеткізілді|Delivered
Возврат|Қайтару|Return
Сегодня|Бүгін|Today
Вчера|Кеше|Yesterday
Неделя|Апта|Week
Месяц|Ай|Month
Выручка|Түсім|Revenue
Прибыль|Пайда|Profit
Продажи|Сатылымдар|Sales
Всего за период|Кезең бойынша барлығы|Period total
Вход в личный кабинет|Жеке кабинетке кіру|Sign in to your account
B2B Платформа|B2B платформасы|B2B platform
Номер телефона|Телефон нөмірі|Phone number
Пароль|Құпиясөз|Password
Вход|Кіру|Sign in
Войти|Кіру|Sign in
Нет аккаунта|Тіркелмедіңіз бе|No account
Есть аккаунт|Тіркелгенмін|I have an account
Уже есть аккаунт|Тіркелдіңіз бе|Already registered
Зарегистрироваться|Тіркелу|Sign up
Регистрация|Тіркелу|Registration
Создайте личный кабинет покупателя|Сатып алушының жеке кабинетін ашыңыз|Create a customer account
Подтвердите пароль|Құпиясөзді растаңыз|Confirm password
Минимум 6 символов|Кемінде 6 таңба|At least 6 characters
Пароли не совпадают|Құпиясөздер сәйкес емес|Passwords do not match
Неверный номер телефона или пароль|Телефон нөмірі немесе құпиясөз қате|Incorrect phone number or password
Ваше имя|Атыңыз|Your name
Имя|Аты|Name
Телефон|Телефон|Phone
Город|Қала|City
Адрес|Мекенжай|Address
Выберите город|Қаланы таңдаңыз|Select a city
Оптовая торговля|Көтерме сауда|Wholesale
Личный кабинет|Жеке кабинет|My account
Загрузка|Жүктелуде|Loading
Загружаем товары|Тауарлар жүктелуде|Loading products
Наш каталог|Біздің каталог|Our catalog
Каталог товаров|Тауарлар каталогы|Product catalog
Управление товарами и категориями|Тауарлар мен санаттарды басқару|Manage products and categories
Категории|Санаттар|Categories
Категория|Санат|Category
Все категории|Барлық санаттар|All categories
Бренды|Брендтер|Brands
Бренд|Бренд|Brand
Все бренды|Барлық брендтер|All brands
Бренды не найдены|Брендтер табылмады|No brands found
Нет доступных брендов|Қолжетімді бренд жоқ|No brands available
Поиск бренда|Бренд іздеу|Search brands
Поиск|Іздеу|Search
Поиск товаров|Тауарларды іздеу|Search products
Поиск по названию или артикулу|Атау немесе артикул бойынша іздеу|Search by name or SKU
Ничего не найдено|Ештеңе табылмады|No results
Товары не найдены|Тауарлар табылмады|No products found
Нет товаров|Тауар жоқ|No products
Начните с добавления первого товара в каталог|Каталогқа алғашқы тауарды қосыңыз|Add your first product to the catalog
Все товары|Барлық тауарлар|All products
Товары|Тауарлар|Products
Товар|Тауар|Product
Добавить товар|Тауар қосу|Add product
Импорт товаров|Тауарларды импорттау|Import products
Экспорт товаров|Тауарларды экспорттау|Export products
Прайс-лист|Бағалар тізімі|Price list
Формируется|Дайындалуда|Preparing
Фильтр|Сүзгі|Filter
Фильтры|Сүзгілер|Filters
Сбросить фильтр|Сүзгіні тазалау|Clear filter
Сбросить фильтры|Сүзгілерді тазалау|Clear filters
Сбросить все|Барлығын тазалау|Clear all
Сбросить|Тазалау|Reset
Только активные|Тек белсенділер|Active only
Только неактивные|Тек белсенді еместер|Inactive only
Остаток|Қалдық|Stock
Любой остаток|Кез келген қалдық|Any stock level
В наличии|Қоймада бар|In stock
Нет в наличии|Қоймада жоқ|Out of stock
Метки|Белгілер|Tags
Все метки|Барлық белгілер|All tags
Хит|Үздік|Bestseller
Новинка|Жаңа өнім|New arrival
Акция|Науқан|Sale
Упаковка|Қаптама|Packaging
Все упаковки|Барлық қаптамалар|All packaging
Поштучно|Данамен|Per unit
Линия|Қатар|Line
Короб|Қорап|Box
Мин. заказ|Ең аз тапсырыс|Min. order
Мин|Ең азы|Min
Цена от|Ең төмен баға|Min. price
Цена до|Ең жоғары баға|Max. price
Цена|Баға|Price
Название|Атауы|Name
Описание|Сипаттама|Description
Себестоимость|Өзіндік құн|Unit cost
Артикул|Артикул|SKU
Арт|Арт|SKU
Штрихкод|Штрихкод|Barcode
Модификация|Нұсқа|Variant
Количество|Саны|Quantity
шт|дана|pcs
Цена по запросу|Баға сұрау бойынша|Price on request
Доступ к ценам|Бағаларды көру рұқсаты|Price access
Запросить доступ|Рұқсат сұрау|Request access
Дать доступ|Рұқсат беру|Grant access
Отозвать|Қайтарып алу|Revoke
Оптовая цена применена|Көтерме баға қолданылды|Wholesale price applied
Оптовая скидка|Көтерме жеңілдік|Wholesale discount
Оптовые скидки|Көтерме жеңілдіктер|Wholesale discounts
мелко-оптовая от|шағын көтерме сауда|small wholesale from
крупный опт от|ірі көтерме сауда|bulk orders from
Скидка|Жеңілдік|Discount
Экономия|Үнем|Savings
Корзина|Себет|Cart
В корзину|Себетке|Add to cart
Добавить в корзину|Себетке қосу|Add to cart
В корзине|Себетте|In cart
Корзина пуста|Себет бос|Your cart is empty
Добавьте товары в корзину для оформления заказа|Тапсырыс беру үшін себетке тауар қосыңыз|Add products to your cart to check out
Минимальная сумма заказа|Ең аз тапсырыс сомасы|Minimum order value
Добавьте товаров еще на|Тағы тауар қосыңыз|Add items worth
Оформление заказа|Тапсырысты рәсімдеу|Checkout
Оформить заказ|Тапсырыс беру|Place order
Контактные данные|Байланыс деректері|Contact details
Создать личный кабинет для отслеживания заказов и накопления бонусов|Тапсырыстарды бақылау және бонус жинау үшін тіркелу|Create an account to track orders and earn rewards
Доставка|Жеткізу|Delivery
Способ доставки|Жеткізу тәсілі|Delivery method
Самовывоз|Өзі алып кету|Pickup
Для Алматы|Алматы үшін|For Almaty
Грузоперевозка|Жүк тасымалы|Freight
Расчет после сборки|Жинаудан кейін есептеледі|Calculated after picking
Способ оплаты|Төлем тәсілі|Payment method
Наличные|Қолма-қол|Cash
Комментарий|Түсініктеме|Comment
Дополнительные пожелания к заказу|Тапсырысқа қосымша тілектер|Special instructions
Ваш заказ|Тапсырысыңыз|Your order
Заказ оформлен|Тапсырыс қабылданды|Order placed
успешно создан|сәтті жасалды|was placed successfully
Мы свяжемся с вами в ближайшее время для подтверждения заказа|Тапсырысты растау үшін сізбен жақында хабарласамыз|We will contact you shortly to confirm your order
Перейти к заказу|Тапсырысқа өту|View order
Вернуться к покупкам|Сатып алуды жалғастыру|Continue shopping
Вернуться в каталог|Каталогқа оралу|Back to catalog
На главную|Басты бетке|Home
Итого|Барлығы|Total
Сумма|Сома|Amount
Всего|Барлығы|Total
Оплата|Төлем|Payment
Оплачено|Төленді|Paid
Долг|Қарыз|Debt
С долгом|Қарызы бар|Outstanding balance
Все|Барлығы|All
Все методы|Барлық әдістер|All methods
Все способы|Барлық тәсілдер|All options
Все статусы|Барлық күйлер|All statuses
Заказ|Тапсырыс|Order
Номер заказа|Тапсырыс нөмірі|Order number
Информация о клиенте|Клиент туралы ақпарат|Customer details
Примечания|Ескертпелер|Notes
История статусов|Күйлер тарихы|Status history
Управление заказами и их статусами|Тапсырыстар мен олардың күйлерін басқару|Manage orders and their status
Экспорт|Экспорт|Export
Номер, клиент, телефон|Нөмір, клиент, телефон|Number, customer, phone
Расширенные фильтры|Қосымша сүзгілер|Advanced filters
Статус|Күйі|Status
Дата|Күні|Date
Дата от|Басталу күні|Start date
Дата до|Аяқталу күні|End date
Нет заказов|Тапсырыс жоқ|No orders
Клиент|Клиент|Customer
Поиск по имени или телефону|Аты немесе телефон бойынша іздеу|Search by name or phone
Управление командой магазина|Дүкен тобын басқару|Manage store staff
Добавить сотрудника|Қызметкер қосу|Add staff member
Сотрудник|Қызметкер|Staff member
Роль|Рөлі|Role
Продавец|Сатушы|Seller
Менеджер|Менеджер|Manager
Сборщик|Жинаушы|Picker
Нет сотрудников|Қызметкерлер жоқ|No staff members
Заблокирован|Бұғатталған|Blocked
Просмотр|Қарау|View
Сменить пароль|Құпиясөзді ауыстыру|Change password
Разблокировать|Бұғаттан шығару|Unblock
Заблокировать|Бұғаттау|Block
Активен|Белсенді|Active
Действия|Әрекеттер|Actions
Добавить|Қосу|Add
Удалить|Жою|Delete
Создать|Жасау|Create
Сохранить|Сақтау|Save
Редактировать|Өңдеу|Edit
Изменить|Өзгерту|Edit
Отмена|Бас тарту|Cancel
Отменить|Бас тарту|Cancel
Закрыть|Жабу|Close
Назад|Артқа|Back
Вперед|Алға|Next
Стр|Бет|Page
Страница|Бет|Page
из|ішінен|of
Показано|Көрсетілді|Showing
Подробнее|Толығырақ|Details
Повторить|Қайталау|Retry
Ошибка|Қате|Error
Пожалуйста, подождите|Күте тұрыңыз|Please wait
Связь|Байланыс|Contact
Мы предлагаем качественные товары по оптовым ценам для вашего бизнеса|Бизнесіңізге сапалы тауарларды көтерме бағамен ұсынамыз|We offer quality products at wholesale prices for your business
Платформа автоматизации оптовой торговли — BaiBolOPT|Көтерме сауданы автоматтандыру платформасы — BaiBolOPT|Wholesale automation platform — BaiBolOPT`;
const dictionary = new Map(entries.split('\n').map(line => {
  const words = line.split('|');
  return [words[0], words];
}));
const codes = ['ru','kk','en'];
let index = 0;
try { index = Math.max(0,codes.indexOf(localStorage.getItem('baibol.lang'))); } catch {}
const original = new WeakMap();
const attributes = ['title','placeholder','aria-label'];
function update(node,key) {
  const current = key ? node.getAttribute(key) : node.nodeValue;
  if (!current) return;
  const record = original.get(node) || {};
  const raw = record[key]?.output === current ? record[key].raw : current;
  const parts = raw.match(/^(\s*)(.*?)([\s.,:!?*#→…№(–\-]*)$/s);
  const options = dictionary.get(parts[2]);
  if (!options) { delete record[key]; return; }
  const output = parts[1]+options[index]+parts[3];
  record[key] = {raw,output};
  original.set(node,record);
  if (current === output) return;
  if (key) node.setAttribute(key,output);
  else node.nodeValue = output;
}
function translate(node) {
  if (!node.isConnected || node.parentElement?.closest('script,style,textarea,option:not([value]),[contenteditable=true],[translate=no]')) return;
  if (node.nodeType === 3) return update(node,'');
  if (node.nodeType !== 1 || node.matches('script,style,textarea,option:not([value]),[contenteditable=true],[translate=no]')) return;
  for (const key of attributes) if (node.hasAttribute(key)) update(node,key);
  node.childNodes.forEach(translate);
}
const menu = document.createElement('select');
menu.translate = false;
menu.setAttribute('aria-label','Язык / Тіл / Language');
menu.style.cssText='position:fixed;right:12px;bottom:calc(76px + env(safe-area-inset-bottom));z-index:9999;border:1px solid #94a3b8;border-radius:18px;background:white;color:#12304a;padding:6px 9px;font:600 14px system-ui;cursor:pointer;box-shadow:0 2px 8px #0002';
['RU','ҚАЗ','EN'].forEach((label,i)=>menu.add(new Option(label,codes[i])));
menu.selectedIndex = index;
document.body.append(menu);
function apply() {
  index = menu.selectedIndex;
  document.documentElement.lang = codes[index];
  translate(document.body);
}
menu.onchange = () => {
  apply();
  try { localStorage.setItem('baibol.lang',codes[index]); } catch {}
};
apply();
new MutationObserver(changes=>{
  for (const event of changes) {
    if(event.type==='childList') event.addedNodes.forEach(translate);
    else if(event.type==='attributes') update(event.target,event.attributeName);
    else translate(event.target);
  }
}).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
const style=document.createElement('style');
style.textContent='@media print{select[translate=no]{display:none!important}}';
document.head.append(style);
})();
