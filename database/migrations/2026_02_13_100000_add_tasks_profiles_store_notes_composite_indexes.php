<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Составные индексы для ускорения запросов на странице /tasks и в Layout.
     */
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->index(['store_id', 'status', 'created_at'], 'tasks_store_status_created_idx');
        });

        Schema::table('profiles', function (Blueprint $table) {
            $table->index(['store_id', 'role'], 'profiles_store_role_idx');
        });

        Schema::table('store_notes', function (Blueprint $table) {
            $table->index(['store_id', 'created_by', 'updated_at'], 'store_notes_store_created_by_updated_idx');
        });
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropIndex('tasks_store_status_created_idx');
        });

        Schema::table('profiles', function (Blueprint $table) {
            $table->dropIndex('profiles_store_role_idx');
        });

        Schema::table('store_notes', function (Blueprint $table) {
            $table->dropIndex('store_notes_store_created_by_updated_idx');
        });
    }
};
