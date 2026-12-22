# Реализация себестоимости и отчета по марже

## Выполненные задачи

### ✅ 1. Миграция базы данных
Создана миграция `2026_02_04_095404_add_cost_price_to_products_table.php` для добавления поля `cost_price` в таблицу `products`.

**Запуск миграции:**
```bash
php artisan migrate
```

### ✅ 2. Обновление модели Product
- Добавлено поле `cost_price` в `$fillable`
- Добавлен cast `cost_price => 'decimal:2'` в `$casts`

### ✅ 3. Обновление типов TypeScript
Обновлены типы в `src/lib/database.types.ts`:
- `products.Row` - добавлено `cost_price: number`
- `products.Insert` - добавлено `cost_price?: number`
- `products.Update` - добавлено `cost_price?: number`
- `order_items.Row` - добавлено `cost_price: number`
- `order_items.Insert` - добавлено `cost_price?: number`
- `order_items.Update` - добавлено `cost_price?: number`

### ✅ 4. Обновление формы товара
В `src/components/ProductModal.tsx`:
- Добавлено поле "Себестоимость (₸)" во вкладку "Цены"
- Поле сохраняется при создании/редактировании товара

### ✅ 5. Исправление создания заказов
В `src/components/CreateOrderModal.tsx`:
- Исправлено: теперь используется `cost_price` из продукта вместо `0`

### ✅ 6. Отчет по марже
В `src/pages/ReportsPage.tsx` добавлена новая вкладка "Маржа" с:
- Фильтрами по датам (начало и окончание периода)
- Статистикой:
  - Общая маржа
  - Общая выручка
  - Средняя маржинальность (%)
- Таблицей с детализацией:
  - Номер заказа
  - Товар и артикул
  - Количество
  - Цена и себестоимость
  - Выручка и себестоимость (итого)
  - Маржа (с цветовой индикацией)
  - Маржинальность (с цветовой индикацией)
  - Дата заказа
- Экспортом в Excel

### ✅ 7. Команда для обновления себестоимости
Создана Artisan команда `products:update-cost-price` для установки себестоимости существующим товарам.

**Использование:**
```bash
# Установить себестоимость как 70% от цены продажи (по умолчанию)
php artisan products:update-cost-price

# Установить себестоимость как 60% от цены продажи
php artisan products:update-cost-price --percent=60

# Обновить все товары, даже если себестоимость уже указана
php artisan products:update-cost-price --force
```

## Формулы расчета маржи

- **Маржа на единицу**: `margin_per_unit = price - cost_price`
- **Маржа на позицию**: `margin = (price - cost_price) * quantity`
- **Маржинальность**: `margin_percent = (margin / revenue) * 100`
- **Общая маржа**: сумма всех марж по позициям
- **Средняя маржинальность**: `(общая_маржа / общая_выручка) * 100`

## Особенности

1. **Обратная совместимость**: Для существующих товаров без себестоимости используется `0`
2. **Валидация**: Себестоимость не может быть отрицательной
3. **Отчет**: Показываются только позиции с ненулевой себестоимостью
4. **Цветовая индикация маржинальности**:
   - Зеленый: ≥30%
   - Желтый: 15-30%
   - Красный: <15%

## Следующие шаги

1. **Запустить миграцию** (если еще не запущена):
   ```bash
   php artisan migrate
   ```

2. **Установить себестоимость для существующих товаров** (опционально):
   ```bash
   php artisan products:update-cost-price
   ```

3. **Проверить работу отчета**:
   - Войти в систему
   - Перейти в раздел "Отчеты"
   - Выбрать вкладку "Маржа"
   - Установить период и нажать "Применить"

## Файлы изменений

1. `database/migrations/2026_02_04_095404_add_cost_price_to_products_table.php` (новый)
2. `app/Models/Product.php`
3. `app/Console/Commands/UpdateProductsCostPrice.php` (новый)
4. `src/lib/database.types.ts`
5. `src/components/ProductModal.tsx`
6. `src/components/CreateOrderModal.tsx`
7. `src/pages/ReportsPage.tsx`

