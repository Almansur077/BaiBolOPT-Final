<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('product_images', function (Blueprint $table) {
            $table->index(['product_id', 'sort_order']);
        });
        Schema::table('product_variants', function (Blueprint $table) {
            $table->index(['product_id', 'sort_order']);
        });
    }

    public function down(): void
    {
        Schema::table('product_images', function (Blueprint $table) {
            $table->dropIndex(['product_id', 'sort_order']);
        });
        Schema::table('product_variants', function (Blueprint $table) {
            $table->dropIndex(['product_id', 'sort_order']);
        });
    }
};
