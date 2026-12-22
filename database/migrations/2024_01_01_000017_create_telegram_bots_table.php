<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('telegram_bots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->constrained('stores')->onDelete('cascade');
            $table->foreignId('user_id')->nullable()->constrained('profiles')->onDelete('cascade');
            $table->text('bot_token');
            $table->string('chat_id');
            $table->string('bot_username')->nullable();
            $table->boolean('is_active')->default(true);
            $table->boolean('is_store_bot')->default(false);
            $table->json('notification_settings')->default('{"new_order":true,"order_status":true,"payment":true,"low_stock":true}');
            $table->timestamps();
            
            $table->index('store_id');
            $table->index('user_id');
            $table->index('is_store_bot');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('telegram_bots');
    }
};

