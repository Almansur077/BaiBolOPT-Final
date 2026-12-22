<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ProductPublication extends Model
{
    use HasFactory;

    protected $fillable = [
        'store_id',
        'product_id',
        'channel_settings_id',
        'telegram_message_id',
        'published_by',
        'publication_content',
        'publication_url',
        'published_at',
        'product_updated_at',
    ];

    protected $casts = [
        'publication_content' => 'array',
        'published_at' => 'datetime',
        'product_updated_at' => 'datetime',
    ];

    public function store()
    {
        return $this->belongsTo(Store::class);
    }

    public function product()
    {
        return $this->belongsTo(Product::class);
    }

    // Note: TelegramChannelSettings model doesn't exist, using DB table directly
    // public function channelSettings()
    // {
    //     return $this->belongsTo(TelegramChannelSettings::class, 'channel_settings_id');
    // }

    public function publishedBy()
    {
        return $this->belongsTo(Profile::class, 'published_by');
    }
}

