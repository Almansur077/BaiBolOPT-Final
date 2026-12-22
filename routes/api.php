<?php

use App\Http\Controllers\DynamicQueryController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::get('/health', function () {
    return response()->json([
        'status' => 'ok',
        'timestamp' => now()->toIso8601String()
    ]);
});

// Test route to verify API routing works
Route::get('/test', function () {
    return response()->json([
        'message' => 'API routes are working!',
        'timestamp' => now()->toIso8601String()
    ]);
});

// Public routes (Laravel автоматически добавляет префикс /api)
Route::post('/auth/signup', [App\Http\Controllers\AuthController::class, 'signup']);
Route::post('/auth/login', [App\Http\Controllers\AuthController::class, 'login']);

// Public image resize (cache on disk) — for fast loading of product/store images
Route::get('/image', [App\Http\Controllers\ImageController::class, 'resize']);

// Public read-only routes for stores, categories, products, variants, images, and payment methods
// Кэш 60 минут для stores, categories и brands; сброс при POST/PATCH/DELETE в админке (см. DynamicQueryController)
Route::get('/stores', function (Request $request) {
    $data = Cache::remember('api_stores', 60 * 60, function () use ($request) {
        $response = app(DynamicQueryController::class)->index($request, 'stores');
        return $response->getStatusCode() === 200 ? json_decode($response->getContent(), true) : null;
    });
    if ($data === null) {
        return app(DynamicQueryController::class)->index($request, 'stores');
    }
    return response()->json($data);
});
Route::get('/categories', function (Request $request) {
    $storeId = $request->query('store_id.eq') ?? $request->query('store_id_eq') ?? $request->query('store_id');
    $select = trim(str_replace(' ', '', $request->query('select') ?? ''));
    if ($storeId && $select === 'id,name') {
        $cacheKey = 'api_categories_analytics_' . $storeId;
        $data = Cache::remember($cacheKey, 300, function () use ($request) {
            $response = app(DynamicQueryController::class)->index($request, 'categories');
            return $response->getStatusCode() === 200 ? json_decode($response->getContent(), true) : null;
        });
        if ($data === null) {
            return app(DynamicQueryController::class)->index($request, 'categories');
        }
        return response()->json($data);
    }
    $data = Cache::remember('api_categories', 60 * 60, function () use ($request) {
        $response = app(DynamicQueryController::class)->index($request, 'categories');
        return $response->getStatusCode() === 200 ? json_decode($response->getContent(), true) : null;
    });
    if ($data === null) {
        return app(DynamicQueryController::class)->index($request, 'categories');
    }
    return response()->json($data);
});
Route::get('/brands', function (Request $request) {
    $data = Cache::remember('api_brands', 60 * 60, function () use ($request) {
        $response = app(DynamicQueryController::class)->index($request, 'brands');
        return $response->getStatusCode() === 200 ? json_decode($response->getContent(), true) : null;
    });
    if ($data === null) {
        return app(DynamicQueryController::class)->index($request, 'brands');
    }
    return response()->json($data);
});
Route::get('/products/{id}/detail', [App\Http\Controllers\ProductController::class, 'detail']);
Route::get('/products', function (Request $request) {
    $storeId = $request->query('store_id.eq') ?? $request->query('store_id_eq') ?? $request->query('store_id');
    $select = trim(str_replace(' ', '', $request->query('select') ?? ''));
    $isAnalyticsRequest = $storeId && ($select === 'id,sku,category_id');
    if ($isAnalyticsRequest) {
        $cacheKey = 'api_products_analytics_' . $storeId;
        $data = Cache::remember($cacheKey, 300, function () use ($request) {
            $response = app(DynamicQueryController::class)->index($request, 'products');
            return $response->getStatusCode() === 200 ? json_decode($response->getContent(), true) : null;
        });
        if ($data === null) {
            return app(DynamicQueryController::class)->index($request, 'products');
        }
        return response()->json($data);
    }
    return app(App\Http\Controllers\DynamicQueryController::class)->index($request, 'products');
});
Route::get('/product_variants', function (Request $request) {
    return app(App\Http\Controllers\DynamicQueryController::class)->index($request, 'product_variants');
});
Route::get('/product_images', function (Request $request) {
    return app(App\Http\Controllers\DynamicQueryController::class)->index($request, 'product_images');
});
Route::get('/custom_payment_methods', function (Request $request) {
    return app(App\Http\Controllers\DynamicQueryController::class)->index($request, 'custom_payment_methods');
});

