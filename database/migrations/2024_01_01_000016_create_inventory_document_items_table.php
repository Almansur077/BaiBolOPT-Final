<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inventory_document_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('document_id')->constrained('inventory_documents')->onDelete('cascade');
            $table->foreignId('product_id')->constrained('products')->onDelete('cascade');
            $table->foreignId('product_variant_id')->nullable()->constrained('product_variants')->onDelete('set null');
            $table->decimal('expected_quantity', 10, 2)->default(0);
            $table->decimal('actual_quantity', 10, 2)->default(0);
            $table->timestamps();
            
            $table->index('document_id');
            $table->index('product_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_document_items');
    }
};

