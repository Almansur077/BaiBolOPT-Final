<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\Profile;
use App\Models\Store;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Tymon\JWTAuth\Facades\JWTAuth;
use Tymon\JWTAuth\Exceptions\JWTException;

class AuthController extends Controller
{
    public function signup(Request $request)
    {
        $ip = $request->ip() ?: '0.0.0.0';
        $blockKey = 'signup_blocked_' . $ip;
        $attemptsKey = 'signup_attempts_' . $ip;
        $maxAttempts = 5;
        $blockMinutes = 5;
        $blockSeconds = $blockMinutes * 60;

        // Проверка блокировки: после 5 неудачных попыток — блок на 5 минут
        $blockedUntil = Cache::get($blockKey);
        if ($blockedUntil !== null && time() < (int) $blockedUntil) {
            $retryAfter = (int) $blockedUntil - time();
            return response()->json([
                'error' => 'Too many attempts',
                'retry_after' => $retryAfter > 0 ? $retryAfter : $blockSeconds,
            ], 429)->header('Retry-After', (string) ($retryAfter > 0 ? $retryAfter : $blockSeconds));
        }
        if ($blockedUntil !== null) {
            Cache::forget($blockKey);
        }

        // Honeypot: скрытое поле не должно быть заполнено (боты его заполняют)
        $honeypot = trim((string) ($request->input('website') ?? ''));
        if ($honeypot !== '') {
            return response()->json(['error' => 'Invalid request'], 400);
        }

        $validator = Validator::make($request->all(), [
            'password' => 'required|min:6',
            'full_name' => 'required|string',
            'phone' => 'required|string',
            'store_id' => 'nullable|integer|exists:stores,id',
            'city' => 'nullable|string',
        ]);

        if ($validator->fails()) {
            $attempts = $this->incrementFailedAttempts($attemptsKey, $blockKey, $maxAttempts, $blockSeconds);
            if ($attempts >= $maxAttempts) {
                return response()->json([
                    'error' => 'Too many attempts',
                    'retry_after' => $blockSeconds,
                ], 429)->header('Retry-After', (string) $blockSeconds);
            }
            return response()->json(['error' => $validator->errors()->first()], 400);
        }

        // Нормализуем телефон перед проверкой и созданием
        $normalizedPhone = $this->normalizePhone($request->phone);
        
        $existingProfile = Profile::where('phone', $normalizedPhone)
            ->orWhere('phone', $request->phone)
            ->first();
        if ($existingProfile) {
            $attempts = $this->incrementFailedAttempts($attemptsKey, $blockKey, $maxAttempts, $blockSeconds);
            if ($attempts >= $maxAttempts) {
                return response()->json([
                    'error' => 'Too many attempts',
                    'retry_after' => $blockSeconds,
                ], 429)->header('Retry-After', (string) $blockSeconds);
            }
            return response()->json(['error' => 'User already exists'], 400);
        }

        // Если store_id не передан, находим первый магазин
        $storeId = $request->store_id ? (int)$request->store_id : null;
        if (!$storeId) {
            $firstStore = Store::orderBy('id')->first();
            if ($firstStore) {
                $storeId = $firstStore->id;
            }
        }

        $profile = Profile::create([
            'email' => null, // Email не требуется
            'password' => Hash::make($request->password),
            'full_name' => $request->full_name,
            'phone' => $normalizedPhone, // Сохраняем нормализованный телефон
            'store_id' => $storeId ? (int)$storeId : null,
            'city' => $request->city,
            'role' => 'customer',
        ]);

        // Успешная регистрация — сбрасываем счётчик и блокировку
        Cache::forget($attemptsKey);
        Cache::forget($blockKey);

        $token = JWTAuth::fromUser($profile);

        return response()->json([
            'user' => [
                'id' => $profile->id,
                'email' => $profile->email,
                'full_name' => $profile->full_name,
                'phone' => $profile->phone,
                'store_id' => $profile->store_id,
                'city' => $profile->city,
                'role' => $profile->role,
            ],
            'session' => [
                'access_token' => $token,
            ],
        ]);
    }

