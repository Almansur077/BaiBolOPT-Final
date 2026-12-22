# Настройка Laravel Backend

## Требования

- PHP 8.2 или выше
- Composer
- MariaDB 10.6 или выше
- Расширения PHP: pdo_mysql, mbstring, openssl, json, tokenizer, xml, ctype, fileinfo

## Установка

1. Перейдите в директорию backend:
```bash
cd backend
```

2. Установите зависимости:
```bash
composer install
```

3. Скопируйте файл .env.example в .env:
```bash
cp .env.example .env
```

4. Сгенерируйте ключ приложения:
```bash
php artisan key:generate
```

5. Сгенерируйте JWT секрет:
```bash
php artisan jwt:secret
```

6. Настройте .env файл:
```env
DB_CONNECTION=mariadb
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=baibol_db
DB_USERNAME=root
DB_PASSWORD=your_password

JWT_SECRET=your_jwt_secret_here
FRONTEND_URL=http://localhost:5173
```

**Примечание:** Проект настроен для работы с MariaDB 10.6.24.

7. Запустите миграции:
```bash
php artisan migrate
```

8. Создайте символическую ссылку для storage:
```bash
php artisan storage:link
```

## Запуск сервера разработки

```bash
php artisan serve
```

Сервер будет доступен по адресу `http://localhost:8000`

## Структура проекта

```
backend/
├── app/
│   ├── Http/
│   │   ├── Controllers/
│   │   │   ├── AuthController.php
│   │   │   ├── DynamicQueryController.php
│   │   │   ├── FunctionsController.php
│   │   │   ├── RpcController.php
│   │   │   └── UploadController.php
│   │   └── Middleware/
│   ├── Models/
│   └── Services/
│       └── QueryBuilderService.php
├── config/
├── database/
│   ├── migrations/
│   └── seeders/
└── routes/
    └── api.php
```

## API Endpoints

Все API endpoints доступны по префиксу `/api`:

- `POST /api/auth/signup` - Регистрация
- `POST /api/auth/login` - Вход
- `GET /api/auth/user` - Текущий пользователь (требует JWT)
- `POST /api/auth/logout` - Выход (требует JWT)
- `GET /api/{table}` - Получить записи
- `POST /api/{table}` - Создать запись
- `PATCH /api/{table}/{id}` - Обновить запись
- `DELETE /api/{table}/{id}` - Удалить запись

## JWT Аутентификация

Используйте заголовок `Authorization: Bearer {token}` для защищенных endpoints.

