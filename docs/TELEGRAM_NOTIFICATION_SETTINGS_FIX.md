# Исправление повреждённых notification_settings (telegram_bots / customer_chat_ids)

## Причина

В поле `notification_settings` (JSON) иногда попадало значение вида `{"0":"{","1":"\"","2":"n",...}` — по сути, объект с ключами `"0"`, `"1"`, `"2"` и т.д., где значения — отдельные символы строки.

Это происходило из‑за **spread строки в JavaScript**: если с API приходит `notification_settings` как строка (например `'{"new_order":true,...}'`), а во фронте делают:

```js
const newSettings = { ...chatConfig.notification_settings, [key]: value };
```

то `...строка` в JS даёт объект с числовыми ключами по символам: `{ 0: "{", 1: "\"", 2: "n", ... }`. Этот объект отправлялся в API и сохранялся в БД как есть.

## Что сделано в коде

1. **Backend (QueryBuilderService)**  
   При `insert`/`update` для таблиц `telegram_bots` и `customer_chat_ids` поле `notification_settings` теперь нормализуется:
   - если пришла строка с валидным JSON — декодируется и сохраняется как объект;
   - если пришёл массив с ключами только `"0","1","2",...` (признак «распакованной строки») — подставляются дефолтные настройки.

2. **Frontend (CustomerTelegramSettings)**  
   При загрузке данных из API `notification_settings` всегда приводятся к объекту (строка парсится через `normalizeNotificationSettings`), поэтому spread по строке больше не выполняется.

В `TelegramBotSettings` нормализация при загрузке уже была (`normalizeNotificationSettings`), поэтому доработка была только в `CustomerTelegramSettings` и в бэкенде.

## Что сделать вручную в базе

Имеет смысл **вручную поправить уже повреждённые строки** в БД (или удалить и заново создать бота/чат, если так удобнее).

### Вариант 1: Обновить значение (рекомендуется)

Для **telegram_bots** (одна повреждённая запись, например `id = 2`):

```sql
UPDATE telegram_bots
SET notification_settings = '{"new_order":true,"order_status":true,"payment":true,"low_stock":true}'
WHERE id = 2;
```

Для **customer_chat_ids** (если есть повреждённые записи):

```sql
UPDATE customer_chat_ids
SET notification_settings = '{"order_status":true,"promotions":true}'
WHERE JSON_TYPE(notification_settings) = 'OBJECT'
  AND JSON_CONTAINS_PATH(notification_settings, 'one', '$."0"');
```

(Условие с `$."0"` отсекает «нормальные» объекты с ключами вроде `new_order` и оставляет только объекты с числовыми ключами.)

### Вариант 2: Удалить строки

Если запись не нужна (например, тестовый бот), можно просто удалить её:

```sql
DELETE FROM telegram_bots WHERE id = 2;
```

После правок в коде новые и обновлённые записи будут сохраняться уже с корректным JSON; старые повреждённые нужно один раз поправить или удалить вручную, как выше.
