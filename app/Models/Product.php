<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Product extends Model
{
    use HasFactory;

    protected $fillable = [
        'store_id',
        'category_id',
        'brand_id',
        'sku',
        'barcode',
        'name',
        'description',
        'price',
        'cost_price',
        'image_url',
        'instagram_url',
        'social_media_type',
        'stock_quantity',
        'reserved_quantity',
        'low_stock_threshold',
        'min_quantity',
        'discount_percent',
        'badge',
        'is_active',
        'package_type',
        'package_quantity',
        'box_quantity',
        'line_quantity',
        'is_sold_in_packages',
        'has_variants',
        'track_inventory_by_variant',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'is_sold_in_packages' => 'boolean',
        'has_variants' => 'boolean',
        'track_inventory_by_variant' => 'boolean',
        'price' => 'decimal:2',
        'cost_price' => 'decimal:2',
        'discount_percent' => 'decimal:2',
    ];

    public function store()
    {
        return $this->belongsTo(Store::class);
    }

    public function category()
    {
        return $this->belongsTo(Category::class);
    }

    public function brand()
    {
        return $this->belongsTo(Brand::class);
    }

    public function variants()
    {
        return $this->hasMany(ProductVariant::class);
    }
}

