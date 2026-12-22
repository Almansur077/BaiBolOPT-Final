<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('store_id')->constrained('stores')->onDelete('cascade');
            $table->foreignId('category_id')->nullable()->constrained('categories')->onDelete('set null');
            $table->string('sku');
            $table->string('barcode')->nullable();
            $table->string('name');
            $table->text('description')->nullable();
            $table->decimal('price', 12, 2)->default(0);
            $table->string('image_url')->nullable();
            $table->string('instagram_url')->nullable();
            $table->integer('stock_quantity')->default(0);
            $table->integer('reserved_quantity')->default(0);
            $table->integer('low_stock_threshold')->default(10);
            $table->integer('min_quantity')->default(1);
            $table->decimal('discount_percent', 5, 2)->default(0);
            $table->enum('badge', ['hit', 'new', 'sale'])->nullable();
            $table->boolean('is_active')->default(true);
            $table->enum('package_type', ['unit', 'box', 'line', 'package'])->nullable();
            $table->integer('package_quantity')->default(1);
            $table->integer('box_quantity')->default(1);
            $table->integer('line_quantity')->default(1);
            $table->boolean('is_sold_in_packages')->default(false);
            $table->boolean('has_variants')->default(false);
            $table->boolean('track_inventory_by_variant')->default(false);
            $table->timestamps();
            
            $table->unique(['store_id', 'sku']);
            $table->index('store_id');
            $table->index('category_id');
            $table->index('sku');
            $table->index('barcode');
            $table->index('name');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('products');
    }
};

