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
            $table->decimal('subtotal_before_wholesale', 12, 2)->default(0)->after('wholesale_discount');
            $table->decimal('wholesale_discount_amount', 12, 2)->default(0)->after('subtotal_before_wholesale');
            $table->text('wholesale_discount_details')->nullable()->after('wholesale_discount_amount');
            $table->decimal('subtotal_before_discount', 12, 2)->default(0)->after('wholesale_discount_details');
            $table->enum('customer_status', ['STANDARD', 'SILVER', 'GOLD'])->nullable()->after('subtotal_before_discount');
            $table->decimal('loyalty_discount_percent', 5, 2)->default(0)->after('customer_status');
            $table->decimal('loyalty_discount_amount', 12, 2)->default(0)->after('loyalty_discount_percent');
            $table->boolean('customer_chose_extra_expenses')->default(false)->after('extra_expenses_note');
            $table->decimal('kaspi_commission_amount', 12, 2)->default(0)->after('customer_chose_extra_expenses');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn([
                'subtotal_before_wholesale',
                'wholesale_discount_amount',
                'wholesale_discount_details',
                'subtotal_before_discount',
                'customer_status',
                'loyalty_discount_percent',
                'loyalty_discount_amount',
                'customer_chose_extra_expenses',
                'kaspi_commission_amount',
            ]);
        });
    }
};
