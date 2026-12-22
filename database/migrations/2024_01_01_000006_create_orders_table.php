<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->constrained('stores')->onDelete('cascade');
            $table->foreignId('customer_id')->nullable()->constrained('profiles')->onDelete('set null');
            $table->string('order_number');
            $table->enum('status', ['new', 'awaiting_payment', 'in_progress', 'picking', 'delivered', 'completed', 'cancelled'])->default('new');
            $table->string('customer_name');
            $table->string('customer_phone');
            $table->string('customer_city')->nullable();
            $table->enum('delivery_method', ['pickup', 'delivery', 'cargo'])->nullable();
            $table->text('delivery_address')->nullable();
            $table->string('delivery_city')->nullable();
            $table->text('delivery_info')->nullable();
            $table->decimal('delivery_cost', 12, 2)->default(0);
            $table->enum('payment_method', ['cash', 'card', 'kaspi', 'bank_transfer', 'transfer', 'credit', 'custom'])->nullable();
            $table->unsignedBigInteger('custom_payment_method_id')->nullable();
            $table->boolean('is_debt')->default(false);
            $table->decimal('total_amount', 12, 2)->default(0);
            $table->decimal('paid_amount', 12, 2)->default(0);
            $table->decimal('debt_amount', 12, 2)->default(0);
            $table->decimal('loyalty_discount', 12, 2)->default(0);
            $table->decimal('wholesale_discount', 12, 2)->default(0);
            $table->decimal('extra_expenses', 12, 2)->default(0);
            $table->text('extra_expenses_description')->nullable();
            $table->text('extra_expenses_note')->nullable();
            $table->text('notes')->nullable();
            $table->decimal('return_amount', 12, 2)->default(0);
            $table->text('return_reason')->nullable();
            $table->timestamp('returned_at')->nullable();
            $table->timestamps();
            
            $table->unique(['store_id', 'order_number']);
            $table->index('store_id');
            $table->index('customer_id');
            $table->index('customer_phone');
            $table->index('status');
            $table->index('created_at');
            $table->index('order_number');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('orders');
    }
};

