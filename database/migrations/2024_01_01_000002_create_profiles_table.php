<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->nullable()->constrained('stores')->onDelete('cascade');
            $table->string('email')->unique()->nullable();
            $table->string('password');
            $table->string('full_name');
            $table->string('phone')->nullable();
            $table->string('city')->nullable();
            $table->enum('role', ['seller', 'manager', 'picker', 'customer', 'owner'])->default('customer');
            $table->boolean('is_blocked')->default(false);
            $table->enum('customer_status', ['STANDARD', 'SILVER', 'GOLD'])->default('STANDARD');
            $table->decimal('total_purchases', 12, 2)->default(0);
            $table->decimal('bonus_points', 12, 2)->default(0);
            $table->string('telegram_chat_id')->nullable();
            $table->string('telegram_username')->nullable();
            $table->text('telegram_bot_token')->nullable();
            $table->boolean('telegram_notifications_enabled')->default(false);
            $table->boolean('notify_new_order')->default(true);
            $table->boolean('notify_order_status_change')->default(true);
            $table->boolean('notify_payment_received')->default(true);
            $table->boolean('notify_low_stock')->default(true);
            $table->timestamps();
            
            $table->index('store_id');
            $table->index('phone');
            $table->index('email');
            $table->index('role');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('profiles');
    }
};

