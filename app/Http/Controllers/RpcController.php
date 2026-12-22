<?php

namespace App\Http\Controllers;

use App\Models\Store;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class RpcController extends Controller
{
    public function call(Request $request, $function)
    {
        $params = $request->all();
        $user = auth()->user();

        try {
            switch ($function) {
                case 'create_order_with_inventory':
                    $result = $this->createOrderWithInventory($params, $user);
                    break;

                case 'regenerate_store_api_token':
                    $result = $this->regenerateStoreApiToken($params, $user);
                    break;

                case 'calculate-purchase-recommendations':
                    $result = $this->calculatePurchaseRecommendations($params, $user);
                    break;

                case 'orders_counts':
                    $result = $this->getOrdersCounts($params, $user);
                    break;

                case 'bulk-deactivate-products':
                    $result = $this->bulkDeactivateProducts($params, $user);
                    break;

                default:
                    return response()->json(['error' => 'Function not found'], 404);
            }

            if (isset($result['error'])) {
                return response()->json($result['error'], 400);
            }

            // Уведомления в Telegram при создании заказа оффлайн (менеджер/продавец): магазин, сотрудники и покупатель
            if ($function === 'create_order_with_inventory' && isset($result['data'])) {
                try {
                    $order = $result['data'];
                    $orderData = is_array($order) ? (object) $order : $order;
                    $storeId = (string) ($orderData->store_id ?? $params['p_store_id'] ?? '');
                    $orderNumber = (string) ($orderData->order_number ?? $params['p_order_number'] ?? '');
                    $customerName = (string) ($orderData->customer_name ?? $params['p_customer_name'] ?? '');
                    $totalAmount = (float) ($orderData->total_amount ?? $params['p_total_amount'] ?? 0);
                    $items = $params['p_items'] ?? $params['items'] ?? [];
                    $itemsForNotification = array_map(function ($item) {
                        return [
                            'product_name' => $item['product_name'] ?? $item['name'] ?? '',
                            'name' => $item['product_name'] ?? $item['name'] ?? '',
                            'quantity' => (int) ($item['quantity'] ?? 0),
                        ];
                    }, is_array($items) ? $items : []);
                    $store = $storeId ? Store::find($storeId) : null;
                    $currency = $store->currency ?? 'KZT';

                    $fc = app(\App\Http\Controllers\FunctionsController::class);
                    $fc->sendNewOrderNotificationBackend(
                        $storeId,
                        $orderNumber,
                        $customerName,
                        $totalAmount,
                        $itemsForNotification,
                        $currency
                    );
                    $customerId = $orderData->customer_id ?? $params['p_customer_id'] ?? $params['customer_id'] ?? null;
                    if ($customerId) {
                        $fc->sendNewOrderNotificationToCustomer(
                            $storeId,
                            (string) $customerId,
                            $orderNumber,
                            $customerName,
                            $totalAmount,
                            $itemsForNotification,
                            $currency
                        );
                    }
                } catch (\Throwable $e) {
                    \Illuminate\Support\Facades\Log::warning('Telegram new order notification (RPC) failed: ' . $e->getMessage());
                }
            }

            return response()->json($result['data']);
        } catch (\Exception $e) {
            return response()->json(['error' => $e->getMessage()], 500);
        }
    }

    protected function createOrderWithInventory($params, $user)
    {
        try {
            DB::beginTransaction();

            // Support both p_ prefixed params (from frontend) and direct params
            $storeId = $params['p_store_id'] ?? $params['store_id'] ?? ($user ? $user->store_id : null);
            $customerId = $params['p_customer_id'] ?? $params['customer_id'] ?? null;
            $orderNumber = $params['p_order_number'] ?? $params['order_number'] ?? 'ORD-' . time();
            $status = $params['p_status'] ?? $params['status'] ?? 'new';
            $totalAmount = $params['p_total_amount'] ?? $params['total_amount'] ?? 0;
            $paymentMethod = $params['p_payment_method'] ?? $params['payment_method'] ?? null;
            $customPaymentMethodId = $params['p_custom_payment_method_id'] ?? $params['custom_payment_method_id'] ?? null;
            $deliveryCity = $params['p_delivery_city'] ?? $params['delivery_city'] ?? null;
            $deliveryMethod = $params['p_delivery_method'] ?? $params['delivery_method'] ?? null;
            $customerName = $params['p_customer_name'] ?? $params['customer_name'] ?? '';
            $customerPhone = $params['p_customer_phone'] ?? $params['customer_phone'] ?? '';
            $notes = $params['p_notes'] ?? $params['notes'] ?? null;
            $paymentComment = $params['p_payment_comment'] ?? $params['payment_comment'] ?? null;
            $subtotalBeforeWholesale = $params['p_subtotal_before_wholesale'] ?? $params['subtotal_before_wholesale'] ?? 0;
            $wholesaleDiscountAmount = $params['p_wholesale_discount_amount'] ?? $params['wholesale_discount_amount'] ?? 0;
            $wholesaleDiscountDetails = $params['p_wholesale_discount_details'] ?? $params['wholesale_discount_details'] ?? null;
            $subtotalBeforeDiscount = $params['p_subtotal_before_discount'] ?? $params['subtotal_before_discount'] ?? 0;
            $customerStatus = $params['p_customer_status'] ?? $params['customer_status'] ?? 'STANDARD';
            $loyaltyDiscountPercent = $params['p_loyalty_discount_percent'] ?? $params['loyalty_discount_percent'] ?? 0;
            $loyaltyDiscountAmount = $params['p_loyalty_discount_amount'] ?? $params['loyalty_discount_amount'] ?? 0;
            $extraExpenses = $params['p_extra_expenses'] ?? $params['extra_expenses'] ?? 0;
            $extraExpensesNote = $params['p_extra_expenses_note'] ?? $params['extra_expenses_note'] ?? null;
            $customerChoseExtraExpenses = $params['p_customer_chose_extra_expenses'] ?? $params['customer_chose_extra_expenses'] ?? false;
            $kaspiCommissionAmount = $params['p_kaspi_commission_amount'] ?? $params['kaspi_commission_amount'] ?? 0;
            $paidAmount = $params['p_paid_amount'] ?? $params['paid_amount'] ?? 0;
            $debtAmount = $params['p_debt_amount'] ?? $params['debt_amount'] ?? $totalAmount;
            $items = $params['p_items'] ?? $params['items'] ?? [];

            if (!$storeId) {
                return ['data' => null, 'error' => ['message' => 'Store ID is required']];
            }

            // Validate stock before creating order (prevents race when another order took stock)
            $insufficientItems = [];
            if (is_array($items) && count($items) > 0) {
                foreach ($items as $item) {
                    $productVariantId = $item['product_variant_id'] ?? $item['variant_id'] ?? null;
                    $quantity = (int) ($item['quantity'] ?? 0);
                    $productId = $item['product_id'] ?? null;
                    if (!$productId || $quantity <= 0) {
                        continue;
                    }

                    $available = 0;
                    $productName = $item['product_name'] ?? '';
                    $variantName = $item['variant_name'] ?? null;

                    if ($productVariantId) {
                        $variant = DB::table('product_variants')
                            ->where('id', $productVariantId)
                            ->first();
                        $available = $variant ? (int) $variant->stock_quantity : 0;
                    } else {
                        $product = DB::table('products')->where('id', $productId)->first();
                        $available = $product ? (int) $product->stock_quantity : 0;
                    }

                    if ($quantity > $available) {
                        $insufficientItems[] = [
                            'product_id' => $productId,
                            'product_name' => $productName,
                            'variant_id' => $productVariantId,
                            'variant_name' => $variantName,
                            'requested_quantity' => $quantity,
                            'available_quantity' => $available,
                        ];
                    }
                }
            }

            if (count($insufficientItems) > 0) {
                return [
                    'data' => null,
                    'error' => [
                        'message' => 'Недостаточно товара на складе. Остатки изменились — измените количество или удалите товар из корзины.',
                        'code' => 'insufficient_stock',
                        'items' => $insufficientItems,
                    ],
                ];
            }

            $orderData = [
                'store_id' => $storeId,
                'customer_id' => $customerId,
                'order_number' => $orderNumber,
                'status' => $status,
                'total_amount' => $totalAmount,
                'paid_amount' => $paidAmount,
                'debt_amount' => $debtAmount,
                'payment_method' => $paymentMethod,
                'custom_payment_method_id' => $customPaymentMethodId ? (int) $customPaymentMethodId : null,
                'payment_comment' => $paymentComment,
                'delivery_city' => $deliveryCity,
                'delivery_method' => $deliveryMethod,
                'customer_name' => $customerName,
                'customer_phone' => $customerPhone,
                'notes' => $notes,
                'subtotal_before_wholesale' => $subtotalBeforeWholesale,
                'wholesale_discount_amount' => $wholesaleDiscountAmount,
                'wholesale_discount_details' => $wholesaleDiscountDetails ? json_encode($wholesaleDiscountDetails) : null,
                'subtotal_before_discount' => $subtotalBeforeDiscount,
                'customer_status' => $customerStatus,
                'loyalty_discount_percent' => $loyaltyDiscountPercent,
                'loyalty_discount_amount' => $loyaltyDiscountAmount,
                'extra_expenses' => $extraExpenses,
                'extra_expenses_note' => $extraExpensesNote,
                'customer_chose_extra_expenses' => $customerChoseExtraExpenses,
                'kaspi_commission_amount' => $kaspiCommissionAmount,
                'created_at' => now(),
                'updated_at' => now(),
            ];

            $orderId = DB::table('orders')->insertGetId($orderData);
            $order = DB::table('orders')->where('id', $orderId)->first();

            // At order creation: reserve (reserved_quantity) and deduct from stock so that on cancel we return to stock_quantity.
            if (is_array($items) && count($items) > 0) {
                foreach ($items as $item) {
                    $productVariantId = $item['product_variant_id'] ?? $item['variant_id'] ?? null;
                    $quantity = (int) ($item['quantity'] ?? 0);
                    $productId = $item['product_id'] ?? null;

                    DB::table('order_items')->insert([
                        'order_id' => $orderId,
                        'product_id' => $productId,
                        'product_variant_id' => $productVariantId,
                        'product_name' => $item['product_name'] ?? '',
                        'product_sku' => $item['product_sku'] ?? '',
                        'variant_name' => $item['variant_name'] ?? null,
                        'quantity' => $quantity,
                        'price' => $item['price'] ?? 0,
                        'subtotal' => $quantity * ($item['price'] ?? 0),
                        'cost_price' => $item['cost_price'] ?? 0,
                        'product_image_url' => $item['product_image_url'] ?? null,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);

                    if ($productId && $quantity > 0) {
                        DB::table('products')->where('id', $productId)->increment('reserved_quantity', $quantity);
                        if ($productVariantId) {
                            DB::table('product_variants')
                                ->where('id', $productVariantId)
                                ->decrement('stock_quantity', $quantity);
                        } else {
                            DB::table('products')->where('id', $productId)->decrement('stock_quantity', $quantity);
                        }
                    }
                }
            }

            DB::commit();

            return ['data' => $order, 'error' => null];
        } catch (\Exception $e) {
            DB::rollBack();
            return ['data' => null, 'error' => ['message' => $e->getMessage()]];
        }
    }

    public function createOrderPublic(Request $request)
    {
        $params = $request->all();
        
        // Validate store_id is provided
        if (!isset($params['p_store_id']) || !$params['p_store_id']) {
            return response()->json(['error' => 'Store ID is required'], 400);
        }
        
        // Verify store exists
        $store = Store::find($params['p_store_id']);
        if (!$store) {
            return response()->json(['error' => 'Store not found'], 404);
        }
        
        $result = $this->createOrderWithInventory($params, null);
        
        if (isset($result['error'])) {
            return response()->json($result['error'], 400);
        }

        // Уведомление о новом заказе в Telegram отправляем с бэкенда (на чекауте пользователь может быть гостем без доступа к telegram_bots)
        try {
            $orderNumber = $params['p_order_number'] ?? $params['order_number'] ?? '';
            $customerName = $params['p_customer_name'] ?? $params['customer_name'] ?? '';
            $totalAmount = (float) ($params['p_total_amount'] ?? $params['total_amount'] ?? 0);
            $items = $params['p_items'] ?? $params['items'] ?? [];
            $currency = $store->currency ?? 'KZT';
            $itemsForNotification = array_map(function ($item) {
                return [
                    'product_name' => $item['product_name'] ?? $item['name'] ?? '',
                    'name' => $item['product_name'] ?? $item['name'] ?? '',
                    'quantity' => (int) ($item['quantity'] ?? 0),
                ];
            }, $items);
            $fc = app(\App\Http\Controllers\FunctionsController::class);
            $fc->sendNewOrderNotificationBackend(
                (string) $params['p_store_id'],
                $orderNumber,
                $customerName,
                $totalAmount,
                $itemsForNotification,
                $currency
            );
            $customerId = $params['p_customer_id'] ?? $params['customer_id'] ?? null;
            if ($customerId) {
                $fc->sendNewOrderNotificationToCustomer(
                    (string) $params['p_store_id'],
                    (string) $customerId,
                    $orderNumber,
                    $customerName,
                    $totalAmount,
                    $itemsForNotification,
                    $currency
                );
            }
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('Telegram new order notification failed: ' . $e->getMessage());
        }

        // Уведомления о низком остатке / товар закончился — с бэкенда (работает и для гостя)
        try {
            $items = $params['p_items'] ?? $params['items'] ?? [];
            $storeId = (int) $params['p_store_id'];
            $lowThreshold = (int) ($store->low_stock_threshold ?? 5);
            $sentKeys = [];
            $fc = app(\App\Http\Controllers\FunctionsController::class);

            foreach ($items as $item) {
                $productId = $item['product_id'] ?? null;
                $variantId = $item['product_variant_id'] ?? $item['variant_id'] ?? null;
                if (!$productId) continue;

                $key = $variantId ? "{$productId}:{$variantId}" : "{$productId}:";
                if (in_array($key, $sentKeys, true)) continue;

                $currentStock = 0;
                $productName = $item['product_name'] ?? '';
                $sku = $item['product_sku'] ?? $item['product_name'] ?? '';
                $variantName = $item['variant_name'] ?? null;

                if ($variantId) {
                    $v = DB::table('product_variants')->where('id', $variantId)->first();
                    if ($v) {
                        $currentStock = (int) ($v->stock_quantity ?? 0);
                        $vn = $variantName ?? $v->name ?? $v->variant_value ?? '';
                        $productName = $productName ? trim($productName) . ($vn ? " ({$vn})" : '') : ($v->name ?? $v->variant_value ?? '');
                    }
                } else {
                    $p = DB::table('products')->where('id', $productId)->first();
                    if ($p) {
                        $currentStock = (int) ($p->stock_quantity ?? 0);
                        $productName = $productName ?: ($p->name ?? '');
                        $sku = $sku ?: ($p->sku ?? '');
                    }
                }

                if ($currentStock <= 0) {
                    $sentKeys[] = $key;
                    $fc->sendStockNotificationBackend($storeId, 'out_of_stock', $productName, $sku ?: '-', 0, $lowThreshold);
                } elseif ($currentStock <= $lowThreshold) {
                    $sentKeys[] = $key;
                    $fc->sendStockNotificationBackend($storeId, 'low_stock', $productName, $sku ?: '-', $currentStock, $lowThreshold);
                }
            }
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('Telegram stock notification after order failed: ' . $e->getMessage());
        }
        
        return response()->json($result['data']);
    }

    protected function regenerateStoreApiToken($params, $user)
    {
        try {
            $storeId = $params['store_id_param'] ?? $user->store_id;

            if (!$storeId) {
                return ['data' => null, 'error' => ['message' => 'Store ID is required']];
            }

            // Проверяем права доступа
            if ($user->store_id !== $storeId && !in_array($user->role, ['owner', 'admin'])) {
                return ['data' => null, 'error' => ['message' => 'Insufficient permissions']];
            }

            $store = Store::find($storeId);
            if (!$store) {
                return ['data' => null, 'error' => ['message' => 'Store not found']];
            }

            // Генерируем новый UUID токен
            $newToken = (string) Str::uuid();

            $store->update([
                'api_token' => $newToken,
                'api_token_created_at' => now(),
            ]);

            return ['data' => $newToken, 'error' => null];
        } catch (\Exception $e) {
            return ['data' => null, 'error' => ['message' => $e->getMessage()]];
        }
    }

    protected function calculatePurchaseRecommendations($params, $user)
    {
        try {
            $storeId = $params['store_id'] ?? ($user ? $user->store_id : null);
            
            if (!$storeId) {
                return ['data' => null, 'error' => ['message' => 'Store ID is required']];
            }

            // Параметры расчета
            $periodDays = (int)($params['period_days'] ?? 30);
            $forecastDays = (int)($params['forecast_days'] ?? 30);
            $safetyCoefficient = (float)($params['safety_coefficient'] ?? 1.5);
            $useTrend = (bool)($params['use_trend'] ?? true);
            $minSales = (float)($params['min_sales'] ?? 0);
            $categoryIds = $params['category_ids'] ?? [];
            $brandIds = $params['brand_ids'] ?? [];
            $priorityFilter = $params['priority'] ?? 'all';
            $onlyLowStock = (bool)($params['only_low_stock'] ?? false);

            $cacheKey = 'purchase_recommendations:' . $storeId . ':' . md5(json_encode([
                'period_days' => $periodDays,
                'forecast_days' => $forecastDays,
                'safety_coefficient' => $safetyCoefficient,
                'use_trend' => $useTrend,
                'min_sales' => $minSales,
                'category_ids' => $categoryIds,
                'brand_ids' => $brandIds,
                'priority' => $priorityFilter,
                'only_low_stock' => $onlyLowStock,
            ]));
            $cacheMinutes = 10;

            $cached = Cache::get($cacheKey);
            if ($cached !== null) {
                return ['data' => $cached, 'error' => null];
            }

            // Даты периода анализа
            $periodEnd = now();
            $periodStart = $periodEnd->copy()->subDays($periodDays);

            // Получаем заказы за период (исключая отмененные)
            $orders = DB::table('orders')
                ->where('store_id', $storeId)
                ->where('status', '!=', 'cancelled')
                ->whereBetween('created_at', [$periodStart, $periodEnd])
                ->pluck('id');

            if ($orders->isEmpty()) {
                return ['data' => [], 'error' => null];
            }

            // Даты заказов — один запрос для всех товаров (вне цикла)
            $ordersWithDates = $useTrend
                ? DB::table('orders')
                    ->whereIn('id', $orders)
                    ->select('id', 'created_at')
                    ->get()
                    ->keyBy('id')
                : collect();

            // Получаем order_items для этих заказов
            $orderItems = DB::table('order_items')
                ->whereIn('order_id', $orders)
                ->get();

            // Получаем все товары магазина с категориями и брендами
            $productsQuery = DB::table('products')
                ->where('products.store_id', $storeId)
                ->leftJoin('categories', function($join) use ($storeId) {
                    $join->on('products.category_id', '=', 'categories.id')
                         ->where('categories.store_id', '=', $storeId);
                })
                ->leftJoin('brands', function($join) use ($storeId) {
                    $join->on('products.brand_id', '=', 'brands.id')
                         ->where('brands.store_id', '=', $storeId);
                })
                ->select(
                    'products.id',
                    'products.sku',
                    'products.name',
                    'products.stock_quantity',
                    'products.low_stock_threshold',
                    'products.min_quantity',
                    'products.is_sold_in_packages',
                    'products.package_quantity',
                    'products.box_quantity',
                    'products.line_quantity',
                    'products.cost_price',
                    'products.category_id',
                    'products.brand_id',
                    'categories.name as category_name',
                    'brands.name as brand_name'
                );

            // Применяем фильтры
            if (!empty($categoryIds)) {
                $productsQuery->whereIn('products.category_id', $categoryIds);
            }
            if (!empty($brandIds)) {
                $productsQuery->whereIn('products.brand_id', $brandIds);
            }

            $products = $productsQuery->get();

            $recommendations = [];
            $daysInPeriod = max(1, $periodDays);

            foreach ($products as $product) {
                // Получаем продажи этого товара за период
                $productSales = $orderItems->where('product_id', $product->id);
                
                $totalQuantity = $productSales->sum('quantity');
                
                // Пропускаем товары с продажами меньше минимума
                if ($totalQuantity < $minSales) {
                    continue;
                }

                // Средние продажи в день
                $averageSalesPerDay = $totalQuantity / $daysInPeriod;

                // Расчет тренда (если включен) — используем уже загруженные ordersWithDates
                $trendCoefficient = 1.0;
                if ($useTrend && $productSales->count() > 0 && $ordersWithDates->isNotEmpty()) {
                    $midPoint = $periodStart->copy()->addDays($periodDays / 2);
                    
                    $firstHalfSales = 0;
                    $secondHalfSales = 0;
                    
                    foreach ($productSales as $item) {
                        $order = $ordersWithDates->get($item->order_id);
                        if (!$order) continue;
                        
                        $orderDate = \Carbon\Carbon::parse($order->created_at);
                        if ($orderDate >= $periodStart && $orderDate < $midPoint) {
                            $firstHalfSales += $item->quantity;
                        } elseif ($orderDate >= $midPoint && $orderDate <= $periodEnd) {
                            $secondHalfSales += $item->quantity;
                        }
                    }

                    if ($firstHalfSales > 0) {
                        $trendRatio = $secondHalfSales / $firstHalfSales;
                        // Ограничиваем тренд от 0.5 до 2.0 (падение на 50% или рост в 2 раза)
                        $trendRatio = max(0.5, min(2.0, $trendRatio));
                        // Применяем сглаживание: 50% от тренда + 50% от стабильности
                        $trendCoefficient = 0.5 + ($trendRatio - 1.0) * 0.5;
                    }
                }

                // Прогноз на период
                $forecast = $averageSalesPerDay * $forecastDays * $trendCoefficient;

                // Текущий остаток
                $currentStock = $product->stock_quantity ?? 0;
                $lowStockThreshold = $product->low_stock_threshold ?? 5;

                // Рекомендуемое количество
                $recommended = $forecast - $currentStock + ($lowStockThreshold * $safetyCoefficient);
                
                // Округление до упаковки
                if ($product->is_sold_in_packages && $product->package_quantity > 0) {
                    $recommended = max(0, ceil($recommended / $product->package_quantity) * $product->package_quantity);
                } else {
                    $recommended = max(0, ceil($recommended));
                }

                // Определение приоритета
                $priority = 'low';
                $forecast7Days = $averageSalesPerDay * 7 * $trendCoefficient;
                $forecast14Days = $averageSalesPerDay * 14 * $trendCoefficient;
                $forecast30Days = $averageSalesPerDay * 30 * $trendCoefficient;

                if ($currentStock < $forecast7Days || $currentStock < $lowStockThreshold) {
                    $priority = 'critical';
                } elseif ($currentStock < $forecast14Days) {
                    $priority = 'high';
                } elseif ($currentStock < $forecast30Days) {
                    $priority = 'medium';
                }

                // Фильтр по приоритету
                if ($priorityFilter !== 'all' && $priorityFilter !== $priority) {
                    continue;
                }

                // Фильтр только с низким остатком
                if ($onlyLowStock && $currentStock >= $lowStockThreshold) {
                    continue;
                }

                // Пропускаем товары с рекомендуемым количеством <= 0
                if ($recommended <= 0) {
                    continue;
                }

                // Расчет суммы закупки (если есть cost_price)
                $purchaseAmount = ($product->cost_price ?? 0) * $recommended;

                // Тренд в процентах
                $trendPercent = ($trendCoefficient - 1.0) * 100;

                $recommendations[] = [
                    'product_id' => $product->id,
                    'sku' => $product->sku,
                    'name' => $product->name,
                    'category_id' => $product->category_id,
                    'category_name' => $product->category_name,
                    'brand_id' => $product->brand_id,
                    'brand_name' => $product->brand_name,
                    'current_stock' => $currentStock,
                    'low_stock_threshold' => $lowStockThreshold,
                    'average_sales_per_day' => round($averageSalesPerDay, 2),
                    'trend_percent' => round($trendPercent, 1),
                    'forecast' => round($forecast, 2),
                    'recommended_quantity' => $recommended,
                    'priority' => $priority,
                    'purchase_amount' => round($purchaseAmount, 2),
                    'cost_price' => $product->cost_price ?? 0,
                ];
            }

            // Сортировка по приоритету и сумме закупки
            usort($recommendations, function ($a, $b) {
                $priorityOrder = ['critical' => 0, 'high' => 1, 'medium' => 2, 'low' => 3];
                $priorityDiff = ($priorityOrder[$a['priority']] ?? 3) - ($priorityOrder[$b['priority']] ?? 3);
                if ($priorityDiff !== 0) {
                    return $priorityDiff;
                }
                return $b['purchase_amount'] <=> $a['purchase_amount'];
            });

            Cache::put($cacheKey, $recommendations, now()->addMinutes($cacheMinutes));

            return ['data' => $recommendations, 'error' => null];
        } catch (\Exception $e) {
            return ['data' => null, 'error' => ['message' => $e->getMessage()]];
        }
    }

    /** Возвращает счётчики заказов new и picking одним запросом (оптимизация вместо двух отдельных count). */
    protected function getOrdersCounts($params, $user)
    {
        try {
            $storeId = $params['store_id'] ?? ($user ? $user->store_id : null);

            if (!$storeId) {
                return ['data' => null, 'error' => ['message' => 'Store ID is required']];
            }

            $counts = DB::table('orders')
                ->where('store_id', $storeId)
                ->selectRaw("SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END) as new_count, SUM(CASE WHEN status = 'picking' THEN 1 ELSE 0 END) as picking_count")
                ->first();

            return [
                'data' => [
                    'new' => (int) ($counts->new_count ?? 0),
                    'picking' => (int) ($counts->picking_count ?? 0),
                ],
                'error' => null,
            ];
        } catch (\Exception $e) {
            return ['data' => null, 'error' => ['message' => $e->getMessage()]];
        }
    }

    /** Массовая деактивация товаров (установка is_active = false). */
    protected function bulkDeactivateProducts($params, $user)
    {
        try {
            $ids = $params['ids'] ?? [];
            $storeId = $params['store_id'] ?? ($user ? $user->store_id : null);

            if (!$storeId) {
                return ['data' => null, 'error' => ['message' => 'Store ID is required']];
            }

            if (!is_array($ids) || count($ids) === 0) {
                return ['data' => null, 'error' => ['message' => 'Список ID товаров не указан']];
            }

            // Проверка прав доступа к магазину (нормализуем типы для сравнения)
            $userStoreId = (string) ($user->store_id ?? '');
            $requestStoreId = (string) $storeId;
            if ($userStoreId !== $requestStoreId && !in_array($user->role, ['owner', 'admin'])) {
                return ['data' => null, 'error' => ['message' => 'Недостаточно прав для выполнения операции']];
            }

            $ids = array_map('strval', array_filter($ids));
            if (count($ids) === 0) {
                return ['data' => null, 'error' => ['message' => 'Список ID товаров пуст']];
            }

            $updated = DB::table('products')
                ->whereIn('id', $ids)
                ->where('store_id', $storeId)
                ->update(['is_active' => false, 'updated_at' => now()]);

            return ['data' => ['updated' => $updated], 'error' => null];
        } catch (\Exception $e) {
            return ['data' => null, 'error' => ['message' => $e->getMessage()]];
        }
    }
}

