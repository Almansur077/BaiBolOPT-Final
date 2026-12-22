# BaiBolOPT • Final

Almansur Baidildanov

[Presentation](exam/BaiBolOPT.pptx) · [ER diagram](exam/ER.png) · [Database guide](exam/Database.html) · [SQL examples](exam/FindBuyer.sql) · [Languages](LANGUAGES.md)

This distribution excludes private database exports. DatabaseSeeder does not populate the database. Use a separate test database. DemoDataSeeder deletes existing products and categories.

# Baibol Backend API

Laravel 11 REST API для B2B платформы оптовых продаж.

## Быстрый старт

```bash
composer install
cp .env.example .env
php artisan key:generate
php artisan jwt:secret

# Создайте базу данных MariaDB
mysql -u root -p -e "CREATE DATABASE baibol_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# Настройте .env файл (DB_CONNECTION=mariadb)

php artisan migrate
php artisan storage:link
php artisan serve
```

**Примечание:** Проект настроен для MariaDB 10.6.24.

## API Endpoints

### Аутентификация
- `POST /api/auth/signup` - Регистрация
- `POST /api/auth/login` - Вход
- `GET /api/auth/user` - Текущий пользователь (JWT)
- `POST /api/auth/logout` - Выход (JWT)

### CRUD API
- `GET /api/{table}` - Получить записи
- `POST /api/{table}` - Создать запись (JWT)
- `PATCH /api/{table}/{id}` - Обновить запись (JWT)
- `DELETE /api/{table}/{id}` - Удалить запись (JWT)

### Файлы
- `POST /api/upload` - Загрузить изображение (JWT)

### RPC
- `POST /api/rpc/{function}` - Вызов RPC функции

### Специальные функции
- `POST /api/functions/create-employee` - Создать сотрудника (JWT)
- `POST /api/functions/reset-customer-password` - Сброс пароля (JWT)
- `POST /api/functions/send-telegram-notification` - Отправить уведомление
- `POST /api/functions/publish-product-to-telegram` - Публикация товара (JWT)
- `GET /api/functions/store-data-api/{token}/products` - API для AI ботов
- `GET /api/functions/store-data-api/{token}/orders` - API для AI ботов

## Документация

См. [BACKEND_SETUP.md](../BACKEND_SETUP.md) для подробных инструкций.

