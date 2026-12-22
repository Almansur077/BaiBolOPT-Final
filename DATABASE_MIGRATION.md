# Миграция базы данных PostgreSQL → MariaDB 10.6.24

## Изменения в схеме

### Типы данных

- `uuid` → `BIGINT UNSIGNED AUTO_INCREMENT` (ID таблиц)
- `text` → `TEXT` или `VARCHAR(255)` где уместно
- `numeric` → `DECIMAL(12,2)`
- `jsonb` → `JSON` (MariaDB 10.6+ поддерживает)
- `timestamptz` → `TIMESTAMP` или `DATETIME`
- `boolean` → `TINYINT(1)`
- `gen_random_uuid()` → `AUTO_INCREMENT`

### Основные изменения

1. **ID полей**: Все таблицы используют `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY` вместо UUID
2. **Внешние ключи**: Обновлены для работы с числовыми ID
3. **Индексы**: Сохранены все индексы из PostgreSQL схемы
4. **ENUM типы**: Конвертированы в MariaDB ENUM
5. **JSON поля**: Используется тип JSON (MariaDB 10.6+ поддерживает)
6. **Совместимость**: Все миграции работают без изменений

### Таблицы

Все таблицы созданы через Laravel миграции в директории `backend/database/migrations/`:

- stores
- profiles
- categories
- products
- product_variants
- orders
- order_items
- order_status_history
- payments
- order_returns
- order_return_items
- order_additional_expenses
- additional_expenses
- custom_payment_methods
- inventory_transactions
- inventory_documents
- inventory_document_items
- telegram_bots
- customer_chat_ids
- telegram_channel_settings
- product_publications
- order_picking_sessions

## Миграция данных

Если у вас есть существующие данные в PostgreSQL:

1. Экспортируйте данные из PostgreSQL в CSV или SQL формат
2. Конвертируйте UUID в числовые ID (если используете AUTO_INCREMENT)
3. Импортируйте данные в MariaDB

**Создание базы данных MariaDB:**
```bash
mysql -u root -p -e "CREATE DATABASE baibol_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

## Запуск миграций

```bash
cd backend
php artisan migrate
```

Для отката миграций:

```bash
php artisan migrate:rollback
```

