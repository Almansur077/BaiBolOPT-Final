<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Добавляет extra_expenses_name и extra_expenses_description в stores для настройки доп. расходов при грузоперевозке.
     */
    public function up(): void
    {
        Schema::table('stores', function (Blueprint $table) {
            if (!Schema::hasColumn('stores', 'extra_expenses_name')) {
                $table->string('extra_expenses_name')->nullable()->after('default_extra_expenses');
            }
            if (!Schema::hasColumn('stores', 'extra_expenses_description')) {
                $table->text('extra_expenses_description')->nullable()->after('extra_expenses_name');
            }
        });
    }

    public function down(): void
    {
        Schema::table('stores', function (Blueprint $table) {
            if (Schema::hasColumn('stores', 'extra_expenses_description')) {
                $table->dropColumn('extra_expenses_description');
            }
            if (Schema::hasColumn('stores', 'extra_expenses_name')) {
                $table->dropColumn('extra_expenses_name');
            }
        });
    }
};