    public function login(Request $request)
    {
        $ip = $request->ip() ?: '0.0.0.0';
        $blockKey = 'login_blocked_' . $ip;
        $attemptsKey = 'login_attempts_' . $ip;
        $maxAttempts = 5;
        $blockMinutes = 5;
        $blockSeconds = $blockMinutes * 60;

        // Проверка блокировки: после 5 неудачных попыток — блок на 5 минут
        $blockedUntil = Cache::get($blockKey);
        if ($blockedUntil !== null && time() < (int) $blockedUntil) {
            $retryAfter = (int) $blockedUntil - time();
            return response()->json([
                'error' => 'Too many attempts',
                'retry_after' => $retryAfter > 0 ? $retryAfter : $blockSeconds,
            ], 429)->header('Retry-After', (string) ($retryAfter > 0 ? $retryAfter : $blockSeconds));
        }
        if ($blockedUntil !== null) {
            Cache::forget($blockKey);
        }

        // Honeypot: скрытое поле не должно быть заполнено (боты его заполняют)
        $honeypot = trim((string) ($request->input('website') ?? ''));
        if ($honeypot !== '') {
            return response()->json(['error' => 'Invalid request'], 400);
        }

        $validator = Validator::make($request->all(), [
            'phone' => 'required|string',
            'password' => 'required',
        ]);

        if ($validator->fails()) {
            return response()->json(['error' => 'Phone and password are required'], 400);
        }

        // Нормализуем телефон: убираем все символы кроме цифр и плюса, затем добавляем +7 если нужно
        $normalizedPhone = $this->normalizePhone($request->phone);
        
        // Ищем пользователя по нормализованному телефону или по оригинальному
        // Приоритет отдаем пользователям с ролями seller/owner, затем manager, затем остальным
        $profile = Profile::where(function($query) use ($normalizedPhone, $request) {
                $query->where('phone', $normalizedPhone)
                      ->orWhere('phone', $request->phone);
            })
            ->orderByRaw("CASE 
                WHEN role IN ('seller', 'owner') THEN 1 
                WHEN role = 'manager' THEN 2 
                ELSE 3 
            END")
            ->first();

        if (!$profile) {
            $attempts = $this->incrementFailedAttempts($attemptsKey, $blockKey, $maxAttempts, $blockSeconds);
            if ($attempts >= $maxAttempts) {
                return response()->json([
                    'error' => 'Too many attempts',
                    'retry_after' => $blockSeconds,
                ], 429)->header('Retry-After', (string) $blockSeconds);
            }
            return response()->json(['error' => 'Invalid credentials', 'message' => 'User not found with phone: ' . $normalizedPhone], 401);
        }

        if (!Hash::check($request->password, $profile->password)) {
            $attempts = $this->incrementFailedAttempts($attemptsKey, $blockKey, $maxAttempts, $blockSeconds);
            if ($attempts >= $maxAttempts) {
                return response()->json([
                    'error' => 'Too many attempts',
                    'retry_after' => $blockSeconds,
                ], 429)->header('Retry-After', (string) $blockSeconds);
            }
            return response()->json(['error' => 'Invalid credentials', 'message' => 'Password is incorrect'], 401);
        }

        // Успешный вход — сбрасываем счётчик и блокировку
        Cache::forget($attemptsKey);
        Cache::forget($blockKey);

        if ($profile->is_blocked && $profile->role !== 'customer') {
            return response()->json([
                'error' => 'Ваш аккаунт заблокирован. Пожалуйста, обратитесь к владельцу магазина.',
            ], 403);
        }

        try {
            $token = JWTAuth::fromUser($profile);
        } catch (JWTException $e) {
            return response()->json(['error' => 'Could not create token'], 500);
        }

        return response()->json([
            'user' => [
                'id' => $profile->id,
                'email' => $profile->email,
                'full_name' => $profile->full_name,
                'phone' => $profile->phone,
                'store_id' => $profile->store_id,
                'role' => $profile->role,
                'is_blocked' => $profile->is_blocked,
            ],
            'session' => [
                'access_token' => $token,
            ],
        ]);
    }

    public function user(Request $request)
    {
        $user = auth()->user();
        if ($user->is_blocked && $user->role !== 'customer') {
            return response()->json(['error' => 'Account blocked'], 401);
        }
        // Store в одном ответе — фронт не делает отдельный запрос stores?id.eq=...
        $store = null;
        if ($user->store_id) {
            $store = Store::find($user->store_id);
        } elseif ($user->role === 'customer' && $user->phone) {
            // Покупатель без store_id: определяем магазин по последнему заказу (для отображения лояльности и настроек)
            $lastOrder = Order::where('customer_phone', $user->phone)
                ->orderBy('created_at', 'desc')
                ->first();
            if ($lastOrder && $lastOrder->store_id) {
                $store = Store::find($lastOrder->store_id);
            }
        }
        return response()->json([
            'user' => $user,
            'profile' => $user,
            'store' => $store ? $store->toArray() : null,
        ]);
    }

    public function logout(Request $request)
    {
        try {
            JWTAuth::invalidate(JWTAuth::getToken());
            return response()->json(['message' => 'Logged out']);
        } catch (JWTException $e) {
            return response()->json(['message' => 'Logged out']);
        }
    }

    /**
     * Увеличивает счётчик неудачных попыток по IP.
     * При достижении maxAttempts выставляет блокировку на blockSeconds.
     * Возвращает текущее количество попыток после увеличения.
     */
    private function incrementFailedAttempts(string $attemptsKey, string $blockKey, int $maxAttempts, int $blockSeconds): int
    {
        $attempts = (int) Cache::get($attemptsKey, 0) + 1;
        Cache::put($attemptsKey, $attempts, now()->addMinutes(10));

        if ($attempts >= $maxAttempts) {
            Cache::put($blockKey, (string) (time() + $blockSeconds), now()->addSeconds($blockSeconds + 60));
            Cache::forget($attemptsKey);
        }

        return $attempts;
    }

    /**
     * Нормализует номер телефона для поиска в базе данных
     * Убирает все символы кроме цифр и плюса, приводит к формату +7XXXXXXXXXX
     */
    private function normalizePhone($phone)
    {
        // Убираем все символы кроме цифр и плюса
        $cleaned = preg_replace('/[^0-9+]/', '', $phone);
        
        // Если телефон начинается с 7 или 8 без плюса, добавляем +
        if (preg_match('/^[78]\d{10}$/', $cleaned)) {
            $cleaned = '+' . $cleaned;
        }
        
        // Если телефон начинается с +7, оставляем как есть
        // Если начинается с +8, заменяем на +7
        if (preg_match('/^\+8/', $cleaned)) {
            $cleaned = '+7' . substr($cleaned, 2);
        }
        
        return $cleaned;
    }
}

