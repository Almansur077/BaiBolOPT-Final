# Простая инструкция для развертывания на Plesk

## Автоматическое развертывание (рекомендуется)

### Шаг 1: Соберите и скопируйте фронтенд

**Локально выполните:**
```bash
chmod +x deploy-simple.sh
./deploy-simple.sh
```

Или вручную:
```bash
npm run build
# Скопируйте все файлы из dist/ в public/ на сервере через Plesk File Manager
```

### Шаг 2: Загрузите файлы на сервер

1. Откройте **Plesk** → **Файлы** (File Manager)
2. Перейдите в папку `public/` вашего Laravel проекта
3. Загрузите все файлы из локальной папки `dist/`:
   - `index.html`
   - Всю папку `assets/`

### Шаг 3: Настройте Nginx (если есть доступ)

**ВАЖНО**: Это нужно только если в Plesk есть раздел "Дополнительные директивы nginx".

1. Откройте **Plesk** → **Сайты и домены** → ваш домен
2. Найдите **"Настройки Apache и nginx"** или **"Web Server Settings"**
3. Найдите раздел **"Дополнительные директивы nginx"** или **"Additional nginx directives"**
   - Может быть внизу страницы
   - Или в отдельной вкладке "nginx"
4. Добавьте эту конфигурацию:

```nginx
location = /index.html {
    add_header Cache-Control "no-cache, no-store, must-revalidate";
    add_header Pragma "no-cache";
    add_header Expires "0";
}

location ~* \.(js|css)$ {
    expires 7d;
    add_header Cache-Control "public, must-revalidate";
}

location ~* \.(png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
    expires 30d;
    add_header Cache-Control "public, immutable";
}

location /assets/ {
    expires 7d;
    add_header Cache-Control "public, must-revalidate";
}
```

5. Сохраните и перезагрузите веб-сервер

### Если нет доступа к "Дополнительные директивы nginx"

**Не проблема!** Фронтенд все равно будет работать, просто:
- Статические файлы могут кэшироваться браузером
- Это не критично для работы приложения

Plesk обычно автоматически правильно раздает статические файлы через Nginx.

## Проверка

1. Откройте сайт в браузере
2. Откройте **Developer Tools** (F12) → **Network**
3. Проверьте, что:
   - JS/CSS файлы загружаются (статус 200)
   - API запросы работают
   - Сайт открывается корректно

## Что изменилось?

✅ Фронтенд теперь раздается **напрямую через Nginx** (как на `localhost:5173`)
❌ Больше **не раздается через Laravel** (как было на `localhost:8000`)

## Автоматизация

Для автоматического развертывания используйте скрипт `deploy-simple.sh`:

```bash
./deploy-simple.sh
```

Скрипт автоматически:
1. Соберет фронтенд (`npm run build`)
2. Скопирует файлы в `public/`
3. Покажет инструкции для Plesk

