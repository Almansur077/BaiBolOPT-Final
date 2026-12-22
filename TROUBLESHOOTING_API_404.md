# Решение проблемы 404 для API маршрутов

## Проблема
Запросы к `/api/stores`, `/api/categories` и другим API endpoints возвращают 404.

## Причины
1. **Document Root не указывает на `public/` директорию** (наиболее вероятно)
2. Веб-сервер не настроен для обработки всех запросов через `index.php`
3. Проблема с конфигурацией Laravel Toolkit

## Решение

### Шаг 1: Проверьте Document Root через Laravel Toolkit

1. Откройте панель управления хостингом (Plesk/cPanel)
2. Найдите Laravel Toolkit для домена `demo.baibol-opt.kz`
3. Откройте настройки "Web Server Settings" или "Document Root"
4. **Убедитесь, что Document Root указывает на:**
   ```
   /var/www/vhosts/baibol-opt.kz/demo.baibol-opt.kz/public
   ```
   **НЕ** на:
   ```
   /var/www/vhosts/baibol-opt.kz/demo.baibol-opt.kz
   ```

### Шаг 2: Проверьте работу API

После настройки Document Root проверьте следующие endpoints:

1. **Health endpoint (должен работать):**
   ```
   https://demo.baibol-opt.kz/health
   ```
   Ожидаемый ответ: `{"status":"ok","timestamp":"..."}`

2. **Тестовый API endpoint:**
   ```
   https://demo.baibol-opt.kz/api/test
   ```
   Ожидаемый ответ: `{"message":"API routes are working!","timestamp":"..."}`

3. **API stores endpoint:**
   ```
   https://demo.baibol-opt.kz/api/stores
   ```
   Должен вернуть данные или ошибку аутентификации (не 404)

### Шаг 3: Если Document Root правильный, но проблема сохраняется

#### Вариант A: Через Laravel Toolkit

1. Откройте Laravel Toolkit
2. Найдите раздел "Web Server Configuration" или "Nginx/Apache Settings"
3. Убедитесь, что включена опция "Pass all requests to Laravel" или "Handle all requests through index.php"

#### Вариант B: Проверьте файл `.htaccess` (для Apache)

Убедитесь, что в `public/.htaccess` есть следующие строки:

```apache
<IfModule mod_rewrite.c>
    <IfModule mod_negotiation.c>
        Options -MultiViews -Indexes
    </IfModule>

    RewriteEngine On

    # Handle Authorization Header
    RewriteCond %{HTTP:Authorization} .
    RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]

    # Redirect Trailing Slashes If Not A Folder...
    RewriteCond %{REQUEST_FILENAME} !-d
    RewriteCond %{REQUEST_URI} (.+)/$
    RewriteRule ^ %1 [L,R=301]

    # Send Requests To Front Controller...
    RewriteCond %{REQUEST_FILENAME} !-d
    RewriteCond %{REQUEST_FILENAME} !-f
    RewriteRule ^ index.php [L]
</IfModule>
```

#### Вариант C: Проверьте конфигурацию Nginx (если используется)

Убедитесь, что в конфигурации Nginx есть:

```nginx
location / {
    try_files $uri $uri/ /index.php?$query_string;
}

location ~ \.php$ {
    fastcgi_pass unix:/var/run/php/php8.2-fpm.sock;
    fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
    include fastcgi_params;
}
```

### Шаг 4: Очистите кеш маршрутов (если команды artisan доступны)

Через Laravel Toolkit выполните:

```bash
php artisan route:clear
php artisan config:clear
php artisan cache:clear
```

### Шаг 5: Проверьте логи

Если проблема сохраняется, проверьте логи:

1. **Логи Laravel:**
   - `storage/logs/laravel.log`
   - Ищите ошибки, связанные с маршрутизацией

2. **Логи веб-сервера:**
   - Nginx: `/var/log/nginx/error.log`
   - Apache: `/var/log/apache2/error.log` или через панель управления

## Диагностика

### Тест 1: Проверка Document Root

Откройте в браузере:
```
https://demo.baibol-opt.kz/index.php
```

Если видите Laravel приложение или ошибку Laravel (не 404), значит Document Root правильный.

### Тест 2: Проверка API маршрутов

Откройте в браузере:
```
https://demo.baibol-opt.kz/api/test
```

Если видите JSON ответ `{"message":"API routes are working!",...}`, значит API маршруты работают.

### Тест 3: Проверка health endpoint

Откройте в браузере:
```
https://demo.baibol-opt.kz/health
```

Если видите JSON ответ `{"status":"ok",...}`, значит базовые маршруты работают.

## Если ничего не помогает

1. Убедитесь, что все файлы обновлены (Pull через Laravel Toolkit)
2. Проверьте права доступа к файлам:
   ```bash
   chmod -R 755 public
   chmod -R 775 storage bootstrap/cache
   ```
3. Свяжитесь с поддержкой хостинга и попросите проверить конфигурацию веб-сервера для Laravel приложения

