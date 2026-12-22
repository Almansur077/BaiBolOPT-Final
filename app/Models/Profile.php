<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Tymon\JWTAuth\Contracts\JWTSubject;

class Profile extends Authenticatable implements JWTSubject
{
    use HasFactory;

    protected $fillable = [
        'store_id',
        'email',
        'password',
        'full_name',
        'phone',
        'city',
        'role',
        'is_blocked',
        'customer_status',
        'total_purchases',
        'bonus_points',
        'telegram_chat_id',
        'telegram_username',
        'telegram_bot_token',
        'telegram_notifications_enabled',
        'notify_new_order',
        'notify_order_status_change',
        'notify_payment_received',
        'notify_low_stock',
    ];

    protected $hidden = [
        'password',
    ];

    protected $casts = [
        'is_blocked' => 'boolean',
        'telegram_notifications_enabled' => 'boolean',
        'notify_new_order' => 'boolean',
        'notify_order_status_change' => 'boolean',
        'notify_payment_received' => 'boolean',
        'notify_low_stock' => 'boolean',
        'total_purchases' => 'decimal:2',
        'bonus_points' => 'decimal:2',
    ];

    public function getJWTIdentifier()
    {
        return $this->getKey();
    }

    public function getJWTCustomClaims()
    {
        return [];
    }

    public function store()
    {
        return $this->belongsTo(Store::class);
    }
}

