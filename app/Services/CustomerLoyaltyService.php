<?php

namespace App\Services;

use App\Models\Order;
use App\Models\Profile;
use App\Models\Store;
use Illuminate\Support\Facades\DB;

class CustomerLoyaltyService
{
    /** Статусы заказов, которые учитываются в сумме покупок для лояльности */
    public const COMPLETED_STATUSES = ['completed', 'delivered'];

    /**
     * Пересчитать total_purchases и customer_status для профиля покупателя,
     * связанного с заказом (по customer_id или customer_phone + store_id).
     */
    public function recalculateFromOrder(Order $order): void
    {
        $profile = $this->resolveCustomerProfile($order);
        if (!$profile) {
            return;
        }

        $totalPurchases = (float) Order::query()
            ->where('store_id', $order->store_id)
            ->where(function ($q) use ($profile) {
                $q->where('customer_id', $profile->id)
                    ->orWhere('customer_phone', $profile->phone);
            })
            ->whereIn('status', self::COMPLETED_STATUSES)
            ->sum(DB::raw('COALESCE(paid_amount, 0)'));

        $store = Store::find($order->store_id);
        $customerStatus = $this->resolveCustomerStatus($totalPurchases, $store);

        $profile->update([
            'total_purchases' => round($totalPurchases, 2),
            'customer_status' => $customerStatus,
        ]);
    }

    /**
     * Найти профиль покупателя по заказу: по customer_id или по customer_phone + store_id (role = customer).
     */
    private function resolveCustomerProfile(Order $order): ?Profile
    {
        if ($order->customer_id) {
            $profile = Profile::where('id', $order->customer_id)->where('role', 'customer')->first();
            if ($profile) {
                return $profile;
            }
        }

        if ($order->customer_phone && $order->store_id) {
            return Profile::where('store_id', $order->store_id)
                ->where('phone', $order->customer_phone)
                ->where('role', 'customer')
                ->first();
        }

        return null;
    }

    private function resolveCustomerStatus(float $totalPurchases, ?Store $store): string
    {
        if (!$store) {
            return 'STANDARD';
        }

        $goldThreshold = (float) ($store->gold_threshold ?? 0);
        $silverThreshold = (float) ($store->silver_threshold ?? 0);

        if ($goldThreshold > 0 && $totalPurchases >= $goldThreshold) {
            return 'GOLD';
        }
        if ($silverThreshold > 0 && $totalPurchases >= $silverThreshold) {
            return 'SILVER';
        }

        return 'STANDARD';
    }

    /**
     * Пересчитать total_purchases и customer_status для одного профиля покупателя
     * (для массового обновления существующих данных).
     */
    public function recalculateForProfile(Profile $profile): void
    {
        if ($profile->role !== 'customer' || !$profile->store_id) {
            return;
        }

        $totalPurchases = (float) Order::query()
            ->where('store_id', $profile->store_id)
            ->where(function ($q) use ($profile) {
                $q->where('customer_id', $profile->id)
                    ->orWhere('customer_phone', $profile->phone);
            })
            ->whereIn('status', self::COMPLETED_STATUSES)
            ->sum(DB::raw('COALESCE(paid_amount, 0)'));

        $store = Store::find($profile->store_id);
        $customerStatus = $this->resolveCustomerStatus($totalPurchases, $store);

        $profile->update([
            'total_purchases' => round($totalPurchases, 2),
            'customer_status' => $customerStatus,
        ]);
    }
}
