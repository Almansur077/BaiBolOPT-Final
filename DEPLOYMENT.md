# Инструкция по развертыванию на продакшене через Laravel Toolkit

## Подготовка к развертыванию

### 1. Настройка в Laravel Toolkit установщике

На странице установки приложения:

1. **Домен**: `demo.baibol-opt.kz` (уже указан)

2. **Вариант установки**: Выбрать **"Установить из удаленного репозитория"** ✅ (уже выбрано)

3. **Репозиторий**: Вставить URL репозитория:
   ```
   https://github.com/Almansur077/BaiBolOPT-Final.git
   ```
   или если нужен SSH:
   ```
   git@github.com:Almansur077/BaiBolOPT-Final.git
   ```

4. **SSH ключ**: 
   - Скопировать открытый SSH ключ из поля "Открытый ключ SSH:"
   - Добавить этот ключ в GitHub:
     - Перейти в GitHub → Settings → SSH and GPG keys
     - Нажать "New SSH key"
     - Вставить скопированный ключ
     - Сохранить

5. **Нажать "Установить приложение"**

### 2. После установки через Laravel Toolkit

✅ **Файлы Laravel уже находятся в корне проекта**, поэтому Laravel Toolkit:
- Найдет `composer.json` в корне
- Автоматически выполнит `composer install` после клонирования
- Создаст структуру проекта

**Примечание**: 
- Frontend статические файлы перемещены в папку `public-frontend/`, чтобы не конфликтовать с Laravel `public/` директорией
- После установки Laravel Toolkit может показать предупреждение о `proc_open` - это нормально, пакеты установятся через PHP zip extension
- Выполните `php setup.php` для автоматической настройки (см. раздел 4)

### 3. Настройка .env файла

После установки создать/настроить `.env` файл в корне Laravel приложения:

```env
APP_NAME="BaiBol OPT"
APP_ENV=production
APP_KEY=
APP_DEBUG=false
APP_TIMEZONE=UTC
APP_URL=https://demo.baibol-opt.kz

APP_LOCALE=ru
APP_FALLBACK_LOCALE=ru
APP_FAKER_LOCALE=ru_RU

APP_MAINTENANCE_DRIVER=file
APP_MAINTENANCE_STORE=database

BCRYPT_ROUNDS=12

LOG_CHANNEL=stack
LOG_STACK=single
LOG_DEPRECATIONS_CHANNEL=null
LOG_LEVEL=error

DB_CONNECTION=mariadb
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=baibol_db
DB_USERNAME=your_db_user
DB_PASSWORD=your_db_password

SESSION_DRIVER=database
SESSION_LIFETIME=120
SESSION_ENCRYPT=false
SESSION_PATH=/
SESSION_DOMAIN=null

BROADCAST_CONNECTION=log
FILESYSTEM_DISK=local
QUEUE_CONNECTION=database

CACHE_STORE=database
CACHE_PREFIX=

MEMCACHED_HOST=127.0.0.1

REDIS_CLIENT=phpredis
REDIS_HOST=127.0.0.1
REDIS_PASSWORD=null
REDIS_PORT=6379

MAIL_MAILER=log
MAIL_HOST=127.0.0.1
MAIL_PORT=2525
MAIL_USERNAME=null
MAIL_PASSWORD=null
MAIL_ENCRYPTION=null
MAIL_FROM_ADDRESS="hello@example.com"
MAIL_FROM_NAME="${APP_NAME}"

AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_DEFAULT_REGION=us-east-1
AWS_BUCKET=
AWS_USE_PATH_STYLE_ENDPOINT=false

VITE_APP_NAME="${APP_NAME}"

# Frontend URL for CORS and Telegram links
FRONTEND_URL=https://demo.baibol-opt.kz

# JWT Secret (generate with: php artisan jwt:secret)
JWT_SECRET=
```

### 4. После установки через Laravel Toolkit

