<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stores', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('subdomain')->unique()->nullable();
            $table->text('description')->nullable();
            $table->string('logo_url')->nullable();
            $table->string('phone')->nullable();
            $table->string('city')->nullable();
            $table->text('address')->nullable();
            $table->string('email')->nullable();
            $table->string('instagram')->nullable();
            $table->string('facebook_url')->nullable();
            $table->string('tiktok')->nullable();
            $table->string('telegram')->nullable();
            $table->string('whatsapp')->nullable();
            $table->string('primary_color')->default('#3B82F6');
            $table->string('currency', 3)->default('KZT');
            $table->string('country', 2)->default('KZ');
            $table->string('company_legal_name')->nullable();
            $table->string('bin')->nullable();
            $table->boolean('vat_enabled')->default(false);
            $table->decimal('vat_rate', 5, 2)->default(12);
            $table->string('bank_name')->nullable();
            $table->string('bank_account')->nullable();
            $table->string('director_name')->nullable();
            $table->string('accountant_name')->nullable();
            $table->decimal('kaspi_commission', 5, 2)->default(0.95);
            $table->boolean('show_kaspi_payment')->default(true);
            $table->decimal('min_order_amount', 12, 2)->default(0);
            $table->decimal('additional_expenses', 12, 2)->default(0);
            $table->boolean('show_extra_expenses')->default(false);
            $table->decimal('default_extra_expenses', 12, 2)->default(0);
            $table->string('api_token', 36)->unique()->nullable();
            $table->timestamp('api_token_created_at')->nullable();
            $table->text('groq_api_key')->nullable();
            $table->integer('low_stock_threshold')->default(5);
            $table->boolean('auto_deduct_inventory')->default(true);
            $table->boolean('loyalty_program_enabled')->default(true);
            $table->decimal('standard_discount', 5, 2)->default(0);
            $table->decimal('silver_discount', 5, 2)->default(5);
            $table->decimal('gold_discount', 5, 2)->default(10);
            $table->decimal('silver_threshold', 12, 2)->default(100000);
            $table->decimal('gold_threshold', 12, 2)->default(500000);
            $table->integer('wholesale_mid_min_qty')->default(10);
            $table->decimal('wholesale_mid_discount', 5, 2)->default(5);
            $table->integer('wholesale_large_min_qty')->default(50);
            $table->decimal('wholesale_large_discount', 5, 2)->default(10);
            $table->timestamps();
            
            $table->index('subdomain');
            $table->index('api_token');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stores');
    }
};