// Публичный эндпоинт: bot_username магазина для настройки Telegram уведомлений покупателем (без доступа к telegram_bots)
Route::get('/stores/{id}/telegram-bot-username', function (string $id) {
    $row = \Illuminate\Support\Facades\DB::table('telegram_bots')
        ->where('store_id', (int) $id)
        ->where('is_store_bot', true)
        ->where('is_active', true)
        ->whereNotNull('bot_username')
        ->value('bot_username');
    return response()->json(['bot_username' => $row]);
});

// Public order routes for checkout (guests can create orders)
Route::get('/orders/last-number', function (Request $request) {
    $storeId = $request->query('store_id');
    if (!$storeId) {
        return response()->json(['error' => 'store_id is required'], 400);
    }
    
    $lastOrder = \Illuminate\Support\Facades\DB::table('orders')
        ->where('store_id', $storeId)
        ->orderBy('created_at', 'desc')
        ->select('order_number')
        ->first();
    
    return response()->json(['data' => $lastOrder]);
});

Route::post('/rpc/create_order_with_inventory', [App\Http\Controllers\RpcController::class, 'createOrderPublic']);

// Public API for AI chatbots / external clients (by store api_token in URL — must be before jwt.auth group so they are not matched by dynamic /{table})
Route::get('/functions/store-data-api/{token}/products', [App\Http\Controllers\FunctionsController::class, 'getStoreProducts']);
Route::get('/functions/store-data-api/{token}/orders', [App\Http\Controllers\FunctionsController::class, 'getStoreOrders']);
Route::get('/functions/public-invoice/{orderId}', [App\Http\Controllers\FunctionsController::class, 'getPublicInvoice']);

