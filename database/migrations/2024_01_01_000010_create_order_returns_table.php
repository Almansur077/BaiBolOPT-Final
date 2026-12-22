<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('order_returns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained('orders')->onDelete('cascade');
            $table->foreignId('store_id')->constrained('stores')->onDelete('cascade');
            $table->enum('return_type', ['full', 'partial']);
            $table->decimal('return_amount', 12, 2)->default(0);
            $table->text('return_reason')->nullable();
            $table->timestamp('returned_at')->nullable();
            $table->timestamps();
            
            $table->index('order_id');
            $table->index('store_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_returns');
    }
};