Laravel Toolkit автоматически выполнит `composer install` после клонирования репозитория. 

**ВАЖНО**: После установки через Laravel Toolkit выполните следующие шаги:

#### Шаг 1: Выполнить автоматическую настройку

Через SSH подключитесь к серверу и выполните:

```bash
cd /path/to/demo.baibol-opt.kz

# Удалить старый composer.lock (если Laravel Toolkit создал его с несовместимыми версиями)
rm -f composer.lock

# Обновить зависимости для PHP 8.2 (создаст новый composer.lock)
composer update --no-dev --optimize-autoloader

# ✅ Примечание: Предупреждение "proc_open is disabled" не критично - 
# пакеты установятся через PHP zip extension.

# Выполнить автоматическую настройку (работает даже если proc_open отключен)
# Скрипт создаст: .env файл, APP_KEY, необходимые директории, storage symlink
php setup.php
```

#### Шаг 2: Настроить .env файл ⚠️ КРИТИЧНО!

**ВАЖНО**: Без правильной настройки `.env` приложение не будет работать!

Откройте `.env` файл через веб-интерфейс Laravel Toolkit или через SSH и настройте:

```env
# База данных (настройте под ваш сервер) - ОБЯЗАТЕЛЬНО!
DB_CONNECTION=mariadb
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=baibol_db
DB_USERNAME=your_db_user
DB_PASSWORD=your_db_password  # ⚠️ ОБЯЗАТЕЛЬНО укажите пароль! Не оставляйте пустым!

# JWT Secret (сгенерируйте случайную строку)
JWT_SECRET=your_jwt_secret_here

# Frontend URL
FRONTEND_URL=https://demo.baibol-opt.kz

# APP_URL
APP_URL=https://demo.baibol-opt.kz
```

**Сгенерировать JWT_SECRET:**
```bash
# Через SSH (если доступен)
openssl rand -base64 32

# Или через веб-интерфейс Laravel Toolkit добавьте в .env вручную
```

**⚠️ Частые ошибки:**
- `Access denied for user 'root'@'localhost' (using password: NO)` - означает, что `DB_PASSWORD` пустой или не указан
- Убедитесь, что все поля БД заполнены правильно
- Проверьте, что база данных существует и пользователь имеет права доступа

#### Шаг 3: Настроить права доступа

**ВАЖНО**: Директории `bootstrap/cache` и `storage/framework/views` должны существовать и иметь права на запись!

Через SSH выполните:

```bash
# Убедиться, что директории созданы (setup.php уже это сделал)
# Но проверим и установим права:

chmod -R 775 storage bootstrap/cache
chown -R www-data:www-data storage bootstrap/cache

# Особенно важно для view cache:
mkdir -p storage/framework/views
chmod 775 storage/framework/views
chown www-data:www-data storage/framework/views

# Или если пользователь другой (проверьте через whoami):
# chown -R $(whoami):www-data storage bootstrap/cache
```

#### Шаг 3.5: Очистить кеш конфигурации (если ошибка "Please provide a valid cache path")

Если после обновления репозитория все еще возникает ошибка "Please provide a valid cache path":

```bash
# Удалить кешированные конфигурационные файлы
rm -f bootstrap/cache/config.php
rm -f bootstrap/cache/services.php
rm -f bootstrap/cache/packages.php

# Убедиться, что config/view.php существует и обновлен
ls -la config/view.php
# Должен показать файл с датой последнего коммита

# Проверить содержимое (должно быть storage_path('framework/views'), а не realpath)
grep compiled config/view.php
# Должно показать: storage_path('framework/views')
```

**Через веб-интерфейс Laravel Toolkit:**
- Откройте "File Manager"
- Найдите папки `storage` и `bootstrap/cache`
- Установите права 775 для обеих папок

#### Шаг 4: Выполнить миграции

