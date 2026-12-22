<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('price_access_permissions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->constrained('stores')->onDelete('cascade');
            $table->foreignId('profile_id')->constrained('profiles')->onDelete('cascade');
            $table->timestamps();
            
            $table->unique(['store_id', 'profile_id']);
            $table->index('store_id');
            $table->index('profile_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('price_access_permissions');
    }
};

