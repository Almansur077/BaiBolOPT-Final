# Установка пакетов Laravel

После установки Composer зависимостей (`composer install`), выполните следующие команды для настройки пакетов:

## 1. JWT Auth

```bash
php artisan vendor:publish --provider="Tymon\JWTAuth\Providers\LaravelServiceProvider"
php artisan jwt:secret
```

Это создаст конфигурационный файл `config/jwt.php` и сгенерирует JWT секрет в `.env` файле.

## 2. Intervention Image (если используется)

```bash
php artisan vendor:publish --provider="Intervention\Image\Laravel\ServiceProvider"
```

## 3. Storage Link

Создайте символическую ссылку для доступа к загруженным файлам:

```bash
php artisan storage:link
```

Это создаст ссылку из `public/storage` в `storage/app/public`.

## Проверка установки

После установки всех пакетов проверьте:

1. `.env` файл содержит `JWT_SECRET`
2. Конфигурационные файлы созданы в `config/`
3. Символическая ссылка создана: `public/storage -> storage/app/public`

