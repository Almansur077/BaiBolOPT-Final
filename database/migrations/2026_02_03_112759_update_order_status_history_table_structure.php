<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('order_status_history', function (Blueprint $table) {
            // Добавляем колонку comment
            $table->text('comment')->nullable()->after('changed_by');
        });
        
        // Переименовываем new_status в status используя прямой SQL
        DB::statement('ALTER TABLE order_status_history CHANGE new_status status VARCHAR(255) NOT NULL');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('order_status_history', function (Blueprint $table) {
            // Удаляем колонку comment
            $table->dropColumn('comment');
        });
        
        // Возвращаем обратно status в new_status
        DB::statement('ALTER TABLE order_status_history CHANGE status new_status VARCHAR(255) NOT NULL');
    }
};
