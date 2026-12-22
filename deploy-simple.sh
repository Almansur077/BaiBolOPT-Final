#!/bin/bash

# Простой скрипт для автоматического развертывания фронтенда
# Использование: ./deploy-simple.sh

set -e

echo "🚀 Начало автоматического развертывания фронтенда..."
echo ""

# Цвета для вывода
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Шаг 1: Сборка фронтенда
echo -e "${YELLOW}📦 Шаг 1: Сборка фронтенда...${NC}"
echo "   Используется VITE_API_URL='' (относительные пути для продакшена)"
# Используем пустую строку для VITE_API_URL - это означает относительные пути
# Фронтенд будет работать на любом домене автоматически
if ! VITE_API_URL='' npm run build; then
    echo -e "${RED}❌ Ошибка при сборке фронтенда!${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Фронтенд собран успешно!${NC}"
echo ""

# Шаг 2: Копирование в public/
echo -e "${YELLOW}📋 Шаг 2: Копирование файлов в public/...${NC}"

# Проверка наличия dist/
if [ ! -d "dist" ]; then
    echo -e "${RED}❌ Папка dist/ не найдена!${NC}"
    exit 1
fi

# Проверка наличия public/
if [ ! -d "public" ]; then
    echo -e "${RED}❌ Папка public/ не найдена!${NC}"
    exit 1
fi

# Удаление старых файлов фронтенда (но сохраняем Laravel файлы)
echo "   Удаление старых файлов фронтенда..."
rm -f public/index.html
rm -rf public/assets

# Копирование новых файлов
echo "   Копирование новых файлов..."
cp -r dist/* public/

echo -e "${GREEN}✅ Файлы скопированы в public/!${NC}"
echo ""

# Шаг 3: Информация о следующих шагах
echo -e "${GREEN}✨ Развертывание завершено!${NC}"
echo ""
echo "📝 Следующие шаги:"
echo ""
echo "1. ✅ Фронтенд собран с относительными путями (VITE_API_URL='')"
echo "2. ✅ Файлы скопированы в public/"
echo ""
echo "3. Закоммитьте и запушьте изменения в git:"
echo "   git add ."
echo "   git commit -m 'Обновлен фронтенд с правильным API URL'"
echo "   git push"
echo ""
echo "4. На сервере выполните git pull для обновления"
echo ""
echo "5. (Опционально) В Plesk настройте Nginx для кэширования:"
echo "   - Найдите 'Настройки Apache и nginx'"
echo "   - Добавьте директивы nginx из PLESK_SIMPLE_GUIDE.md"
echo ""
echo -e "${GREEN}Готово! Фронтенд будет работать на любом домене автоматически 🎉${NC}"

