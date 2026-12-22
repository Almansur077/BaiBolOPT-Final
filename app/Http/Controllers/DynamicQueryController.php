<?php

namespace App\Http\Controllers;

use App\Services\QueryBuilderService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class DynamicQueryController extends Controller
{
    public function index(Request $request, $table = null)
    {
        // Если $table не передан, пытаемся получить из URL
        if (!$table) {
            $table = $request->segment(2); // /api/{table}
        }
        
        if (!Schema::hasTable($table)) {
            return response()->json(['error' => 'Table not found'], 404);
        }

        // Для публичных маршрутов user может быть null
        $user = auth()->check() ? auth()->user() : null;
        $qb = new QueryBuilderService($table, $user);

        $queryParams = $request->query();

        if (isset($queryParams['select'])) {
            $countMode = $queryParams['count'] ?? null;
            $qb->select($queryParams['select'], ['count' => $countMode]);
            unset($queryParams['select'], $queryParams['count']);
        }

        // Обрабатываем offset и limit отдельно, чтобы избежать конфликтов
        if (isset($queryParams['offset'])) {
            $qb->offset((int)$queryParams['offset']);
            unset($queryParams['offset']);
        }
        if (isset($queryParams['limit'])) {
            $qb->limit((int)$queryParams['limit']);
            unset($queryParams['limit']);
        }

        foreach ($queryParams as $key => $value) {
            // Пропускаем уже обработанные параметры
            if (in_array($key, ['select', 'count', 'offset', 'limit'])) {
                continue;
            }

            // PHP автоматически заменяет точки на подчеркивания в именах параметров
            // Обрабатываем оба формата: с точками и с подчеркиваниями
            $hasOperator = false;
            $column = $key;
            $operator = null;

            // Список известных операторов
            $operators = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'is', 'not_eq', 'not_neq', 'not_gt', 'not_gte', 'not_lt', 'not_lte', 'not_like', 'not_ilike', 'not_in', 'not_is'];

            // Проверяем формат с точками (если PHP не заменил их)
            if (strpos($key, '.') !== false) {
                $parts = explode('.', $key);
                $column = $parts[0];
                if (count($parts) === 3 && $parts[1] === 'not') {
                    $operator = $parts[2];
                    $hasOperator = true;
                } elseif (count($parts) === 2 && in_array($parts[1], $operators)) {
                    $operator = $parts[1];
                    $hasOperator = true;
                }
            } else {
                // Проверяем формат с подчеркиваниями (PHP заменил точки на подчеркивания)
                // Особый случай: parent_id.is становится parent_id_is
                // Также проверяем формат id_not_in (id.not.in)
                if (preg_match('/^(.+)_not_(.+)$/', $key, $matches)) {
                    $column = $matches[1];
                    $operator = 'not_' . $matches[2];
                    $hasOperator = true;
                } else {
                    foreach ($operators as $op) {
                        if (str_ends_with($key, '_' . $op)) {
                            $column = substr($key, 0, -strlen('_' . $op));
                            $operator = $op;
                            $hasOperator = true;
                            break;
                        }
                    }
                    // Дополнительная проверка для случая, когда PHP заменил точку на подчеркивание
                    // но оператор может быть в середине (например, parent_id_is)
                    if (!$hasOperator && str_ends_with($key, '_is') && ($value === 'null' || $value === null)) {
                        $column = substr($key, 0, -3); // Убираем '_is'
                        $operator = 'is';
                        $hasOperator = true;
                    }
                }
            }

            if ($hasOperator && $operator) {
                // Обрабатываем операторы с префиксом "not_"
                if (str_starts_with($operator, 'not_')) {
                    $actualOperator = substr($operator, 4);
                    // Для оператора 'in' нужно распарсить значение из строки вида "(1,2,3)"
                    if ($actualOperator === 'in') {
                        $values = array_map('trim', explode(',', trim($value, '()')));
                        $qb->not($column, $actualOperator, $values);
                    } else {
                        $qb->not($column, $actualOperator, $value === 'null' ? null : $value);
                    }
                } else {
                    switch ($operator) {
                        case 'eq':
                            // Преобразуем булевы значения в числа для TINYINT полей
                            $normalizedValue = $this->normalizeBooleanValue($column, $value);
                            $qb->eq($column, $normalizedValue);
                            break;
                        case 'neq':
                            $qb->neq($column, $value);
                            break;
                        case 'gt':
                            $qb->gt($column, $value);
                            break;
                        case 'gte':
                            $qb->gte($column, $value);
                            break;
                        case 'lt':
                            $qb->lt($column, $value);
                            break;
                        case 'lte':
                            $qb->lte($column, $value);
                            break;
                        case 'like':
                            $qb->like($column, $value);
                            break;
                        case 'ilike':
                            $qb->ilike($column, $value);
                            break;
                        case 'in':
                            $values = array_map('trim', explode(',', trim($value, '()')));
                            $qb->in($column, $values);
                            break;
                        case 'is':
                            $qb->is($column, $value === 'null' ? null : $value);
                            break;
                    }
                }
            } elseif ($key === 'order') {
                $orders = explode(',', $value);
                foreach ($orders as $orderSpec) {
                    $parts = explode('.', trim($orderSpec));
                    $column = $parts[0];
                    $direction = $parts[1] ?? 'asc';
                    $qb->order($column, ['ascending' => $direction !== 'desc']);
                }
            } elseif ($key === 'or') {
                $qb->or($value);
            } else {
                // Если ключ не содержит точку и не является специальным параметром, это простой eq фильтр
                $qb->eq($key, $value);
            }
        }

        $result = $qb->execute();

        if ($result['error']) {
            return response()->json($result['error'], 400);
        }

        // Для заказов: синхронизируем paid_amount/debt_amount по таблице payments (самоисцеление при чтении)
        if ($table === 'orders' && !empty($result['data'])) {
            $result['data'] = $this->syncOrdersPaymentsFromTable($result['data'], $user);
        }

        // Фильтрация цен для продуктов и вариантов товаров
        if (($table === 'products' || $table === 'product_variants') && !empty($result['data'])) {
            $result['data'] = $this->filterPriceFields($result['data'], $table, $user);
        }

        $response = response()->json($result['data']);

        if (isset($result['count'])) {
            $response->header('Content-Range', '0-' . (count($result['data']) - 1) . '/' . $result['count']);
        }

        return $response;
    }

    /**
     * Фильтрует ценовые поля для продуктов и вариантов товаров
     * КРИТИЧЕСКИ ВАЖНО: Проверка доступа выполняется на бэкенде
     */
    private function filterPriceFields($data, $table, $user)
    {
        if (empty($data)) {
            return $data;
        }

        // Получаем store_id из первого элемента
        $storeId = $data[0]['store_id'] ?? null;
        if (!$storeId) {
            return $data;
        }

        // Проверяем, включена ли функция ограниченного доступа к ценам
        // Сначала проверяем, существует ли колонка в таблице
        if (!Schema::hasColumn('stores', 'restricted_price_access_enabled')) {
            // Колонка не существует - возвращаем все данные как есть
            return $data;
        }

        $store = \Illuminate\Support\Facades\DB::table('stores')
            ->where('id', $storeId)
            ->select('restricted_price_access_enabled')
            ->first();

        if (!$store || !$store->restricted_price_access_enabled) {
            // Функция не включена - возвращаем все данные как есть
            return $data;
        }

        // Проверяем роль пользователя - продавцы/менеджеры всегда видят цены
        if ($user) {
            $userRole = $user->role ?? null;
            if (in_array($userRole, ['seller', 'manager', 'picker', 'owner'])) {
                // Администраторы всегда видят цены
                return $data;
            }

            // Проверяем доступ для клиентов
            $hasAccess = \Illuminate\Support\Facades\DB::table('price_access_permissions')
                ->where('store_id', $storeId)
                ->where('profile_id', $user->id)
                ->exists();

            if ($hasAccess) {
                // Клиент имеет доступ - возвращаем все данные
                return $data;
            }
        }

        // Пользователь не имеет доступа - скрываем ценовые поля
        $priceFields = [];
        if ($table === 'products') {
            $priceFields = ['price', 'cost_price', 'discount_percent'];
        } elseif ($table === 'product_variants') {
            $priceFields = ['price_adjustment'];
        }

        return array_map(function($item) use ($priceFields) {
            foreach ($priceFields as $field) {
                unset($item[$field]);
            }
            return $item;
        }, $data);
    }

    /**
     * Нормализует булевы значения для TINYINT полей
     * Преобразует "true"/"false" в 1/0 для полей типа is_active, is_blocked и т.д.
     */
    private function normalizeBooleanValue($column, $value)
    {
        // Список полей, которые являются булевыми (TINYINT)
        $booleanColumns = ['is_active', 'is_blocked', 'is_sold_in_packages', 'has_variants', 
                          'track_inventory_by_variant', 'vat_enabled', 'show_kaspi_payment', 
                          'show_extra_expenses', 'auto_deduct_inventory', 'loyalty_program_enabled'];
        
        if (in_array($column, $booleanColumns)) {
            if ($value === 'true' || $value === true || $value === '1' || $value === 1) {
                return 1;
            }
            if ($value === 'false' || $value === false || $value === '0' || $value === 0) {
                return 0;
            }
        }
        
        return $value;
    }

    public function store(Request $request, $table)
    {
        if (!Schema::hasTable($table)) {
            return response()->json(['error' => 'Table not found'], 404);
        }

        $user = auth()->user();
        $data = $request->all();

        // Backward compatibility: rename video_url to instagram_url for products table
        if ($table === 'products' && isset($data['video_url'])) {
            $data['instagram_url'] = $data['video_url'];
            unset($data['video_url']);
        }

        // Bulk insert for order_return_items: frontend sends array, table has order_return_id (not return_id), no product_sku/subtotal
        if ($table === 'order_return_items' && is_array($data) && array_is_list($data)) {
            $rows = array_values(array_filter($data, fn($row) => is_array($row)));
            if (count($rows) > 0) {
                $orderReturnId = $rows[0]['return_id'] ?? $rows[0]['order_return_id'] ?? null;
                if ($orderReturnId) {
                    $orderReturn = DB::table('order_returns')->where('id', $orderReturnId)->first();
                    if ($orderReturn && $orderReturn->order_id) {
                        $orderId = $orderReturn->order_id;
                        $order = DB::table('orders')->where('id', $orderId)->first();
                        $storeId = $user->store_id ?? null;
                        $orderStoreId = $order ? (string) ($order->store_id ?? '') : null;
                        if ($storeId !== null && $orderStoreId !== null && $orderStoreId !== (string) $storeId) {
                            return response()->json(['error' => 'Access denied to this return'], 403);
                        }
                        $requestQtyByOrderItemId = [];
                        foreach ($rows as $row) {
                            $oiId = $row['order_item_id'] ?? null;
                            if ($oiId) {
                                $requestQtyByOrderItemId[$oiId] = ($requestQtyByOrderItemId[$oiId] ?? 0) + (int) ($row['quantity'] ?? 0);
                            }
                        }
                        $orderItemLimits = DB::table('order_items')->where('order_id', $orderId)->pluck('quantity', 'id')->toArray();
                        $alreadyReturned = DB::table('order_return_items')
                            ->join('order_returns', 'order_returns.id', '=', 'order_return_items.order_return_id')
                            ->where('order_returns.order_id', $orderId)
                            ->selectRaw('order_return_items.order_item_id, COALESCE(SUM(order_return_items.quantity), 0) as total')
                            ->groupBy('order_return_items.order_item_id')
                            ->pluck('total', 'order_item_id')
                            ->toArray();
                        foreach ($requestQtyByOrderItemId as $orderItemId => $requestQty) {
                            $limit = (int) ($orderItemLimits[$orderItemId] ?? 0);
                            $already = (int) ($alreadyReturned[$orderItemId] ?? 0);
                            if ($already + $requestQty > $limit) {
                                return response()->json(['error' => 'Return quantity exceeds remaining quantity for order item'], 400);
                            }
                        }
                    }
                }
            }
            $qb = new QueryBuilderService($table, $user);
            $lastData = null;
            foreach ($data as $row) {
                if (!is_array($row)) {
                    continue;
                }
                $normalized = $row;
                if (array_key_exists('return_id', $normalized)) {
                    $normalized['order_return_id'] = $normalized['return_id'];
                    unset($normalized['return_id']);
                }
                unset($normalized['product_sku'], $normalized['subtotal']);
                $result = $qb->insert($normalized);
                if ($result['error']) {
                    return response()->json($result['error'], 400);
                }
                $lastData = $result['data'];
            }
            return response()->json($lastData ?? []);
        }

        // Bulk insert for inventory_transactions: frontend sends array of rows
        if ($table === 'inventory_transactions' && is_array($data) && array_is_list($data)) {
            $qb = new QueryBuilderService($table, $user);
            $lastData = null;
            foreach ($data as $row) {
                if (!is_array($row)) {
                    continue;
                }
                $result = $qb->insert($row);
                if ($result['error']) {
                    return response()->json($result['error'], 400);
                }
                $lastData = $result['data'];
            }
            return response()->json($lastData ?? []);
        }

        $qb = new QueryBuilderService($table, $user);
        $result = $qb->insert($data);

        if ($result['error']) {
            return response()->json($result['error'], 400);
        }

        // После добавления платежа пересчитываем paid_amount и debt_amount у заказа (источник правды — таблица payments)
        if ($table === 'payments' && !empty($result['data']['order_id'])) {
            $this->recalculateOrderPayments($result['data']['order_id'], $user);
        }

        $storeId = (in_array($table, ['products', 'categories'], true) && !empty($result['data']['store_id']))
            ? (int) $result['data']['store_id']
            : null;
        $this->forgetPublicListCache($table, $storeId);

        return response()->json($result['data']);
    }

    /**
     * Для списка заказов синхронизирует paid_amount/debt_amount из таблицы payments (при чтении).
     * Возвращает те же заказы с актуальными полями (при необходимости обновляет запись в БД).
     * Оптимизация: batch-запросы вместо N+1.
     */
    private function syncOrdersPaymentsFromTable(array $orders, $user): array
    {
        if (empty($orders)) {
            return $orders;
        }

        $orderIds = array_values(array_unique(array_filter(array_map(function ($row) {
            return ($row['id'] ?? null) ?: (is_object($row) ? ($row->id ?? null) : null);
        }, $orders))));

        if (empty($orderIds)) {
            return $orders;
        }

        $storeId = $user->store_id ?? null;

        $paymentsByOrder = DB::table('payments')
            ->whereIn('order_id', $orderIds)
            ->selectRaw('order_id, SUM(amount) as total')
            ->groupBy('order_id')
            ->pluck('total', 'order_id')
            ->map(fn ($v) => (float) $v)
            ->all();

        $returnsByOrder = DB::table('order_returns')
            ->whereIn('order_id', $orderIds)
            ->selectRaw('order_id, SUM(return_amount) as total')
            ->groupBy('order_id')
            ->pluck('total', 'order_id')
            ->map(fn ($v) => (float) $v)
            ->all();

        foreach ($orders as $i => $row) {
            $order = (array) $row;
            $orderId = $order['id'] ?? null;
            if (!$orderId) {
                continue;
            }
            if ($storeId !== null && (string) ($order['store_id'] ?? null) !== (string) $storeId) {
                continue;
            }
            $paidFromPayments = $paymentsByOrder[$orderId] ?? 0.0;
            $currentPaid = (float) ($order['paid_amount'] ?? 0);
            $totalAmount = (float) ($order['total_amount'] ?? 0);
            $totalReturned = $returnsByOrder[$orderId] ?? 0.0;
            $amountDue = $totalAmount - $totalReturned;
            $debtAmount = $amountDue - $paidFromPayments;
            $isDebt = $debtAmount > 0;
            $currentDebt = (float) ($order['debt_amount'] ?? 0);
            if (abs($paidFromPayments - $currentPaid) < 0.01 && abs($debtAmount - $currentDebt) < 0.01) {
                continue;
            }
            DB::table('orders')->where('id', $orderId)->update([
                'paid_amount' => $paidFromPayments,
                'debt_amount' => $debtAmount,
                'is_debt' => $isDebt,
                'updated_at' => now()->format('Y-m-d H:i:s'),
            ]);
            $orders[$i] = array_merge($order, [
                'paid_amount' => $paidFromPayments,
                'debt_amount' => $debtAmount,
                'is_debt' => $isDebt,
            ]);
        }
        return $orders;
    }

    /**
     * Пересчитывает paid_amount и debt_amount заказа по сумме записей в payments.
     */
    private function recalculateOrderPayments(string $orderId, $user): void
    {
        $order = DB::table('orders')->where('id', $orderId)->first();
        if (!$order) {
            return;
        }

        // RLS: только заказы своего магазина
        $storeId = $user->store_id ?? null;
        if ($storeId !== null && (string) $order->store_id !== (string) $storeId) {
            return;
        }

        $paidAmount = (float) DB::table('payments')
            ->where('order_id', $orderId)
            ->sum('amount');

        $totalAmount = (float) $order->total_amount;
        $totalReturned = (float) DB::table('order_returns')->where('order_id', $orderId)->sum('return_amount');
        $amountDue = $totalAmount - $totalReturned;
        $debtAmount = $amountDue - $paidAmount;
        $isDebt = $debtAmount > 0;

        DB::table('orders')
            ->where('id', $orderId)
            ->update([
                'paid_amount' => $paidAmount,
                'debt_amount' => $debtAmount,
                'is_debt' => $isDebt,
                'updated_at' => now()->format('Y-m-d H:i:s'),
            ]);
    }

    public function update(Request $request, $table, $id)
    {
        if (!Schema::hasTable($table)) {
            return response()->json(['error' => 'Table not found'], 404);
        }

        $user = auth()->user();
        $data = $request->all();

        // Backward compatibility: rename video_url to instagram_url for products table
        if ($table === 'products' && isset($data['video_url'])) {
            $data['instagram_url'] = $data['video_url'];
            unset($data['video_url']);
        }

        $qb = new QueryBuilderService($table, $user);
        $qb->eq('id', $id);
        $result = $qb->update($data);

        if ($result['error']) {
            return response()->json($result['error'], 400);
        }

        $storeId = null;
        if (in_array($table, ['products', 'categories'], true)) {
            $row = DB::table($table)->where('id', $id)->first();
            $storeId = $row ? (int) ($row->store_id ?? 0) : null;
        }
        $this->forgetPublicListCache($table, $storeId);

        return response()->json($result['data']);
    }

    public function updateMany(Request $request, $table)
    {
        if (!Schema::hasTable($table)) {
            return response()->json(['error' => 'Table not found'], 404);
        }

        $user = auth()->user();
        $filters = $request->input('filters', []);
        $data = $request->input('data', []);

        $qb = new QueryBuilderService($table, $user);

        foreach ($filters as $key => $value) {
            $qb->eq($key, $value);
        }

        $result = $qb->update($data);

        if ($result['error']) {
            return response()->json($result['error'], 400);
        }

        $this->forgetPublicListCache($table);

        return response()->json($result['data']);
    }

    public function destroy(Request $request, $table, $id)
    {
        if (!Schema::hasTable($table)) {
            return response()->json(['error' => 'Table not found'], 404);
        }

        $user = auth()->user();

        if ($table === 'payments') {
            $payment = DB::table('payments')->where('id', $id)->first();
            $orderId = $payment->order_id ?? null;
        }

        $storeId = null;
        if (in_array($table, ['products', 'categories'], true)) {
            $row = DB::table($table)->where('id', $id)->first();
            $storeId = $row ? (int) ($row->store_id ?? 0) : null;
        }

        $qb = new QueryBuilderService($table, $user);
        $qb->eq('id', $id);
        $result = $qb->delete();

        if ($result['error']) {
            return response()->json($result['error'], 400);
        }

        if ($table === 'payments' && !empty($orderId)) {
            $this->recalculateOrderPayments((string) $orderId, $user);
        }

        $this->forgetPublicListCache($table, $storeId);

        return response()->json($result['data']);
    }

    public function destroyMany(Request $request, $table)
    {
        if (!Schema::hasTable($table)) {
            return response()->json(['error' => 'Table not found'], 404);
        }

        $user = auth()->user();
        $qb = new QueryBuilderService($table, $user);

        foreach ($request->query() as $key => $value) {
            $qb->eq($key, $value);
        }

        $result = $qb->delete();

        if ($result['error']) {
            return response()->json($result['error'], 400);
        }

        $this->forgetPublicListCache($table);

        return response()->json($result['data']);
    }

    /**
     * Сброс кэша публичных списков (GET /api/brands, GET /api/stores, GET /api/categories) при изменении данных в админке.
     */
    private function forgetPublicListCache(string $table, ?int $storeId = null): void
    {
        if (in_array($table, ['brands', 'stores', 'categories'], true)) {
            Cache::forget('api_' . $table);
        }
        if ($table === 'products' && $storeId) {
            Cache::forget('api_products_analytics_' . $storeId);
        }
        if ($table === 'categories' && $storeId) {
            Cache::forget('api_categories_analytics_' . $storeId);
        }
    }
}

