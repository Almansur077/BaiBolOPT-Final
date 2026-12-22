# Настройка MariaDB 10.6.24 для проекта

## Проверка установки MariaDB

```bash
# Проверка версии
mysql --version
# или
mariadb --version

# Должна быть версия 10.6.24 или выше
```

## Создание базы данных

```bash
# Войдите в MariaDB
mysql -u root -p

# Создайте базу данных
CREATE DATABASE baibol_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

# Выйдите
EXIT;
```

Или одной командой:
```bash
mysql -u root -p -e "CREATE DATABASE baibol_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

## Настройка .env файла

В файле `backend/.env` установите:

```env
DB_CONNECTION=mariadb
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=baibol_db
DB_USERNAME=root
DB_PASSWORD=ваш_пароль
```

## Проверка подключения

```bash
# Проверка подключения через Laravel
cd backend
php artisan db:show

# Или проверка через клиент MariaDB
mysql -u root -p baibol_db -e "SELECT DATABASE();"
```

## Запуск миграций

```bash
cd backend
php artisan migrate
```

## Преимущества MariaDB 10.6.24

- ✅ Поддержка JSON полей
- ✅ Оптимизированная производительность
- ✅ Расширенные возможности
- ✅ Современная версия с полной поддержкой Laravel 11


