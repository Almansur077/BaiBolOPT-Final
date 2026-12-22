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
        // Сначала добавляем недостающие значения в enum для type
        DB::statement("ALTER TABLE inventory_documents MODIFY COLUMN type ENUM('receipt', 'write_off', 'adjustment', 'inventory') NOT NULL");
        
        // Обновляем enum для status
        DB::statement("ALTER TABLE inventory_documents MODIFY COLUMN status ENUM('draft', 'in_progress', 'completed', 'cancelled') DEFAULT 'draft'");
        
        // Переименовываем type в document_type
        Schema::table('inventory_documents', function (Blueprint $table) {
            $table->renameColumn('type', 'document_type');
        });
        
        // Добавляем недостающие поля
        Schema::table('inventory_documents', function (Blueprint $table) {
            $table->integer('total_items')->nullable()->after('notes');
            $table->timestamp('started_at')->nullable()->after('completed_at');
            $table->timestamp('paused_at')->nullable()->after('started_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('inventory_documents', function (Blueprint $table) {
            // Удаляем добавленные поля
            $table->dropColumn(['total_items', 'started_at', 'paused_at']);
        });
        
        // Переименовываем обратно
        Schema::table('inventory_documents', function (Blueprint $table) {
            $table->renameColumn('document_type', 'type');
        });
        
        // Возвращаем старые enum значения
        DB::statement("ALTER TABLE inventory_documents MODIFY COLUMN status ENUM('draft', 'completed') DEFAULT 'draft'");
        DB::statement("ALTER TABLE inventory_documents MODIFY COLUMN type ENUM('receipt', 'write_off', 'adjustment') NOT NULL");
    }
};