**Через веб-интерфейс Laravel Toolkit:**
- Откройте раздел "Artisan Commands" или "Terminal"
- Выполните: `php artisan migrate --force`

**Или через SSH:**
```bash
php artisan migrate --force
```

#### Шаг 5: Создать владельца магазина (seller)

**ВАЖНО**: Перед заполнением демо-данными необходимо создать пользователя с ролью `seller` (владелец магазина).

**Через веб-интерфейс Laravel Toolkit:**
- Откройте раздел "Artisan Commands" или "Terminal"
- Выполните: `php artisan db:seed --class=OwnerSeeder --force`

**Или через SSH:**
```bash
php artisan db:seed --class=OwnerSeeder --force
```

Это создаст:
- Пользователя с ролью `seller` (владелец магазина)
- Если магазина нет, создаст тестовый магазин
- **Учетные данные по умолчанию:**
  - Телефон: `+77001234567`
  - Пароль: `owner123`
  - **⚠️ ВАЖНО: Измените пароль после первого входа!**

**Примечание**: Если `proc_open` отключен, команда может не работать. В этом случае можно создать владельца вручную через SQL или веб-интерфейс.

#### Шаг 6: Заполнить базу данных демо-данными (опционально)

Если нужно заполнить базу данных тестовыми данными (категории, товары):

**Через веб-интерфейс Laravel Toolkit:**
- Откройте раздел "Artisan Commands" или "Terminal"
- Выполните: `php artisan db:seed --force`

**Или через SSH:**
```bash
php artisan db:seed --force
```

Это создаст:
- 5 категорий (Овощи, Фрукты, Молочные продукты, Мясо и птица, Бакалея)
- 10 товаров с полными данными

**Примечание**: Если `proc_open` отключен, команда может не работать. В этом случае можно создать данные вручную через веб-интерфейс приложения.

#### Шаг 6: Оптимизация (опционально)

Если команды artisan работают (proc_open включен):

```bash
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

**Примечание**: Если `proc_open` отключен, эти команды могут не работать. Это не критично - приложение будет работать и без кеширования.

### 5. Настройка веб-сервера (Nginx/Apache)

**ВАЖНО**: Document Root должен указывать на `public/` директорию Laravel!

#### Через Laravel Toolkit:

1. Откройте Laravel Toolkit для домена `demo.baibol-opt.kz`
2. Найдите настройки "Document Root" или "Web Server Settings"
3. Убедитесь, что Document Root указывает на: `/var/www/vhosts/baibol-opt.kz/demo.baibol-opt.kz/public`
4. **НЕ** на корень проекта, а именно на `public/` директорию!

#### Nginx конфигурация (пример)

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name demo.baibol-opt.kz;
    root /var/www/vhosts/baibol-opt.kz/demo.baibol-opt.kz/public;

    add_header X-Frame-Options "SAMEORIGIN";
    add_header X-Content-Type-Options "nosniff";

    index index.php;

    charset utf-8;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location = /favicon.ico { access_log off; log_not_found off; }
    location = /robots.txt  { access_log off; log_not_found off; }

    error_page 404 /index.php;

    location ~ \.php$ {
        fastcgi_pass unix:/var/run/php/php8.2-fpm.sock;
        fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
        include fastcgi_params;
    }

    location ~ /\.(?!well-known).* {
        deny all;
    }
}
```

### 6. Настройка CORS для фронтенда

В файле `backend/config/cors.php` убедиться, что разрешены запросы с домена фронтенда:

```php
'allowed_origins' => [
    'https://demo.baibol-opt.kz',
    'http://localhost:5173', // для разработки
],
```

### 7. Развертывание фронтенда

**ВАЖНО**: Для правильной работы фронтенда (как на `localhost:5173`) нужно настроить Nginx так, чтобы статические файлы раздавались напрямую, а не через Laravel.

**См. подробную инструкцию**: `LARAVEL_TOOLKIT_NGINX_CONFIG.md`

