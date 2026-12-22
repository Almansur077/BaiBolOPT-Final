<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->foreign('custom_payment_method_id')
                  ->references('id')
                  ->on('custom_payment_methods')
                  ->onDelete('set null');
        });
        
        Schema::table('payments', function (Blueprint $table) {
            $table->foreign('custom_payment_method_id')
                  ->references('id')
                  ->on('custom_payment_methods')
                  ->onDelete('set null');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropForeign(['custom_payment_method_id']);
        });
        
        Schema::table('payments', function (Blueprint $table) {
            $table->dropForeign(['custom_payment_method_id']);
        });
    }
};
