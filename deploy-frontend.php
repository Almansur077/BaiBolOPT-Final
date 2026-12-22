<?php

/**
 * Скрипт для автоматизации развертывания фронтенда
 * Использование: php deploy-frontend.php
 * 
 * Этот скрипт:
 * 1. Проверяет наличие собранного фронтенда в dist/
 * 2. Копирует файлы из dist/ в public/
 * 3. Сохраняет важные файлы Laravel (index.php, .htaccess и т.д.)
 * 
 * ВАЖНО: После копирования настройте Nginx в Plesk согласно PLESK_SIMPLE_GUIDE.md
 */

$distDir = __DIR__ . '/dist';
$publicDir = __DIR__ . '/public';

echo "🚀 Начало развертывания фронтенда...\n\n";

// Проверка наличия dist/
if (!is_dir($distDir)) {
    echo "❌ Ошибка: Папка dist/ не найдена!\n";
    echo "   Выполните: npm run build\n";
    exit(1);
}

// Проверка наличия index.html в dist/
if (!file_exists($distDir . '/index.html')) {
    echo "❌ Ошибка: index.html не найден в dist/!\n";
    echo "   Выполните: npm run build\n";
    exit(1);
}

echo "✅ Найден собранный фронтенд в dist/\n";

// Проверка наличия public/
if (!is_dir($publicDir)) {
    echo "❌ Ошибка: Папка public/ не найдена!\n";
    echo "   Убедитесь, что вы находитесь в корне Laravel проекта.\n";
    exit(1);
}

echo "✅ Найдена папка public/\n\n";

// Список файлов Laravel, которые нужно сохранить
$laravelFiles = [
    'index.php',
    '.htaccess',
    'storage',
    'uploads',
];

// Список файлов/папок, которые нужно удалить из public/ перед копированием
$filesToRemove = [
    'index.html', // старый index.html
    'assets',     // старая папка assets
];

echo "📦 Копирование файлов...\n";

// Удаление старых файлов фронтенда
foreach ($filesToRemove as $item) {
    $path = $publicDir . '/' . $item;
    if (file_exists($path)) {
        if (is_dir($path)) {
            removeDirectory($path);
            echo "   Удалена папка: $item\n";
        } else {
            unlink($path);
            echo "   Удален файл: $item\n";
        }
    }
}

// Копирование файлов из dist/ в public/
$iterator = new RecursiveIteratorIterator(
    new RecursiveDirectoryIterator($distDir, RecursiveDirectoryIterator::SKIP_DOTS),
    RecursiveIteratorIterator::SELF_FIRST
);

$copiedFiles = 0;
$copiedDirs = 0;

foreach ($iterator as $item) {
    $targetPath = $publicDir . '/' . $iterator->getSubPathName();
    
    if ($item->isDir()) {
        if (!is_dir($targetPath)) {
            mkdir($targetPath, 0755, true);
            $copiedDirs++;
        }
    } else {
        $targetDir = dirname($targetPath);
        if (!is_dir($targetDir)) {
            mkdir($targetDir, 0755, true);
        }
        copy($item->getPathname(), $targetPath);
        $copiedFiles++;
    }
}

echo "   Скопировано файлов: $copiedFiles\n";
echo "   Создано папок: $copiedDirs\n\n";

// Проверка, что index.html скопирован
if (!file_exists($publicDir . '/index.html')) {
    echo "❌ Ошибка: index.html не был скопирован!\n";
    exit(1);
}

echo "✅ Фронтенд успешно развернут!\n\n";

// Проверка структуры
echo "📁 Структура public/:\n";
$publicItems = scandir($publicDir);
foreach ($publicItems as $item) {
    if ($item === '.' || $item === '..') {
        continue;
    }
    $path = $publicDir . '/' . $item;
    $type = is_dir($path) ? '📁' : '📄';
    $size = is_file($path) ? ' (' . formatBytes(filesize($path)) . ')' : '';
    echo "   $type $item$size\n";
}

echo "\n✨ Готово! Теперь настройте Nginx согласно инструкции в LARAVEL_TOOLKIT_NGINX_CONFIG.md\n";

/**
 * Рекурсивное удаление директории
 */
function removeDirectory($dir) {
    if (!is_dir($dir)) {
        return;
    }
    
    $files = array_diff(scandir($dir), ['.', '..']);
    foreach ($files as $file) {
        $path = $dir . '/' . $file;
        if (is_dir($path)) {
            removeDirectory($path);
        } else {
            unlink($path);
        }
    }
    rmdir($dir);
}

/**
 * Форматирование размера файла
 */
function formatBytes($size, $precision = 2) {
    $units = ['B', 'KB', 'MB', 'GB', 'TB'];
    
    for ($i = 0; $size > 1024 && $i < count($units) - 1; $i++) {
        $size /= 1024;
    }
    
    return round($size, $precision) . ' ' . $units[$i];
}

