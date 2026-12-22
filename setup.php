<?php

/**
 * Скрипт для первоначальной настройки Laravel приложения
 * Используется когда proc_open отключен и команды artisan недоступны
 * 
 * Использование: php setup.php
 */

echo "🚀 Настройка Laravel приложения...\n\n";

// 1. Проверка .env файла
if (!file_exists('.env')) {
    if (file_exists('.env.example')) {
        copy('.env.example', '.env');
        echo "✅ Создан .env файл из .env.example\n";
    } else {
        echo "⚠️  .env.example не найден, создайте .env вручную\n";
        exit(1);
    }
} else {
    echo "✅ .env файл уже существует\n";
}

// 2. Генерация APP_KEY если отсутствует
$envFile = file_get_contents('.env');
$lines = explode("\n", $envFile);
$appKeyFound = false;
$appKeyIndex = -1;

foreach ($lines as $index => $line) {
    if (preg_match('/^APP_KEY=(.*)$/', trim($line), $matches)) {
        $appKeyFound = true;
        $appKeyIndex = $index;
        $keyValue = trim($matches[1] ?? '');
        if (empty($keyValue)) {
            // APP_KEY пустой, нужно сгенерировать
            $key = 'base64:'.base64_encode(random_bytes(32));
            $lines[$index] = "APP_KEY={$key}";
            $envFile = implode("\n", $lines);
            file_put_contents('.env', $envFile);
            echo "✅ Сгенерирован APP_KEY\n";
        } else {
            echo "✅ APP_KEY уже установлен\n";
        }
        break;
    }
}

if (!$appKeyFound) {
    // APP_KEY отсутствует, добавляем
    $key = 'base64:'.base64_encode(random_bytes(32));
    $envFile .= "\nAPP_KEY={$key}\n";
    file_put_contents('.env', $envFile);
    echo "✅ Сгенерирован APP_KEY\n";
}

// 3. Создание необходимых директорий
$dirs = [
    'storage/app/public',
    'storage/framework/cache',
    'storage/framework/sessions',
    'storage/framework/views',
    'storage/logs',
    'bootstrap/cache'
];

foreach ($dirs as $dir) {
    if (!is_dir($dir)) {
        if (mkdir($dir, 0775, true)) {
            echo "✅ Создана директория: {$dir}\n";
        } else {
            echo "❌ ОШИБКА: Не удалось создать директорию: {$dir}\n";
            echo "   Выполните вручную: mkdir -p {$dir} && chmod 775 {$dir}\n";
        }
    }
    // Убеждаемся, что директория имеет правильные права (775 для записи веб-сервером)
    if (is_dir($dir)) {
        if (@chmod($dir, 0775)) {
            echo "✅ Установлены права 775 для: {$dir}\n";
        } else {
            echo "⚠️  Не удалось установить права для: {$dir}\n";
            echo "   Выполните вручную: chmod 775 {$dir}\n";
        }
    }
}

// 4. Создание .gitkeep файлов
$gitkeepDirs = [
    'storage/app/public',
    'storage/framework/cache',
    'storage/framework/sessions',
    'storage/framework/views',
    'storage/logs',
    'bootstrap/cache'
];

foreach ($gitkeepDirs as $dir) {
    $gitkeepFile = $dir . '/.gitkeep';
    if (!file_exists($gitkeepFile)) {
        file_put_contents($gitkeepFile, '');
    }
}

// 5. Создание символической ссылки для storage (если возможно)
if (!file_exists('public/storage') && function_exists('symlink')) {
    $target = realpath('storage/app/public');
    if ($target && is_dir($target)) {
        if (@symlink($target, 'public/storage')) {
            echo "✅ Создана символическая ссылка public/storage\n";
        } else {
            echo "⚠️  Не удалось создать символическую ссылку public/storage (создайте вручную: ln -s ../storage/app/public public/storage)\n";
        }
    }
}

// 6. Создание файлов package manifest (если нужно)
$packageManifest = 'bootstrap/cache/packages.php';
if (!file_exists($packageManifest)) {
    if (file_put_contents($packageManifest, "<?php\n\nreturn [];\n") !== false) {
        @chmod($packageManifest, 0644);
        echo "✅ Создан файл packages.php\n";
    } else {
        echo "❌ ОШИБКА: Не удалось создать файл packages.php\n";
    }
}

$servicesManifest = 'bootstrap/cache/services.php';
if (!file_exists($servicesManifest)) {
    if (file_put_contents($servicesManifest, "<?php\n\nreturn [];\n") !== false) {
        @chmod($servicesManifest, 0644);
        echo "✅ Создан файл services.php\n";
    } else {
        echo "❌ ОШИБКА: Не удалось создать файл services.php\n";
    }
}

// 7. Проверка прав доступа к критическим директориям
echo "\n🔍 Проверка прав доступа...\n";
$criticalDirs = ['storage', 'bootstrap/cache', 'storage/framework/views'];
foreach ($criticalDirs as $dir) {
    if (is_dir($dir)) {
        $perms = substr(sprintf('%o', fileperms($dir)), -4);
        if (is_writable($dir)) {
            echo "✅ {$dir} - права: {$perms}, доступна для записи\n";
        } else {
            echo "❌ {$dir} - права: {$perms}, НЕ доступна для записи!\n";
            echo "   Выполните: chmod -R 775 {$dir}\n";
        }
    } else {
        echo "❌ {$dir} - директория не существует!\n";
    }
}

echo "\n✅ Настройка завершена!\n\n";
echo "📝 ВАЖНО: Следующие шаги ОБЯЗАТЕЛЬНЫ:\n\n";
echo "1. ⚠️  Настройте .env файл (КРИТИЧНО для работы приложения):\n";
echo "   Откройте .env и укажите:\n";
echo "   - DB_CONNECTION=mariadb\n";
echo "   - DB_HOST=127.0.0.1 (или ваш хост)\n";
echo "   - DB_DATABASE=название_вашей_бд\n";
echo "   - DB_USERNAME=ваш_пользователь_бд\n";
echo "   - DB_PASSWORD=ваш_пароль_бд  ⚠️  ОБЯЗАТЕЛЬНО укажите пароль!\n";
echo "   - JWT_SECRET=сгенерируйте: openssl rand -base64 32\n";
echo "   - FRONTEND_URL=https://demo.baibol-opt.kz\n";
echo "\n";
echo "2. Настройте права доступа (если еще не сделано):\n";
echo "   chmod -R 775 storage bootstrap/cache\n";
echo "   chown -R www-data:www-data storage bootstrap/cache\n";
echo "   (или chown -R \$(whoami):www-data storage bootstrap/cache)\n";
echo "\n";
echo "3. Выполните миграции через веб-интерфейс Laravel Toolkit:\n";
echo "   - Откройте Laravel Toolkit\n";
echo "   - Перейдите в раздел 'Artisan Commands'\n";
echo "   - Выполните: php artisan migrate --force\n";
echo "\n";
echo "4. Если нужно, выполните: php artisan jwt:secret (если команда доступна)\n";
echo "\n";
echo "⚠️  Если ошибки продолжаются, проверьте:\n";
echo "   - Существует ли директория bootstrap/cache\n";
echo "   - Правильно ли настроена база данных в .env\n";
echo "   - Есть ли права на запись в storage и bootstrap/cache\n";
