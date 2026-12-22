<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customer_chat_ids', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->constrained('stores')->onDelete('cascade');
            $table->foreignId('user_id')->constrained('profiles')->onDelete('cascade');
            $table->string('chat_id');
            $table->boolean('is_active')->default(true);
            $table->json('notification_settings')->default('{"order_status":true,"promotions":true}');
            $table->timestamps();
            
            $table->unique(['store_id', 'user_id']);
            $table->index('store_id');
            $table->index('user_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('customer_chat_ids');
    }
};

