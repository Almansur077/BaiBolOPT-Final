<?php

namespace App\Models;

use App\Services\CustomerLoyaltyService;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Order extends Model
{
    use HasFactory;

    protected static function booted(): void
    {
        static::created(function (Order $order) {
            if (in_array($order->status, CustomerLoyaltyService::COMPLETED_STATUSES, true)) {
                app(CustomerLoyaltyService::class)->recalculateFromOrder($order);
            }
        });

        static::updated(function (Order $order) {
            $statusChanged = $order->wasChanged('status');
            $paidChangedOnCompleted = $order->wasChanged('paid_amount')
                && in_array($order->status, CustomerLoyaltyService::COMPLETED_STATUSES, true);
            if ($statusChanged || $paidChangedOnCompleted) {
                app(CustomerLoyaltyService::class)->recalculateFromOrder($order);
            }
        });
    }

    protected $fillable = [
        'store_id',
        'customer_id',
        'order_number',
        'status',
        'customer_name',
        'customer_phone',
        'customer_city',
        'delivery_method',
        'delivery_address',
        'delivery_city',
        'delivery_info',
        'delivery_cost',
        'payment_method',
        'payment_comment',
        'custom_payment_method_id',
        'is_debt',
        'total_amount',
        'paid_amount',
        'debt_amount',
        'loyalty_discount',
        'loyalty_discount_percent',
        'loyalty_discount_amount',
        'wholesale_discount',
        'subtotal_before_wholesale',
        'wholesale_discount_amount',
        'wholesale_discount_details',
        'subtotal_before_discount',
        'customer_status',
        'extra_expenses',
        'extra_expenses_description',
        'extra_expenses_note',
        'customer_chose_extra_expenses',
        'kaspi_commission_amount',
        'notes',
        'return_amount',
        'return_reason',
        'returned_at',
    ];

    protected $casts = [
        'is_debt' => 'boolean',
        'customer_chose_extra_expenses' => 'boolean',
        'total_amount' => 'decimal:2',
        'paid_amount' => 'decimal:2',
        'debt_amount' => 'decimal:2',
        'delivery_cost' => 'decimal:2',
        'loyalty_discount' => 'decimal:2',
        'loyalty_discount_percent' => 'decimal:2',
        'loyalty_discount_amount' => 'decimal:2',
        'wholesale_discount' => 'decimal:2',
        'subtotal_before_wholesale' => 'decimal:2',
        'wholesale_discount_amount' => 'decimal:2',
        'subtotal_before_discount' => 'decimal:2',
        'extra_expenses' => 'decimal:2',
        'kaspi_commission_amount' => 'decimal:2',
        'return_amount' => 'decimal:2',
        'returned_at' => 'datetime',
    ];

    public function store()
    {
        return $this->belongsTo(Store::class);
    }

    public function customer()
    {
        return $this->belongsTo(Profile::class, 'customer_id');
    }

    public function items()
    {
        return $this->hasMany(OrderItem::class);
    }
}

