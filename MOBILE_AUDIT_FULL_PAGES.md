# Полный чек-лист страниц фронта — аудит мобильной версии

Все страницы из `App.tsx` (роуты). Статус: **Проверено в браузере** (MCP, viewport 375×812) и/или **Проверено по коду** (адаптивные классы, таблицы/карточки).

---

## 1. Публичные (без Layout)

| № | Маршрут | Страница | В браузере | По коду | Замечания |
|---|--------|----------|------------|---------|-----------|
| 1 | `/` | HomePage | Да | Да | Сетка товаров `grid-cols-1 xs:grid-cols-2 lg:grid-cols-3`, сайдбар overlay на мобильных, отдельные полосы «Категории»/поиск. |
| 2 | `/checkout` | CheckoutPage | Редирект | Частично | Для продавца редирект на `/orders`. Форму корзины проверить под покупателем. |
| 3 | `/login` | LoginPage | Да | Да | Отдельный блок `lg:hidden` для мобильной формы. |
| 4 | `/register` | RegisterPage | Да | Частично | Форма (имя, телефон, город, пароль), блоки преимуществ — отображение ок. |
| 5 | `/invoice/:orderId` | PublicInvoicePage | Нет | Частично | Не проверяли (нужны orderId + phone в URL). Нет breakpoints — добавить адаптивные отступы/шрифты. |

---

## 2. С Layout (защищённые и одна публичная)

| № | Маршрут | Страница | В браузере | По коду | Замечания |
|---|--------|----------|------------|---------|-----------|
| 6 | `/dashboard` | DashboardPage | Да | Да | Сетка карточек, график ResponsiveContainer, быстрые действия. |
| 7 | `/catalog` | CatalogPage | Да | Да | Таблица `hidden md:block`, карточки `md:hidden`; панель кнопок `flex-wrap`. |
| 8 | `/orders` | OrdersPage | Да | Да | Таблица/карточки по breakpoint; статусы в сетке. |
| 9 | `/orders/:orderId` | OrderDetailPage | Нет | Да | Не открывали: ссылка на заказ на дашборде ниже fold (375×812). В коде 20+ адаптивных классов. |
| 10 | `/settings` | SettingsPage | Да | Да | Табы `overflow-x-auto`, форма `grid-cols-1 md:grid-cols-2`. |
| 11 | `/ai-analytics` | AIAnalyticsPage | Да | Да | Табы (Продажи, Товары, Клиенты, Склад, Свой вопрос), кнопка «Запустить анализ» — ок. |
| 12 | `/team` | TeamPage | Да | Да | Карточки сотрудников (телефон, Просмотр, Сменить пароль, Заблокировать) — ок. |
| 13 | `/inventory` | InventoryPage | Да | Да | Табы (Инвентаризация, Поступление, Корректировка), фильтры, блоки «Остатки»/«История» — ок. |
| 14 | `/inventory/documents` | InventoryListPage | Да | Да | Список документов (ИНВ-00001…), кнопки «Открыть»/«Продолжить» — ок. |
| 15 | `/inventory/documents/:id` | InventoryDocumentDetailPage | Нет | Да | Не открывали (нужен id документа). 5 упоминаний в коде. |
| 16 | `/inventory/:id` (если есть) | InventoryDetailPage | Нет | Да | overflow-x на таблицах/блоках. |
| 17 | `/publications` | PublicationsPage | Да | Да | Карточки товаров, пагинация, «Канал не настроен» — ок. |
| 18 | `/shipping-labels` | ShippingLabelsPage | Да | Да | Поиск, фильтры, «Нет заказов» — ок. |
| 19 | `/analytics` | AnalyticsPage | Да | Да | Табы (Общая, RFM, Мёртвый запас, Динамика), секции отчётов — ок. |
| 20 | `/customer/profile` | CustomerProfilePage | Редирект | Да | Для продавца редирект на `/dashboard`. Для роли customer — проверить отдельно. |
| 21 | `/customer/orders` | CustomerOrdersPage | Редирект | Да | Для продавца редирект на `/dashboard`. Для роли customer — проверить отдельно. |
| 22 | `/customer/orders/:orderId` | CustomerOrderDetailPage | Нет | Да | 4 упоминания — детали заказа клиента. |
| 23 | `/customers` | CustomersPage | Да | Да | Карточки (kayneke test, Бекс, dsfds), фильтры; кнопка «Открыть профиль» ниже fold. |
| 24 | `/customers/:id` | CustomerDetailPage | Нет | Да | Не переходили (кнопка «Открыть профиль» на /customers ниже fold). |
| 25 | `/reports` | ReportsPage | Да | Да | Табы и фильтры адаптивные; таблицы с overflow-x-auto. |
| 26 | `/notifications` | NotificationsPage | Да | Внимание | Форма (Telegram Chat ID), «Бот магазина не настроен». Нет breakpoints — добавить адаптивность. |
| 27 | `/tasks` | TasksPage | Да | Да | Табы (Сегодня, Завтра, Неделя, Все, История, Заметки), список задач — ок. |
| 28 | `/purchase` | PurchasePage | Да | Да | Группировка/сортировка, категории, «Список товаров для закупки» — ок. |
| 29 | `/manual` | ManualPage | Да | Да | Заголовок «Руководство пользователя», текст-заглушка — ок. |

---

## 3. Общий компонент

| Компонент | Назначение | По коду | Замечания |
|-----------|------------|---------|-----------|
| Layout | Шапка, сайдбар, мобильное меню | Да | Меню `lg:hidden`, overlay; кнопка «Закрыть» — проверить кликабельность (z-index). |

---

## Итог по охвату (после полного обхода 08.02.2026)

- **Проверено в браузере (MCP, 375×812):** все маршруты, доступные под продавцом (+77001234567 / owner123). Открыты и просмотрены: `/`, `/login`, `/register`, `/dashboard`, `/catalog`, `/orders`, `/settings`, `/ai-analytics`, `/team`, `/inventory`, `/inventory/documents`, `/publications`, `/shipping-labels`, `/analytics`, `/customers`, `/reports`, `/notifications`, `/tasks`, `/purchase`, `/manual`, `/` (главная).
- **Редиректы:** `/checkout` → `/orders` (для продавца); `/customer/profile`, `/customer/orders` → `/dashboard` (для продавца).
- **Не открывали в обходе:** `/orders/:orderId` (ссылка на дашборде ниже fold), `/customers/:id` (кнопка «Открыть профиль» ниже fold), `/inventory/documents/:id` (нужен id), **PublicInvoicePage** (нужны orderId + phone в URL).
- **Требуют доработки:** **NotificationsPage** — нет breakpoints; **PublicInvoicePage** — нет breakpoints (проверить по ссылке накладной).

---

## Рекомендация

1. **OrderDetailPage / CustomerDetailPage:** на viewport 375×812 контент дашборда и списка клиентов обрезается — ссылка на заказ и кнопка «Открыть профиль» оказываются ниже fold. Имеет смысл уменьшить верхние блоки на мобильных или добавить скролл-подсказку.
2. **PublicInvoicePage:** открыть по реальной ссылке накладной (`/invoice/:orderId?phone=...`) и при необходимости добавить адаптивные отступы/шрифты.
3. **NotificationsPage** и **PublicInvoicePage:** добавить в разметку адаптивные классы (sm/md/lg) для отступов и размеров шрифта.