// Protected routes
Route::middleware(['jwt.auth'])->group(function () {
    Route::get('/auth/user', [App\Http\Controllers\AuthController::class, 'user']);
    Route::post('/auth/logout', [App\Http\Controllers\AuthController::class, 'logout']);
    
    // File upload (must be before dynamic routes)
    Route::post('/upload', [App\Http\Controllers\UploadController::class, 'upload']);
    
    // RPC functions (must be before dynamic routes)
    Route::post('/rpc/{function}', [App\Http\Controllers\RpcController::class, 'call']);
    
    // Special functions (must be before dynamic routes; after deploy run: php artisan route:clear)
    Route::post('/functions/create-employee', [App\Http\Controllers\FunctionsController::class, 'createEmployee']);
    Route::post('/functions/reset-customer-password', [App\Http\Controllers\FunctionsController::class, 'resetCustomerPassword']);
    Route::post('/functions/reset-employee-password', [App\Http\Controllers\FunctionsController::class, 'resetEmployeePassword']);
    Route::post('/functions/publish-product-to-telegram', [App\Http\Controllers\FunctionsController::class, 'publishProductToTelegram']);
    Route::post('/functions/test-telegram-bot', [App\Http\Controllers\FunctionsController::class, 'testTelegramBot']);
    Route::post('/functions/send-test-order-notification', [App\Http\Controllers\FunctionsController::class, 'sendTestOrderNotification']);
    Route::post('/functions/send-order-status-notification', [App\Http\Controllers\FunctionsController::class, 'sendOrderStatusChangeNotification']);
    Route::post('/functions/send-payment-received-notification', [App\Http\Controllers\FunctionsController::class, 'sendPaymentReceivedNotification']);
    Route::post('/functions/send-stock-notification', [App\Http\Controllers\FunctionsController::class, 'sendStockNotification']);

    // Products CRUD routes (must be before dynamic routes)
    Route::post('/products', function (Request $request) {
        return app(App\Http\Controllers\DynamicQueryController::class)->store($request, 'products');
    });
    Route::patch('/products/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->update($request, 'products', $id);
    });
    Route::delete('/products/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->destroy($request, 'products', $id);
    });
    
    // Stores CRUD routes (must be before dynamic routes)
    Route::patch('/stores/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->update($request, 'stores', $id);
    });
    
    // Categories CRUD routes (must be before dynamic routes)
    Route::post('/categories', function (Request $request) {
        return app(App\Http\Controllers\DynamicQueryController::class)->store($request, 'categories');
    });
    Route::patch('/categories/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->update($request, 'categories', $id);
    });
    Route::delete('/categories/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->destroy($request, 'categories', $id);
    });
    
    // Brands CRUD routes (must be before dynamic routes)
    Route::post('/brands', function (Request $request) {
        return app(App\Http\Controllers\DynamicQueryController::class)->store($request, 'brands');
    });
    Route::patch('/brands/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->update($request, 'brands', $id);
    });
    Route::delete('/brands/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->destroy($request, 'brands', $id);
    });
    
    // Product Variants CRUD routes (must be before dynamic routes)
    Route::post('/product_variants', function (Request $request) {
        return app(App\Http\Controllers\DynamicQueryController::class)->store($request, 'product_variants');
    });
    Route::patch('/product_variants/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->update($request, 'product_variants', $id);
    });
    Route::delete('/product_variants/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->destroy($request, 'product_variants', $id);
    });

    // Product Images CRUD routes (must be before dynamic routes)
    Route::post('/product_images', function (Request $request) {
        return app(App\Http\Controllers\DynamicQueryController::class)->store($request, 'product_images');
    });
    Route::patch('/product_images/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->update($request, 'product_images', $id);
    });
    Route::delete('/product_images/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->destroy($request, 'product_images', $id);
    });

    // Orders stats (counts by status with filters) — один лёгкий запрос вместо выгрузки всех status
    Route::get('/orders/stats', function (Request $request) {
        $storeId = $request->query('store_id') ?? $request->query('store_id_eq');
        if (!$storeId) {
            return response()->json(['error' => 'store_id is required'], 400);
        }
        $query = DB::table('orders')->where('store_id', $storeId);

        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }
        if ($request->filled('delivery_method')) {
            $query->where('delivery_method', $request->query('delivery_method'));
        }
        if ($request->filled('payment_method')) {
            $query->where('payment_method', $request->query('payment_method'));
        }
        $debt = $request->query('debt');
        if ($debt === 'withDebt') {
            $query->where('debt_amount', '>', 0);
        } elseif ($debt === 'paid') {
            $query->where('debt_amount', 0);
        }
        if ($request->query('role') === 'picker') {
            $query->whereIn('status', ['picking', 'completed']);
        }
        $search = $request->query('search') ?? $request->query('q') ?? '';
        $search = trim($search);
        if ($search !== '') {
            $like = '%' . $search . '%';
            $query->where(function ($q) use ($like) {
                $q->where('order_number', 'like', $like)
                    ->orWhere('customer_name', 'like', $like)
                    ->orWhere('customer_phone', 'like', $like);
            });
        }
        if ($request->filled('date_from')) {
            $query->where('created_at', '>=', $request->query('date_from'));
        }
        if ($request->filled('date_to')) {
            $end = $request->query('date_to');
            if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $end)) {
                $end .= ' 23:59:59';
            }
            $query->where('created_at', '<=', $end);
        }

        $counts = $query->select('status', DB::raw('count(*) as cnt'))->groupBy('status')->pluck('cnt', 'status');

        $statusKeys = ['new', 'in_progress', 'picking', 'completed', 'cancelled', 'returned'];
        $stats = array_fill_keys($statusKeys, 0);
        foreach ($counts as $status => $cnt) {
            if (isset($stats[$status])) {
                $stats[$status] = (int) $cnt;
            }
        }
        return response()->json($stats);
    });
    
    // Custom Payment Methods CRUD routes (must be before dynamic routes)
    Route::post('/custom_payment_methods', function (Request $request) {
        return app(App\Http\Controllers\DynamicQueryController::class)->store($request, 'custom_payment_methods');
    });
    Route::patch('/custom_payment_methods/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->update($request, 'custom_payment_methods', $id);
    });
    Route::delete('/custom_payment_methods/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->destroy($request, 'custom_payment_methods', $id);
    });
    
    // Price Access Permissions CRUD routes (must be before dynamic routes)
    Route::get('/price_access_permissions', function (Request $request) {
        return app(App\Http\Controllers\DynamicQueryController::class)->index($request, 'price_access_permissions');
    });
    Route::post('/price_access_permissions', function (Request $request) {
        $storeId = $request->input('store_id');
        $profileId = $request->input('profile_id');
        if (!$storeId || !$profileId) {
            return response()->json(['message' => 'store_id and profile_id are required'], 400);
        }
        $existing = DB::table('price_access_permissions')
            ->where('store_id', $storeId)
            ->where('profile_id', $profileId)
            ->first();
        if ($existing) {
            return response()->json([(array) $existing]);
        }
        $id = DB::table('price_access_permissions')->insertGetId([
            'store_id' => $storeId,
            'profile_id' => $profileId,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $row = DB::table('price_access_permissions')->find($id);
        return response()->json([(array) $row]);
    });
    Route::delete('/price_access_permissions/{id}', function (Request $request, $id) {
        return app(App\Http\Controllers\DynamicQueryController::class)->destroy($request, 'price_access_permissions', $id);
    });
    
    // Dynamic CRUD API (excluding public routes and special routes above)
    Route::get('/{table}', [App\Http\Controllers\DynamicQueryController::class, 'index'])->where('table', '^(?!stores|categories|brands|products|product_variants|product_images|custom_payment_methods|price_access_permissions|upload|rpc|functions$).*');
    Route::post('/{table}', [App\Http\Controllers\DynamicQueryController::class, 'store'])->where('table', '^(?!stores|categories|brands|products|product_variants|product_images|custom_payment_methods|price_access_permissions|upload|rpc|functions$).*');
    Route::patch('/{table}/{id}', [App\Http\Controllers\DynamicQueryController::class, 'update'])->where('table', '^(?!stores|categories|brands|products|product_variants|product_images|custom_payment_methods|price_access_permissions|upload|rpc|functions$).*');
    Route::patch('/{table}', [App\Http\Controllers\DynamicQueryController::class, 'updateMany'])->where('table', '^(?!stores|categories|brands|products|product_variants|product_images|custom_payment_methods|price_access_permissions|upload|rpc|functions$).*');
    Route::delete('/{table}/{id}', [App\Http\Controllers\DynamicQueryController::class, 'destroy'])->where('table', '^(?!stores|categories|brands|products|product_variants|product_images|custom_payment_methods|price_access_permissions|upload|rpc|functions$).*');
    Route::delete('/{table}', [App\Http\Controllers\DynamicQueryController::class, 'destroyMany'])->where('table', '^(?!stores|categories|brands|products|product_variants|product_images|custom_payment_methods|price_access_permissions|upload|rpc|functions$).*');
});

// Public function routes (send-telegram-notification; store-data-api and public-invoice moved above protected group)
Route::post('/functions/send-telegram-notification', [App\Http\Controllers\FunctionsController::class, 'sendTelegramNotification']);