#### Краткая инструкция:

1. **Соберите фронтенд локально:**
   ```bash
   npm install
   npm run build
   ```

2. **Скопируйте файлы на сервер:**
   - Через **Laravel Toolkit** → **File Manager**
   - Загрузите все файлы из `dist/` в `public/` на сервере
   - Или используйте скрипт `deploy-frontend.php` (если есть доступ к терминалу)

3. **Настройте Nginx** (см. `LARAVEL_TOOLKIT_NGINX_CONFIG.md`):
   - Статические файлы (JS, CSS) должны раздаваться напрямую
   - API запросы обрабатываются через PHP-FPM
   - SPA роутинг работает через Laravel fallback

#### Вариант A: Сборка на продакшене (если есть доступ к Node.js)

Через Laravel Toolkit Terminal:

1. Убедитесь, что Node.js установлен на сервере
2. Перейдите в корень проекта
3. Выполните:
   ```bash
   npm install
   npm run build
   php deploy-frontend.php
   ```

#### Вариант B: Сборка локально и загрузка на сервер

1. На локальной машине выполните:
   ```bash
   npm install
   npm run build
   ```
2. Скопируйте содержимое папки `dist/` в `public/` на сервере через File Manager или FTP
3. **Обязательно** настройте Nginx согласно `LARAVEL_TOOLKIT_NGINX_CONFIG.md`

#### Вариант C: Автоматизация через скрипт

Используйте скрипт `deploy-frontend.php` для автоматического копирования:

```bash
php deploy-frontend.php
```

**Важно**: 
- После сборки фронтенда **обязательно** настройте Nginx для прямой раздачи статики
- Laravel будет отдавать `public/index.html` только для SPA роутинга (настроено в `routes/web.php`)
- Статические файлы (JS, CSS) должны раздаваться напрямую через Nginx, а не через PHP

### 8. Проверка работоспособности

После развертывания проверить:

1. **API доступен**: `https://demo.baibol-opt.kz/api/auth/login`
2. **Миграции выполнены**: проверить таблицы в БД
3. **Storage доступен**: проверить загрузку файлов
4. **Логи**: проверить `storage/logs/laravel.log` на ошибки

## Troubleshooting

### Проблема: Laravel не найден после установки

**Решение**: Проверить структуру папок. Если Laravel в `backend/`, либо переместить файлы, либо настроить Document Root.

### Проблема: Ошибки прав доступа

**Решение**: 
```bash
chmod -R 775 storage bootstrap/cache
chown -R www-data:www-data storage bootstrap/cache
```

### Проблема: Ошибка "No application encryption key"

**Решение**: 
```bash
php artisan key:generate
```

### Проблема: Ошибки подключения к БД

**Решение**: Проверить настройки в `.env` файле, убедиться что БД создана и пользователь имеет права.

### Проблема: proc_open is disabled

**Симптомы**: 
- Предупреждение "proc_open is disabled so 'unzip' and '7z' commands cannot be used"
- Ошибка "The Process class relies on proc_open, which is not available on your PHP installation"
- Команды `php artisan` не работают

**Решение**: 
- Это ограничение безопасности на некоторых хостингах
- Composer установит пакеты через PHP zip extension (работает нормально)
- Предупреждение не критично - все пакеты установятся успешно
- Для выполнения artisan команд используйте веб-интерфейс Laravel Toolkit
- Или обратитесь к хостинг-провайдеру для включения proc_open (если возможно)
- Альтернатива: используйте веб-интерфейс для настройки приложения

## Дополнительные настройки

### Настройка cron для Laravel

Добавить в crontab:
```bash
* * * * * cd /path/to/demo.baibol-opt.kz/backend && php artisan schedule:run >> /dev/null 2>&1
```

### Настройка очередей (если используются)

```bash
php artisan queue:work --daemon
```

Или через supervisor/systemd для автоматического перезапуска.

