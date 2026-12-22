<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Добавляем значение 'returned' в ENUM status таблицы orders для поддержки возвратов.
     * Идемпотентно: если 'returned' уже есть в ENUM, ALTER не выполняется.
     */
    public function up(): void
    {
        $column = DB::selectOne("
            SELECT COLUMN_TYPE
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'orders'
              AND COLUMN_NAME = 'status'
        ");

        if (!$column || !isset($column->COLUMN_TYPE)) {
            return;
        }

        $type = $column->COLUMN_TYPE;
        if (stripos($type, "'returned'") !== false) {
            // Значение 'returned' уже есть в ENUM — ничего не делаем
            return;
        }

        try {
            DB::statement("ALTER TABLE orders MODIFY COLUMN status ENUM(
                'new',
                'awaiting_payment',
                'in_progress',
                'picking',
                'delivered',
                'completed',
                'cancelled',
                'returned'
            ) DEFAULT 'new'");
        } catch (\Throwable $e) {
            // Если значение уже добавлено или колонка уже изменена — игнорируем
            if (strpos($e->getMessage(), 'Duplicate column name') === false && strpos($e->getMessage(), '1265') === false) {
                throw $e;
            }
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Перед откатом нужно обновить заказы со статусом 'returned' на другой статус (например 'completed')
        DB::table('orders')->where('status', 'returned')->update(['status' => 'completed']);

        DB::statement("ALTER TABLE orders MODIFY COLUMN status ENUM(
            'new',
            'awaiting_payment',
            'in_progress',
            'picking',
            'delivered',
            'completed',
            'cancelled'
        ) DEFAULT 'new'");
    }
};
