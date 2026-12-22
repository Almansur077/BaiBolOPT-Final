<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('telegram_channel_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->constrained('stores')->onDelete('cascade');
            $table->text('bot_token');
            $table->string('channel_id');
            $table->string('channel_username')->nullable();
            $table->boolean('is_active')->default(true);
            $table->json('template_settings')->default('{"show_packaging":true,"show_variants":true,"show_min_quantity":true,"show_stock":true,"include_product_link":true}');
            $table->timestamps();
            
            $table->unique('store_id');
            $table->index('store_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('telegram_channel_settings');
    }
};

