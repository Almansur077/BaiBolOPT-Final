<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Store extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'subdomain',
        'description',
        'logo_url',
        'phone',
        'city',
        'address',
        'email',
        'instagram',
        'facebook_url',
        'tiktok',
        'telegram',
        'whatsapp',
        'primary_color',
        'currency',
        'country',
        'company_legal_name',
        'bin',
        'vat_enabled',
        'vat_rate',
        'bank_name',
        'bank_account',
        'director_name',
        'accountant_name',
        'kaspi_commission',
        'show_kaspi_payment',
        'min_order_amount',
        'additional_expenses',
        'show_extra_expenses',
        'default_extra_expenses',
        'api_token',
        'api_token_created_at',
        'groq_api_key',
        'low_stock_threshold',
        'auto_deduct_inventory',
        'loyalty_program_enabled',
        'standard_discount',
        'standard_threshold',
        'silver_discount',
        'gold_discount',
        'silver_threshold',
        'gold_threshold',
        'wholesale_enabled',
        'wholesale_mid_min_qty',
        'wholesale_mid_discount',
        'wholesale_large_min_qty',
        'wholesale_large_discount',
    ];

    protected $casts = [
        'vat_enabled' => 'boolean',
        'wholesale_enabled' => 'boolean',
        'show_kaspi_payment' => 'boolean',
        'auto_deduct_inventory' => 'boolean',
        'loyalty_program_enabled' => 'boolean',
        'show_extra_expenses' => 'boolean',
        'vat_rate' => 'decimal:2',
        'kaspi_commission' => 'decimal:2',
        'min_order_amount' => 'decimal:2',
        'additional_expenses' => 'decimal:2',
        'default_extra_expenses' => 'decimal:2',
        'standard_discount' => 'decimal:2',
        'standard_threshold' => 'decimal:2',
        'silver_discount' => 'decimal:2',
        'gold_discount' => 'decimal:2',
        'silver_threshold' => 'decimal:2',
        'gold_threshold' => 'decimal:2',
        'wholesale_mid_discount' => 'decimal:2',
        'wholesale_large_discount' => 'decimal:2',
    ];

    public function profiles()
    {
        return $this->hasMany(Profile::class);
    }
}

