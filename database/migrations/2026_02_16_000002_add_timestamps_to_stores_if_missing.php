<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Добавляет created_at и updated_at в stores, если их нет (например, на проде таблица создана без timestamps).
     */
    public function up(): void
    {
        if (!Schema::hasColumn('stores', 'created_at')) {
            Schema::table('stores', function (Blueprint $table) {
                $table->timestamp('created_at')->nullable();
            });
        }
        if (!Schema::hasColumn('stores', 'updated_at')) {
            Schema::table('stores', function (Blueprint $table) {
                $table->timestamp('updated_at')->nullable();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('stores', 'updated_at')) {
            Schema::table('stores', function (Blueprint $table) {
                $table->dropColumn('updated_at');
            });
        }
        if (Schema::hasColumn('stores', 'created_at')) {
            Schema::table('stores', function (Blueprint $table) {
                $table->dropColumn('created_at');
            });
        }
    }
};
