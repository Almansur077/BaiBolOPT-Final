# Настройка Nginx для Laravel Toolkit (без SSH)

## Проблема

На веб-хостинге фронтенд раздается через Laravel (как `localhost:8000`), а нужно чтобы раздавался напрямую через Nginx (как `localhost:5173`).

## Решение

Настроить Nginx так, чтобы:
1. **Статические файлы** (JS, CSS, изображения) раздавались **напрямую** через Nginx
2. **API запросы** обрабатывались через **PHP-FPM** (Laravel)
3. **SPA роутинг** работал через Laravel (fallback на `index.html`)

## Шаг 1: Сборка фронтенда

### Локально:

```bash
npm install
npm run build
```

Это создаст файлы в папке `dist/`.

### Копирование на сервер:

1. Откройте **Laravel Toolkit** → **File Manager**
2. Перейдите в директорию `public/` вашего Laravel проекта
3. Загрузите все файлы из локальной папки `dist/`:
   - `index.html`
   - Все файлы из папки `assets/`
   - Все остальные файлы (если есть)

**Важно**: Структура должна быть:
```
public/
  ├── index.html
  ├── assets/
  │   ├── index-*.js
  │   ├── index-*.css
  │   └── ...
  ├── index.php (Laravel)
  └── ...
```

## Шаг 2: Настройка Nginx через Laravel Toolkit

### Вариант A: Через веб-интерфейс Laravel Toolkit

1. Откройте **Laravel Toolkit** для вашего домена
2. Найдите раздел **"Nginx Configuration"** или **"Web Server Settings"**
3. Найдите настройку **"Custom Nginx Configuration"** или **"Additional Nginx Directives"**
4. Добавьте следующую конфигурацию:

```nginx
# Не кэшируем index.html (чтобы обновления применялись сразу)
location = /index.html {
    add_header Cache-Control "no-cache, no-store, must-revalidate";
    add_header Pragma "no-cache";
    add_header Expires "0";
    try_files $uri =404;
}

# Статические файлы (JS, CSS) раздаем напрямую с умеренным кэшированием
location ~* \.(js|css)$ {
    expires 7d;
    add_header Cache-Control "public, must-revalidate";
    try_files $uri =404;
}

# Изображения и шрифты кэшируем долго
location ~* \.(png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
    expires 30d;
    add_header Cache-Control "public, immutable";
    try_files $uri =404;
}

# Статические файлы из папки assets раздаем напрямую
location /assets/ {
    expires 7d;
    add_header Cache-Control "public, must-revalidate";
    try_files $uri =404;
}

# API запросы обрабатываем через PHP-FPM (Laravel)
location /api/ {
    try_files $uri $uri/ /index.php?$query_string;
}

location /auth/ {
    try_files $uri $uri/ /index.php?$query_string;
}

location /rpc/ {
    try_files $uri $uri/ /index.php?$query_string;
}

location /upload {
    try_files $uri $uri/ /index.php?$query_string;
    client_max_body_size 10M;
}

# Storage и uploads
location /storage/ {
    try_files $uri $uri/ /index.php?$query_string;
}

location /uploads/ {
    try_files $uri $uri/ /index.php?$query_string;
}

# Health check
location /health {
    try_files $uri $uri/ /index.php?$query_string;
}

# Для всех остальных запросов - SPA роутинг через Laravel
# Laravel отдаст index.html для несуществующих файлов
location / {
    try_files $uri $uri/ /index.php?$query_string;
}
```

### Вариант B: Если есть доступ к редактированию основного конфига

Если в Laravel Toolkit есть возможность редактировать основной Nginx конфиг, используйте конфигурацию из файла `nginx-config-example.conf`, но адаптированную для PHP-FPM:

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name your-domain.com www.your-domain.com;
    
    # Редирект на HTTPS (если используется SSL)
    # return 301 https://$server_name$request_uri;

    root /path/to/your/project/public;
    index index.html index.php;

    # Не кэшируем index.html
    location = /index.html {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        add_header Pragma "no-cache";
        add_header Expires "0";
        try_files $uri =404;
    }

    # Статические файлы раздаем напрямую
    location ~* \.(js|css)$ {
        expires 7d;
        add_header Cache-Control "public, must-revalidate";
        try_files $uri =404;
    }

    location ~* \.(png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 30d;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
    }

    location /assets/ {
        expires 7d;
        add_header Cache-Control "public, must-revalidate";
        try_files $uri =404;
    }

    # API и другие Laravel маршруты через PHP-FPM
    location /api/ {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location /auth/ {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location /rpc/ {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location /upload {
        try_files $uri $uri/ /index.php?$query_string;
        client_max_body_size 10M;
    }

    location /storage/ {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location /uploads/ {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location /health {
        try_files $uri $uri/ /index.php?$query_string;
    }

    # PHP файлы обрабатываем через PHP-FPM
    location ~ \.php$ {
        fastcgi_pass unix:/var/run/php/php8.2-fpm.sock; # или php8.1-fpm.sock
        fastcgi_index index.php;
        fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
        include fastcgi_params;
    }

    # SPA роутинг - для всех остальных запросов
    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location ~ /\.(?!well-known).* {
        deny all;
    }
}
```

## Шаг 3: Проверка Document Root

Убедитесь, что **Document Root** в Laravel Toolkit указывает на директорию `public/`:

1. Откройте **Laravel Toolkit** → **Domain Settings**
2. Проверьте **Document Root** - должно быть: `/path/to/project/public`
3. Если указан корень проекта, измените на `public/`

## Шаг 4: Перезагрузка Nginx

После изменения конфигурации:

1. В Laravel Toolkit найдите кнопку **"Reload Nginx"** или **"Restart Web Server"**
2. Или подождите автоматической перезагрузки (обычно происходит автоматически)

## Шаг 5: Проверка

1. Откройте сайт в браузере
2. Откройте **Developer Tools** (F12) → **Network**
3. Проверьте запросы:
   - **JS/CSS файлы** должны возвращать статус **200** и раздаваться напрямую (не через PHP)
   - **API запросы** (`/api/*`) должны обрабатываться через Laravel
   - **index.html** не должен кэшироваться

## Troubleshooting

### Проблема: Статические файлы не загружаются (404)

**Решение:**
- Проверьте, что файлы из `dist/` скопированы в `public/`
- Проверьте права доступа к файлам (должны быть 644)
- Проверьте, что в Nginx конфиге есть `try_files $uri =404;` для статики

### Проблема: API запросы не работают

**Решение:**
- Проверьте, что PHP-FPM запущен
- Проверьте путь к PHP-FPM сокету в конфиге
- Проверьте, что Laravel правильно обрабатывает `/api/*` маршруты

### Проблема: SPA роутинг не работает (404 на прямых ссылках)

**Решение:**
- Убедитесь, что `routes/web.php` содержит fallback на `index.html`
- Проверьте, что `location /` в Nginx использует `try_files $uri $uri/ /index.php?$query_string;`

### Проблема: Изменения не применяются

**Решение:**
- Очистите кэш браузера (Ctrl+Shift+R)
- Проверьте, что Nginx перезагружен
- Проверьте, что `index.html` не кэшируется (должен быть заголовок `Cache-Control: no-cache`)

## Альтернативный вариант: Автоматизация через скрипт

Если у вас есть возможность выполнять команды через Laravel Toolkit Terminal или Artisan Commands, используйте скрипт `deploy-frontend.php` (см. файл в корне проекта).

