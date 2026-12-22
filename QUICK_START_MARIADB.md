# Быстрый старт с MariaDB 10.6.24

## Шаг 1: Проверка MariaDB

```bash
# Проверка версии
mysql --version
# или
mariadb --version

# Должна быть версия 10.6.24 или выше
```

## Шаг 2: Создание базы данных

```bash
# Создайте базу данных
mysql -u root -p -e "CREATE DATABASE baibol_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

## Шаг 3: Настройка backend

```bash
cd backend

# Установите зависимости (если еще не установили)
composer install

# Создайте .env файл
cp .env.example .env

# Сгенерируйте ключи
php artisan key:generate
php artisan jwt:secret
```

## Шаг 4: Настройка .env

Откройте `backend/.env` и установите:

```env
DB_CONNECTION=mariadb
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=baibol_db
DB_USERNAME=root
DB_PASSWORD=ваш_пароль_mariaDB

JWT_SECRET=будет_сгенерирован_автоматически
FRONTEND_URL=http://localhost:5173
```

## Шаг 5: Запуск миграций

```bash
# Запустите миграции
php artisan migrate

# Создайте storage link
php artisan storage:link
```

## Шаг 6: Запуск сервера

```bash
php artisan serve
```

Сервер будет доступен по адресу `http://localhost:8000`

## Проверка работоспособности

```bash
# Health check
curl http://localhost:8000/health

# Должен вернуть:
# {"status":"ok","timestamp":"2024-..."}
```

## Дополнительная документация

- [BACKEND_SETUP.md](BACKEND_SETUP.md) - Подробная инструкция по настройке
- [DATABASE_MIGRATION.md](DATABASE_MIGRATION.md) - Описание миграции БД
- [backend/MARIADB_SETUP.md](backend/MARIADB_SETUP.md) - Детальная настройка MariaDB

