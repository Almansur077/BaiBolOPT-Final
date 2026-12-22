<?php

namespace App\Http\Controllers;

use App\Models\Profile;
use App\Models\Store;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Hash;

class FunctionsController extends Controller
{
    public function createEmployee(Request $request)
    {
        $user = auth()->user();

        if (!in_array($user->role, ['seller', 'manager', 'owner'])) {
            return response()->json(['success' => false, 'message' => 'Insufficient permissions'], 403);
        }

        $request->validate([
            'phone' => 'required|string',
            'password' => 'required|string|min:6',
            'full_name' => 'required|string',
            'role' => 'required|string|in:seller,manager,picker,customer',
            'store_id' => 'required|exists:stores,id',
        ]);

        $phone = preg_replace('/[^0-9+]/', '', $request->phone);
        $email = $phone . '@phone.local';

        $existingProfile = Profile::where('phone', $phone)->first();
        if ($existingProfile) {
            return response()->json([
                'success' => false,
                'message' => "Сотрудник с телефоном {$phone} уже существует"
            ], 400);
        }

        $profile = Profile::create([
            'email' => $email,
            'password' => Hash::make($request->password),
            'full_name' => $request->full_name,
            'phone' => $phone,
            'store_id' => $request->store_id,
            'city' => 'Алматы',
            'role' => $request->role,
        ]);

        return response()->json([
            'success' => true,
            'user' => [
                'id' => $profile->id,
                'phone' => $profile->phone,
                'full_name' => $profile->full_name,
                'role' => $profile->role,
            ],
            'message' => "Сотрудник {$request->full_name} успешно создан. Телефон для входа: {$phone}"
        ]);
    }

    public function resetCustomerPassword(Request $request)
    {
        $user = auth()->user();

        if (!in_array($user->role, ['seller', 'manager', 'owner'])) {
            return response()->json([
                'success' => false,
                'error' => 'Insufficient permissions. Only sellers and managers can reset passwords.'
            ], 403);
        }

        $request->validate([
            'customer_id' => 'required|exists:profiles,id',
            'new_password' => 'required|string|min:6',
        ]);

        $customer = Profile::find($request->customer_id);

        if ($customer->store_id !== $user->store_id) {
            return response()->json([
                'success' => false,
                'error' => 'Customer belongs to different store'
            ], 403);
        }

        $customer->password = Hash::make($request->new_password);
        $customer->save();

        return response()->json([
            'success' => true,
            'message' => 'Password reset successfully',
            'customer_name' => $customer->full_name
        ]);
    }

    /**
     * Смена пароля сотрудника (seller, manager, picker, owner).
     * Доступно: seller, manager, owner. Менять можно только сотрудников своего магазина (не клиентов).
     */
    public function resetEmployeePassword(Request $request)
    {
        $user = auth()->user();

        if (!in_array($user->role, ['seller', 'manager', 'owner'])) {
            return response()->json([
                'success' => false,
                'error' => 'Недостаточно прав. Сменить пароль сотрудника могут только продавец, менеджер или владелец.',
            ], 403);
        }

        $request->validate([
            'profile_id' => 'required|exists:profiles,id',
            'new_password' => 'required|string|min:6',
        ]);

        $employee = Profile::find($request->profile_id);

        if ($employee->store_id !== $user->store_id) {
            return response()->json([
                'success' => false,
                'error' => 'Сотрудник принадлежит другому магазину.',
            ], 403);
        }

        if ($employee->role === 'customer') {
            return response()->json([
                'success' => false,
                'error' => 'Для смены пароля клиента используйте раздел «База клиентов».',
            ], 400);
        }

        $employee->password = Hash::make($request->new_password);
        $employee->save();

        return response()->json([
            'success' => true,
            'message' => 'Пароль успешно изменён.',
            'employee_name' => $employee->full_name,
        ]);
    }

    public function sendTelegramNotification(Request $request)
    {
        $request->validate([
            'bot_token' => 'required|string',
            'chat_id' => 'required|string',
            'message' => 'required|string',
            'parse_mode' => 'nullable|string|in:HTML,Markdown',
        ]);

        try {
            // Валидация: проверяем, что Chat ID не является ID бота
            \Log::info('🔍 Validating Chat ID', [
                'chat_id' => $request->chat_id,
                'chat_id_type' => gettype($request->chat_id),
            ]);

            $getMeResponse = Http::get("https://api.telegram.org/bot{$request->bot_token}/getMe");
            $botInfo = $getMeResponse->json();

            \Log::info('🤖 Bot info from getMe', [
                'response_ok' => $getMeResponse->ok(),
                'bot_info_ok' => $botInfo['ok'] ?? false,
                'bot_id' => $botInfo['result']['id'] ?? null,
                'bot_username' => $botInfo['result']['username'] ?? null,
            ]);

            if ($getMeResponse->ok() && isset($botInfo['ok']) && $botInfo['ok'] && isset($botInfo['result']['id'])) {
                $botId = (string)$botInfo['result']['id'];
                $chatId = trim((string)$request->chat_id);
                
                \Log::info('🔍 Comparing IDs', [
                    'bot_id' => $botId,
                    'chat_id' => $chatId,
                    'are_equal' => $chatId === $botId,
                ]);

                if ($chatId === $botId) {
                    \Log::error('❌ Chat ID matches bot ID - validation failed');
                    return response()->json([
                        'success' => false,
                        'error' => 'Ошибка: Chat ID не может быть ID бота. Боты не могут отправлять сообщения другим ботам. Укажите ваш личный Chat ID (ID пользователя), полученный через @userinfobot',
                        'telegram_error' => [
                            'ok' => false,
                            'error_code' => 403,
                            'description' => 'Forbidden: bots can\'t send messages to bots'
                        ]
                    ], 403);
                }
            } else {
                \Log::warning('⚠️ Could not get bot info, skipping validation');
            }

            $response = Http::post("https://api.telegram.org/bot{$request->bot_token}/sendMessage", [
                'chat_id' => $request->chat_id,
                'text' => $request->message,
                'parse_mode' => $request->parse_mode ?? 'HTML',
            ]);

            $data = $response->json();

            \Log::info('📥 Telegram API response', [
                'response_ok' => $response->ok(),
                'data_ok' => $data['ok'] ?? false,
                'error_code' => $data['error_code'] ?? null,
                'description' => $data['description'] ?? null,
            ]);

            if (!$response->ok() || !($data['ok'] ?? false)) {
                $errorDescription = $data['description'] ?? 'Failed to send Telegram message';
                
                \Log::error('❌ Telegram API error', [
                    'status' => $response->status(),
                    'error_code' => $data['error_code'] ?? null,
                    'description' => $errorDescription,
                    'chat_id' => $request->chat_id,
                ]);
                
                // Переводим и улучшаем сообщения об ошибках
                $translatedError = $this->translateTelegramError($errorDescription, $data['error_code'] ?? null);

                return response()->json([
                    'success' => false,
                    'error' => $translatedError,
                    'telegram_error' => $data
                ], $response->status());
            }

            return response()->json([
                'success' => true,
                'message' => 'Notification sent successfully',
                'telegram_response' => $data
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'error' => 'Ошибка подключения к Telegram API: ' . $e->getMessage()
            ], 500);
        }
    }

    /**
     * Отправка уведомления о новом заказе в Telegram с бэкенда.
     * Вызывается из createOrderPublic, т.к. на чекауте пользователь может быть гостем и не иметь доступа к telegram_bots.
     */
    public function sendNewOrderNotificationBackend(string $storeId, string $orderNumber, string $customerName, float $totalAmount, array $items, string $currency = 'KZT'): void
    {
        $storeIdInt = (int) $storeId;
        \Log::info('Telegram new order notification: sendNewOrderNotificationBackend called', [
            'store_id' => $storeId,
            'store_id_int' => $storeIdInt,
            'order_number' => $orderNumber,
        ]);

        try {
            $storeBot = DB::table('telegram_bots')
                ->where('store_id', $storeIdInt)
                ->where('is_store_bot', true)
                ->where('is_active', true)
                ->first();

            if (!$storeBot || empty($storeBot->bot_token)) {
                \Log::warning('Telegram new order notification skipped: no active store bot or token', [
                    'store_id' => $storeIdInt,
                    'order_number' => $orderNumber,
                ]);
                return;
            }

            $settings = is_string($storeBot->notification_settings ?? null)
                ? json_decode($storeBot->notification_settings, true) ?? []
                : (array) ($storeBot->notification_settings ?? []);

            if (isset($settings['new_order']) && $settings['new_order'] === false) {
                \Log::info('Telegram new order notification disabled for store bot', ['store_id' => $storeIdInt, 'order_number' => $orderNumber]);
                return;
            }

            $currencyLabel = $currency === 'RUB' ? '₽' : '₸';
            $amountStr = number_format((float) $totalAmount, 0, '.', ' ') . ' ' . $currencyLabel;
            $itemsList = implode("\n", array_map(function ($item) {
                $name = $item['product_name'] ?? $item['name'] ?? '';
                $qty = (int) ($item['quantity'] ?? 0);
                return '• ' . $name . ' - ' . $qty . ' шт';
            }, $items));
            $message = "🛍 <b>Новый заказ {$orderNumber}</b>\n\n👤 Клиент: {$customerName}\n💰 Сумма: {$amountStr}\n\n📦 Товары:\n{$itemsList}";

            $recipients = [['chat_id' => $storeBot->chat_id, 'bot_token' => $storeBot->bot_token]];

            $staffBots = DB::table('telegram_bots')
                ->where('store_id', $storeIdInt)
                ->where('is_active', true)
                ->where('is_store_bot', false)
                ->get();

            foreach ($staffBots as $bot) {
                $botSettings = is_string($bot->notification_settings ?? null) ? json_decode($bot->notification_settings, true) ?? [] : (array) ($bot->notification_settings ?? []);
                if (isset($botSettings['new_order']) && $botSettings['new_order'] === false) {
                    continue;
                }
                $recipients[] = ['chat_id' => $bot->chat_id, 'bot_token' => $bot->bot_token];
            }

            $staffProfiles = DB::table('profiles')
                ->where('store_id', $storeIdInt)
                ->whereIn('role', ['owner', 'manager', 'staff', 'seller', 'picker'])
                ->where('telegram_notifications_enabled', true)
                ->whereNotNull('telegram_chat_id')
                ->where(function ($q) {
                    $q->whereNull('notify_new_order')->orWhere('notify_new_order', true);
                })
                ->get(['telegram_chat_id', 'full_name']);

            foreach ($staffProfiles as $p) {
                $recipients[] = ['chat_id' => $p->telegram_chat_id, 'bot_token' => $storeBot->bot_token];
            }

            foreach ($recipients as $r) {
                try {
                    $response = Http::post("https://api.telegram.org/bot{$r['bot_token']}/sendMessage", [
                        'chat_id' => $r['chat_id'],
                        'text' => $message,
                        'parse_mode' => 'HTML',
                    ]);
                    if (!$response->ok() || !($response->json('ok'))) {
                        $tgResponse = $response->json();
                        \Log::warning('Telegram new order notification send failed', [
                            'store_id' => $storeIdInt,
                            'order_number' => $orderNumber,
                            'chat_id' => $r['chat_id'],
                            'http_status' => $response->status(),
                            'telegram_ok' => $tgResponse['ok'] ?? null,
                            'telegram_error_code' => $tgResponse['error_code'] ?? null,
                            'telegram_description' => $tgResponse['description'] ?? null,
                            'response' => $tgResponse,
                        ]);
                    }
                } catch (\Throwable $e) {
                    \Log::warning('Telegram new order notification exception: ' . $e->getMessage(), [
                        'store_id' => $storeIdInt,
                        'chat_id' => $r['chat_id'],
                    ]);
                }
            }
        } catch (\Throwable $e) {
            \Log::error('sendNewOrderNotificationBackend failed: ' . $e->getMessage(), [
                'store_id' => $storeId,
                'store_id_int' => $storeIdInt,
                'order_number' => $orderNumber ?? null,
            ]);
        }
    }

    /**
     * Отправка уведомления о новом заказе в Telegram покупателю (личный кабинет, customer_chat_ids).
     * Вызывается из createOrderPublic (чекаут) и из RPC create_order_with_inventory (оффлайн заказ менеджером/продавцом).
     */
    public function sendNewOrderNotificationToCustomer(
        string $storeId,
        ?string $customerId,
        string $orderNumber,
        string $customerName,
        float $totalAmount,
        array $items,
        string $currency = 'KZT'
    ): void {
        if (!$customerId || $customerId === '') {
            return;
        }

        $storeIdInt = (int) $storeId;
        try {
            $customerChat = DB::table('customer_chat_ids')
                ->where('store_id', $storeIdInt)
                ->where('user_id', $customerId)
                ->where('is_active', true)
                ->first();

            if (!$customerChat || empty($customerChat->chat_id)) {
                \Log::info('Telegram customer order notification skipped: no active customer_chat_ids', [
                    'store_id' => $storeIdInt,
                    'customer_id' => $customerId,
                    'order_number' => $orderNumber,
                ]);
                return;
            }

            $settings = is_string($customerChat->notification_settings ?? null)
                ? json_decode($customerChat->notification_settings, true) ?? []
                : (array) ($customerChat->notification_settings ?? []);

            if (isset($settings['order_created']) && $settings['order_created'] === false) {
                \Log::info('Telegram customer order notification disabled in settings', [
                    'store_id' => $storeIdInt,
                    'customer_id' => $customerId,
                    'order_number' => $orderNumber,
                ]);
                return;
            }

            $storeBot = DB::table('telegram_bots')
                ->where('store_id', $storeIdInt)
                ->where('is_store_bot', true)
                ->where('is_active', true)
                ->first();

            if (!$storeBot || empty($storeBot->bot_token)) {
                \Log::warning('Telegram customer order notification skipped: no active store bot', [
                    'store_id' => $storeIdInt,
                    'order_number' => $orderNumber,
                ]);
                return;
            }

            $currencyLabel = $currency === 'RUB' ? '₽' : '₸';
            $amountStr = number_format((float) $totalAmount, 0, '.', ' ') . ' ' . $currencyLabel;
            $itemsList = implode("\n", array_map(function ($item) {
                $name = $item['product_name'] ?? $item['name'] ?? '';
                $qty = (int) ($item['quantity'] ?? 0);
                return '• ' . $name . ' - ' . $qty . ' шт';
            }, $items));
            $message = "🛍 <b>Ваш заказ {$orderNumber} создан</b>\n\n💰 Сумма: {$amountStr}\n\n📦 Товары:\n{$itemsList}";

            $response = Http::post("https://api.telegram.org/bot{$storeBot->bot_token}/sendMessage", [
                'chat_id' => $customerChat->chat_id,
                'text' => $message,
                'parse_mode' => 'HTML',
            ]);

            if (!$response->ok() || !($response->json('ok'))) {
                $tgResponse = $response->json();
                \Log::warning('Telegram customer order notification send failed', [
                    'store_id' => $storeIdInt,
                    'order_number' => $orderNumber,
                    'chat_id' => $customerChat->chat_id,
                    'telegram_description' => $tgResponse['description'] ?? null,
                ]);
            } else {
                \Log::info('Telegram customer order notification sent', [
                    'store_id' => $storeIdInt,
                    'order_number' => $orderNumber,
                    'customer_id' => $customerId,
                ]);
            }
        } catch (\Throwable $e) {
            \Log::error('sendNewOrderNotificationToCustomer failed: ' . $e->getMessage(), [
                'store_id' => $storeId,
                'customer_id' => $customerId,
                'order_number' => $orderNumber ?? null,
            ]);
        }
    }

    /**
     * Отправка уведомления об изменении статуса заказа в Telegram.
     * Вызывается с фронта при смене статуса (staff получатели — через бэкенд, без RLS).
     */
    public function sendOrderStatusChangeNotification(Request $request)
    {
        $user = auth()->user();
        if (!$user || !$user->store_id) {
            return response()->json(['success' => false, 'error' => 'Необходима авторизация и привязка к магазину'], 403);
        }

        $request->validate([
            'order_id' => 'required|exists:orders,id',
            'order_number' => 'required|string',
            'new_status' => 'required|string',
            'customer_name' => 'nullable|string',
            'customer_phone' => 'nullable|string',
            'delivery_method' => 'nullable|string',
            'delivery_info' => 'nullable|string',
        ]);

        $order = DB::table('orders')->where('id', $request->order_id)->first();
        if (!$order || (string) $order->store_id !== (string) $user->store_id) {
            return response()->json(['success' => false, 'error' => 'Заказ не найден или доступ запрещён'], 403);
        }

        $storeIdInt = (int) $user->store_id;
        $orderNumber = $request->order_number;
        $newStatus = $request->new_status;
        $customerName = $request->customer_name ?? '';
        $customerPhone = $request->customer_phone ?? '';
        $deliveryMethod = $request->delivery_method ?? '';
        $deliveryInfo = $request->delivery_info ?? '';

        $message = $this->formatOrderStatusMessage($orderNumber, $newStatus, $customerName, $customerPhone, $deliveryMethod, $deliveryInfo);

        try {
            $storeBot = DB::table('telegram_bots')
                ->where('store_id', $storeIdInt)
                ->where('is_store_bot', true)
                ->where('is_active', true)
                ->first();

            if (!$storeBot || empty($storeBot->bot_token)) {
                \Log::info('Telegram order status notification skipped: no active store bot', ['store_id' => $storeIdInt, 'order_number' => $orderNumber]);
                return response()->json(['success' => true, 'message' => 'Store bot not configured']);
            }

            $settings = is_string($storeBot->notification_settings ?? null)
                ? json_decode($storeBot->notification_settings, true) ?? []
                : (array) ($storeBot->notification_settings ?? []);

            $orderStatusEnabled = ($settings['order_status_change'] ?? $settings['order_status'] ?? true) !== false;
            if (!$orderStatusEnabled) {
                \Log::info('Telegram order status notification disabled for store bot', ['store_id' => $storeIdInt, 'order_number' => $orderNumber]);
                return response()->json(['success' => true]);
            }

            $recipients = [['chat_id' => $storeBot->chat_id, 'bot_token' => $storeBot->bot_token]];

            $staffBots = DB::table('telegram_bots')
                ->where('store_id', $storeIdInt)
                ->where('is_active', true)
                ->where('is_store_bot', false)
                ->get();

            foreach ($staffBots as $bot) {
                $botSettings = is_string($bot->notification_settings ?? null) ? json_decode($bot->notification_settings, true) ?? [] : (array) ($bot->notification_settings ?? []);
                $enabled = ($botSettings['order_status_change'] ?? $botSettings['order_status'] ?? true) !== false;
                if (!$enabled) {
                    continue;
                }
                $recipients[] = ['chat_id' => $bot->chat_id, 'bot_token' => $bot->bot_token];
            }

            $staffQuery = DB::table('profiles')
                ->where('store_id', $storeIdInt)
                ->whereIn('role', ['owner', 'manager', 'staff', 'seller', 'picker'])
                ->where('telegram_notifications_enabled', true)
                ->whereNotNull('telegram_chat_id')
                ->where(function ($q) {
                    $q->whereNull('notify_order_status_change')->orWhere('notify_order_status_change', true);
                });

            $staffProfiles = $staffQuery->get(['telegram_chat_id', 'full_name', 'role']);

            foreach ($staffProfiles as $p) {
                if ($p->role === 'picker' && $newStatus !== 'picking') {
                    continue;
                }
                $recipients[] = ['chat_id' => $p->telegram_chat_id, 'bot_token' => $storeBot->bot_token];
            }

            // Покупатель: уведомление в Telegram, если подключён (customer_chat_ids)
            $customerId = $order->customer_id ?? null;
            if ($customerId) {
                $customerChat = DB::table('customer_chat_ids')
                    ->where('store_id', $storeIdInt)
                    ->where('user_id', $customerId)
                    ->where('is_active', true)
                    ->first();
                if ($customerChat && !empty($customerChat->chat_id)) {
                    $custSettings = is_string($customerChat->notification_settings ?? null)
                        ? json_decode($customerChat->notification_settings, true) ?? []
                        : (array) ($customerChat->notification_settings ?? []);
                    $statusEnabled = ($custSettings['order_status_change'] ?? true) !== false;
                    $completedEnabled = ($custSettings['order_completed'] ?? true) !== false;
                    if ($newStatus === 'completed' || $newStatus === 'delivered') {
                        if (!$completedEnabled) {
                            $statusEnabled = false;
                        }
                    } elseif (!$statusEnabled) {
                        $statusEnabled = false;
                    }
                    if ($statusEnabled) {
                        $recipients[] = ['chat_id' => $customerChat->chat_id, 'bot_token' => $storeBot->bot_token];
                    }
                }
            }

            foreach ($recipients as $r) {
                try {
                    $response = Http::post("https://api.telegram.org/bot{$r['bot_token']}/sendMessage", [
                        'chat_id' => $r['chat_id'],
                        'text' => $message,
                        'parse_mode' => 'HTML',
                    ]);
                    if (!$response->ok() || !($response->json('ok'))) {
                        $tgResponse = $response->json();
                        \Log::warning('Telegram order status notification send failed', [
                            'store_id' => $storeIdInt,
                            'order_number' => $orderNumber,
                            'chat_id' => $r['chat_id'],
                            'telegram_description' => $tgResponse['description'] ?? null,
                        ]);
                    }
                } catch (\Throwable $e) {
                    \Log::warning('Telegram order status notification exception: ' . $e->getMessage(), [
                        'store_id' => $storeIdInt,
                        'chat_id' => $r['chat_id'],
                    ]);
                }
            }

            return response()->json(['success' => true]);
        } catch (\Throwable $e) {
            \Log::error('sendOrderStatusChangeNotification failed: ' . $e->getMessage(), [
                'order_id' => $request->order_id,
                'order_number' => $orderNumber ?? null,
            ]);
            return response()->json(['success' => false, 'error' => $e->getMessage()], 500);
        }
    }

    private function formatOrderStatusMessage(string $orderNumber, string $status, string $customerName, string $customerPhone, string $deliveryMethod, string $deliveryInfo): string
    {
        $statusLabels = [
            'new' => '🆕 Новый',
            'awaiting_payment' => '⏳ Ожидает оплату',
            'in_debt' => '💳 В долг',
            'in_progress' => '⚙️ В работе',
            'picking' => '📦 Сборка',
            'completed' => '✅ Готово',
            'delivered' => '✅ Доставлено',
            'cancelled' => '❌ Отменён',
        ];
        $statusLabel = $statusLabels[$status] ?? $status;

        $customerInfo = '';
        if ($customerName !== '') {
            $customerInfo = "\n👤 Клиент: {$customerName}";
            if ($customerPhone !== '') {
                $customerInfo .= "\n📞 Телефон: {$customerPhone}";
            }
        }

        $message = "📋 <b>Изменение статуса заказа</b>\n\n🔢 Заказ: {$orderNumber}{$customerInfo}\n📊 Новый статус: {$statusLabel}";

        if ($status === 'completed' && $deliveryMethod === 'cargo' && $deliveryInfo !== '') {
            $message .= "\n\n🚚 <b>Информация о грузоперевозке:</b>\n{$deliveryInfo}";
        }

        return $message;
    }

    /**
     * Отправка уведомления о получении оплаты в Telegram.
     * Вызывается с фронта при добавлении оплаты (staff получатели — через бэкенд, без RLS).
     */
    public function sendPaymentReceivedNotification(Request $request)
    {
        $user = auth()->user();
        if (!$user || !$user->store_id) {
            return response()->json(['success' => false, 'error' => 'Необходима авторизация и привязка к магазину'], 403);
        }

        $request->validate([
            'order_id' => 'required|exists:orders,id',
            'order_number' => 'required|string',
            'amount' => 'required|numeric|min:0',
            'payment_type' => 'required|string',
            'customer_name' => 'nullable|string',
            'customer_phone' => 'nullable|string',
            'currency' => 'nullable|string',
        ]);

        $order = DB::table('orders')->where('id', $request->order_id)->first();
        if (!$order || (string) $order->store_id !== (string) $user->store_id) {
            return response()->json(['success' => false, 'error' => 'Заказ не найден или доступ запрещён'], 403);
        }

        $storeIdInt = (int) $user->store_id;
        $message = $this->formatPaymentMessage(
            $request->order_number,
            (float) $request->amount,
            $request->payment_type,
            $request->customer_name ?? '',
            $request->customer_phone ?? '',
            $request->currency ?? 'KZT'
        );

        try {
            $storeBot = DB::table('telegram_bots')
                ->where('store_id', $storeIdInt)
                ->where('is_store_bot', true)
                ->where('is_active', true)
                ->first();

            if (!$storeBot || empty($storeBot->bot_token)) {
                \Log::info('Telegram payment notification skipped: no active store bot', ['store_id' => $storeIdInt, 'order_number' => $request->order_number]);
                return response()->json(['success' => true, 'message' => 'Store bot not configured']);
            }

            $settings = is_string($storeBot->notification_settings ?? null)
                ? json_decode($storeBot->notification_settings, true) ?? []
                : (array) ($storeBot->notification_settings ?? []);

            $paymentEnabled = ($settings['payment_received'] ?? $settings['payment'] ?? true) !== false;
            if (!$paymentEnabled) {
                \Log::info('Telegram payment notification disabled for store bot', ['store_id' => $storeIdInt, 'order_number' => $request->order_number]);
                return response()->json(['success' => true]);
            }

            $recipients = [['chat_id' => $storeBot->chat_id, 'bot_token' => $storeBot->bot_token]];

            $staffBots = DB::table('telegram_bots')
                ->where('store_id', $storeIdInt)
                ->where('is_active', true)
                ->where('is_store_bot', false)
                ->get();

            foreach ($staffBots as $bot) {
                $botSettings = is_string($bot->notification_settings ?? null) ? json_decode($bot->notification_settings, true) ?? [] : (array) ($bot->notification_settings ?? []);
                $enabled = ($botSettings['payment_received'] ?? $botSettings['payment'] ?? true) !== false;
                if (!$enabled) {
                    continue;
                }
                $recipients[] = ['chat_id' => $bot->chat_id, 'bot_token' => $bot->bot_token];
            }

            $staffProfiles = DB::table('profiles')
                ->where('store_id', $storeIdInt)
                ->whereIn('role', ['owner', 'manager', 'staff', 'seller', 'picker'])
                ->where('telegram_notifications_enabled', true)
                ->whereNotNull('telegram_chat_id')
                ->where(function ($q) {
                    $q->whereNull('notify_payment_received')->orWhere('notify_payment_received', true);
                })
                ->get(['telegram_chat_id']);

            foreach ($staffProfiles as $p) {
                $recipients[] = ['chat_id' => $p->telegram_chat_id, 'bot_token' => $storeBot->bot_token];
            }

            // Покупатель: уведомление о получении оплаты, если подключён (customer_chat_ids)
            $customerId = $order->customer_id ?? null;
            if ($customerId) {
                $customerChat = DB::table('customer_chat_ids')
                    ->where('store_id', $storeIdInt)
                    ->where('user_id', $customerId)
                    ->where('is_active', true)
                    ->first();
                if ($customerChat && !empty($customerChat->chat_id)) {
                    $custSettings = is_string($customerChat->notification_settings ?? null)
                        ? json_decode($customerChat->notification_settings, true) ?? []
                        : (array) ($customerChat->notification_settings ?? []);
                    $paymentEnabled = ($custSettings['payment_received'] ?? true) !== false;
                    if ($paymentEnabled) {
                        $recipients[] = ['chat_id' => $customerChat->chat_id, 'bot_token' => $storeBot->bot_token];
                    }
                }
            }

            foreach ($recipients as $r) {
                try {
                    $response = Http::post("https://api.telegram.org/bot{$r['bot_token']}/sendMessage", [
                        'chat_id' => $r['chat_id'],
                        'text' => $message,
                        'parse_mode' => 'HTML',
                    ]);
                    if (!$response->ok() || !($response->json('ok'))) {
                        $tgResponse = $response->json();
                        \Log::warning('Telegram payment notification send failed', [
                            'store_id' => $storeIdInt,
                            'order_number' => $request->order_number,
                            'chat_id' => $r['chat_id'],
                            'telegram_description' => $tgResponse['description'] ?? null,
                        ]);
                    }
                } catch (\Throwable $e) {
                    \Log::warning('Telegram payment notification exception: ' . $e->getMessage(), [
                        'store_id' => $storeIdInt,
                        'chat_id' => $r['chat_id'],
                    ]);
                }
            }

            return response()->json(['success' => true]);
        } catch (\Throwable $e) {
            \Log::error('sendPaymentReceivedNotification failed: ' . $e->getMessage(), [
                'order_id' => $request->order_id,
                'order_number' => $request->order_number ?? null,
            ]);
            return response()->json(['success' => false, 'error' => $e->getMessage()], 500);
        }
    }

    private function formatPaymentMessage(string $orderNumber, float $amount, string $paymentType, string $customerName, string $customerPhone, string $currency): string
    {
        $paymentLabels = [
            'kaspi' => 'Kaspi',
            'cash' => 'Наличные',
            'transfer' => 'Перевод',
        ];
        $paymentLabel = $paymentLabels[$paymentType] ?? $paymentType;
        $currencyLabel = $currency === 'RUB' ? '₽' : '₸';
        $amountStr = number_format($amount, 0, '.', ' ') . ' ' . $currencyLabel;

        $customerInfo = '';
        if ($customerName !== '') {
            $customerInfo = "\n👤 Клиент: {$customerName}";
            if ($customerPhone !== '') {
                $customerInfo .= "\n📞 Телефон: {$customerPhone}";
            }
        }

        return "💰 <b>Получена оплата</b>\n\n🔢 Заказ: {$orderNumber}{$customerInfo}\n💳 Способ: {$paymentLabel}\n💵 Сумма: {$amountStr}";
    }

    /**
     * Отправка уведомления о низком остатке / товар закончился в Telegram.
     * Вызывается с фронта при изменении остатков (staff — через бэкенд, без RLS).
     */
    public function sendStockNotification(Request $request)
    {
        $user = auth()->user();
        if (!$user || !$user->store_id) {
            return response()->json(['success' => false, 'error' => 'Необходима авторизация и привязка к магазину'], 403);
        }

        $request->validate([
            'event_type' => 'required|string|in:low_stock,out_of_stock',
            'product_name' => 'required|string',
            'sku' => 'required|string',
            'current_stock' => 'nullable|integer|min:0',
            'min_stock' => 'nullable|integer|min:0',
        ]);

        $storeIdInt = (int) $user->store_id;
        return $this->sendStockNotificationBackend(
            $storeIdInt,
            $request->event_type,
            $request->product_name,
            $request->sku,
            (int) ($request->current_stock ?? 0),
            (int) ($request->min_stock ?? 0)
        );
    }

    /**
     * Отправка уведомления о низком остатке / товар закончился.
     * Вызывается из createOrderPublic (при создании заказа) и из HTTP sendStockNotification.
     */
    public function sendStockNotificationBackend(
        int $storeIdInt,
        string $eventType,
        string $productName,
        string $sku,
        int $currentStock,
        int $minStock
    ) {
        $message = $eventType === 'out_of_stock'
            ? $this->formatOutOfStockMessage($productName, $sku)
            : $this->formatLowStockMessage($productName, $sku, $currentStock, $minStock);

        try {
            $storeBot = DB::table('telegram_bots')
                ->where('store_id', $storeIdInt)
                ->where('is_store_bot', true)
                ->where('is_active', true)
                ->first();

            if (!$storeBot || empty($storeBot->bot_token)) {
                \Log::info('Telegram stock notification skipped: no active store bot', ['store_id' => $storeIdInt, 'event' => $eventType]);
                return response()->json(['success' => true, 'message' => 'Store bot not configured']);
            }

            $settings = is_string($storeBot->notification_settings ?? null)
                ? json_decode($storeBot->notification_settings, true) ?? []
                : (array) ($storeBot->notification_settings ?? []);

            $key = $eventType === 'out_of_stock' ? 'out_of_stock' : 'low_stock';
            // out_of_stock: если ключа нет, используем low_stock (совместимость со старыми настройками)
            $enabled = ($settings[$key] ?? $settings['low_stock'] ?? true) !== false;
            if (!$enabled) {
                \Log::info("Telegram {$key} notification disabled for store bot", ['store_id' => $storeIdInt]);
                return response()->json(['success' => true]);
            }

            $recipients = [['chat_id' => $storeBot->chat_id, 'bot_token' => $storeBot->bot_token]];

            $staffBots = DB::table('telegram_bots')
                ->where('store_id', $storeIdInt)
                ->where('is_active', true)
                ->where('is_store_bot', false)
                ->get();

            foreach ($staffBots as $bot) {
                $botSettings = is_string($bot->notification_settings ?? null) ? json_decode($bot->notification_settings, true) ?? [] : (array) ($bot->notification_settings ?? []);
                $botEnabled = ($botSettings[$key] ?? $botSettings['low_stock'] ?? true) !== false;
                if (!$botEnabled) {
                    continue;
                }
                $recipients[] = ['chat_id' => $bot->chat_id, 'bot_token' => $bot->bot_token];
            }

            $staffProfiles = DB::table('profiles')
                ->where('store_id', $storeIdInt)
                ->whereIn('role', ['owner', 'manager', 'staff', 'seller', 'picker'])
                ->where('telegram_notifications_enabled', true)
                ->whereNotNull('telegram_chat_id')
                ->where(function ($q) {
                    $q->whereNull('notify_low_stock')->orWhere('notify_low_stock', true);
                })
                ->get(['telegram_chat_id']);

            foreach ($staffProfiles as $p) {
                $recipients[] = ['chat_id' => $p->telegram_chat_id, 'bot_token' => $storeBot->bot_token];
            }

            foreach ($recipients as $r) {
                try {
                    $response = Http::post("https://api.telegram.org/bot{$r['bot_token']}/sendMessage", [
                        'chat_id' => $r['chat_id'],
                        'text' => $message,
                        'parse_mode' => 'HTML',
                    ]);
                    if (!$response->ok() || !($response->json('ok'))) {
                        $tgResponse = $response->json();
                        \Log::warning('Telegram stock notification send failed', [
                            'store_id' => $storeIdInt,
                            'event' => $eventType,
                            'chat_id' => $r['chat_id'],
                            'telegram_description' => $tgResponse['description'] ?? null,
                        ]);
                    }
                } catch (\Throwable $e) {
                    \Log::warning('Telegram stock notification exception: ' . $e->getMessage(), [
                        'store_id' => $storeIdInt,
                        'chat_id' => $r['chat_id'],
                    ]);
                }
            }

            return response()->json(['success' => true]);
        } catch (\Throwable $e) {
            \Log::error('sendStockNotification failed: ' . $e->getMessage(), ['event_type' => $eventType ?? null]);
            return response()->json(['success' => false, 'error' => $e->getMessage()], 500);
        }
    }

    private function formatLowStockMessage(string $productName, string $sku, int $currentStock, int $minStock): string
    {
        return "⚠️ <b>Низкий остаток товара</b>\n\n📦 Товар: " . htmlspecialchars($productName) . "\n🔖 Артикул: {$sku}\n📊 Остаток: {$currentStock} шт (мин: {$minStock} шт)";
    }

    private function formatOutOfStockMessage(string $productName, string $sku): string
    {
        return "🚫 <b>Товар закончился</b>\n\n📦 Товар: " . htmlspecialchars($productName) . "\n🔖 Артикул: {$sku}\n📊 Остаток: 0 шт";
    }

    /**
     * Отправка тестового уведомления о заказе в Telegram (тот же путь, что и реальные уведомления).
     * Вызывается из Настроек для проверки доставки без создания заказа.
     */
    public function sendTestOrderNotification(Request $request)
    {
        $user = auth()->user();
        if (!$user || !$user->store_id) {
            return response()->json(['success' => false, 'error' => 'Необходима авторизация и привязка к магазину'], 403);
        }

        $storeId = (string) $user->store_id;
        $orderNumber = 'ТЕСТ-' . date('His');
        $customerName = 'Тестовый клиент';
        $totalAmount = 1000.0;
        $items = [['product_name' => 'Тестовый товар', 'name' => 'Тестовый товар', 'quantity' => 1]];
        $currency = Store::find($user->store_id)->currency ?? 'KZT';

        $this->sendNewOrderNotificationBackend($storeId, $orderNumber, $customerName, $totalAmount, $items, $currency);

        return response()->json([
            'success' => true,
            'message' => 'Тестовое уведомление о заказе отправлено. Проверьте Telegram.',
        ]);
    }

    /**
     * Тест подключения Telegram-бота: проверка getMe + отправка тестового сообщения.
     * Вызывается с фронта, чтобы не делать запросы к api.telegram.org из браузера (CORS).
     */
    public function testTelegramBot(Request $request)
    {
        $request->validate([
            'bot_token' => 'required|string',
            'chat_id' => 'required|string',
        ]);

        try {
            $getMeResponse = Http::get("https://api.telegram.org/bot{$request->bot_token}/getMe");
            $botInfo = $getMeResponse->json();

            if ($getMeResponse->ok() && isset($botInfo['ok']) && $botInfo['ok'] && isset($botInfo['result']['id'])) {
                $botId = (string) $botInfo['result']['id'];
                $chatId = trim((string) $request->chat_id);
                if ($chatId === $botId) {
                    return response()->json([
                        'success' => false,
                        'error' => 'Ошибка: Chat ID не может быть ID бота. Боты не могут отправлять сообщения другим ботам. Укажите ваш личный Chat ID (ID пользователя), полученный через @userinfobot',
                    ], 400);
                }
            }

            $response = Http::post("https://api.telegram.org/bot{$request->bot_token}/sendMessage", [
                'chat_id' => $request->chat_id,
                'text' => "✅ Тест уведомлений успешен!\n\nВаш Telegram бот настроен правильно.",
                'parse_mode' => 'HTML',
            ]);

            $data = $response->json();

            if (!$response->ok() || !($data['ok'] ?? false)) {
                $errorDescription = $data['description'] ?? 'Ошибка отправки сообщения';
                $translatedError = $this->translateTelegramError($errorDescription, $data['error_code'] ?? null);
                return response()->json([
                    'success' => false,
                    'error' => $translatedError,
                ], $response->status());
            }

            return response()->json([
                'success' => true,
                'message' => 'Тестовое сообщение отправлено!',
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'error' => 'Ошибка подключения к боту: ' . $e->getMessage(),
            ], 500);
        }
    }

    private function translateTelegramError(string $errorDescription, ?int $errorCode = null): string
    {
        $errorLower = strtolower($errorDescription);

        if (strpos($errorLower, "bots can't send messages to bots") !== false || 
            strpos($errorLower, "forbidden: bots can't send messages to bots") !== false) {
            return 'Ошибка: Chat ID не может быть ID бота. Боты не могут отправлять сообщения другим ботам. Укажите ваш личный Chat ID (ID пользователя), полученный через @userinfobot';
        }

        if (strpos($errorLower, 'chat not found') !== false) {
            return 'Чат не найден. Проверьте правильность Chat ID. Убедитесь, что вы написали боту команду /start';
        }

        if (strpos($errorLower, 'unauthorized') !== false || $errorCode === 401) {
            return 'Неверный Bot Token. Проверьте правильность токена бота';
        }

        if (strpos($errorLower, 'bad request') !== false || $errorCode === 400) {
            return 'Неверный запрос. Проверьте правильность Bot Token и Chat ID';
        }

        // Обработка ошибки 403 - может быть несколько причин
        if (strpos($errorLower, 'forbidden') !== false || $errorCode === 403) {
            // Если это не ошибка про ботов, то скорее всего пользователь не написал боту
            if (strpos($errorLower, "bots can't send messages to bots") === false) {
                return 'Доступ запрещен. Убедитесь, что вы написали боту команду /start. Бот может отправлять сообщения только тем пользователям, которые начали с ним диалог.';
            }
            return 'Доступ запрещен. Убедитесь, что бот имеет права отправлять сообщения в указанный чат';
        }

        // Возвращаем оригинальное сообщение, если не нашли подходящий перевод
        return $errorDescription;
    }

    public function publishProductToTelegram(Request $request)
    {
        $user = auth()->user();

        $request->validate([
            'store_id' => 'required|exists:stores,id',
            'product_id' => 'required|exists:products,id',
            'options' => 'nullable|array',
        ]);

        if ($user->store_id !== $request->store_id || !in_array($user->role, ['seller', 'manager', 'owner'])) {
            return response()->json(['success' => false, 'error' => 'Insufficient permissions'], 403);
        }

        $channelSettings = DB::table('telegram_channel_settings')
            ->where('store_id', $request->store_id)
            ->where('is_active', true)
            ->first();

        if (!$channelSettings) {
            return response()->json([
                'success' => false,
                'error' => 'Channel not configured',
                'code' => 'CHANNEL_NOT_CONFIGURED'
            ], 400);
        }

        $product = DB::table('products')
            ->leftJoin('brands', 'products.brand_id', '=', 'brands.id')
            ->where('products.id', $request->product_id)
            ->where('products.store_id', $request->store_id)
            ->where('products.is_active', true)
            ->select('products.*', 'brands.name as brand_name')
            ->first();

        if (!$product) {
            return response()->json([
                'success' => false,
                'error' => 'Product not found or inactive',
                'code' => 'PRODUCT_NOT_FOUND'
            ], 404);
        }

        $variants = DB::table('product_variants')
            ->where('product_id', $request->product_id)
            ->orderBy('name')
            ->get();

        $settings = json_decode($channelSettings->template_settings, true) ?? [];
        $showPackaging = $request->input('options.show_packaging', $settings['show_packaging'] ?? true);
        $showVariants = $request->input('options.show_variants', $settings['show_variants'] ?? true);

        // Используем production URL по умолчанию, так как Telegram не поддерживает localhost ссылки
        $baseUrl = env('FRONTEND_URL', 'https://demo.baibol-opt.kz');
        $productLink = "{$baseUrl}/?product={$request->product_id}";

        $message = "📦 <b>{$product->name}</b>\n\n";
        if (!empty($product->brand_name)) {
            $message .= "🏷 Бренд: <b>" . htmlspecialchars($product->brand_name) . "</b>\n\n";
        }
        $message .= "Цена: " . number_format($product->price, 0, ',', ' ') . " ₸\n";

        if (($settings['show_stock'] ?? true) && $product->stock_quantity !== null) {
            $message .= "📊 Доступно: {$product->stock_quantity} шт\n";
        }

        if (($settings['show_min_quantity'] ?? true) && $product->min_quantity) {
            $message .= "📊 Минимальный заказ: {$product->min_quantity} шт\n";
        }

        if (!empty(trim((string) $product->description))) {
            $desc = trim($product->description);
            $maxDescLen = 600;
            if (mb_strlen($desc) > $maxDescLen) {
                $desc = mb_substr($desc, 0, $maxDescLen) . '…';
            }
            $message .= "\n📝 <b>Описание:</b>\n" . htmlspecialchars($desc) . "\n";
        }

        // Показывать упаковку только если товар реально продаётся упаковками
        if ($showPackaging && $product->is_sold_in_packages && ($product->box_quantity || $product->line_quantity)) {
            $message .= "\n📦 <b>Упаковка:</b>\n";
            if ($product->box_quantity) {
                $message .= "• Коробка: {$product->box_quantity} шт\n";
            }
            if ($product->line_quantity) {
                $message .= "• Линия: {$product->line_quantity} шт\n";
            }
        }

        if ($showVariants && $variants->isNotEmpty()) {
            $message .= "\n🎨 <b>Варианты:</b>\n";
            foreach ($variants as $variant) {
                $variantPrice = $product->price + ($variant->price_adjustment ?? 0);
                $adjustment = $variant->price_adjustment
                    ? ' (' . ($variant->price_adjustment > 0 ? '+' : '') . number_format($variant->price_adjustment, 0, ',', ' ') . ' ₸)'
                    : '';
                $message .= "• {$variant->name} - " . number_format($variantPrice, 0, ',', ' ') . " ₸{$adjustment}\n";
            }
        }

        if ($settings['include_product_link'] ?? true) {
            // Форматируем ссылку для Telegram HTML parse mode
            // Используем одинарные кавычки для href, чтобы избежать конфликтов
            $message .= "\n🔗 <a href='" . $productLink . "'>Заказать на сайте</a>";
        }

        try {
            if ($product->image_url) {
                $response = Http::post("https://api.telegram.org/bot{$channelSettings->bot_token}/sendPhoto", [
                    'chat_id' => $channelSettings->channel_id,
                    'photo' => $product->image_url,
                    'caption' => $message,
                    'parse_mode' => 'HTML'
                ]);
            } else {
                $response = Http::post("https://api.telegram.org/bot{$channelSettings->bot_token}/sendMessage", [
                    'chat_id' => $channelSettings->channel_id,
                    'text' => $message,
                    'parse_mode' => 'HTML'
                ]);
            }

            $telegramResponse = $response->json();

            if (!$response->ok() || !($telegramResponse['ok'] ?? false)) {
                return response()->json([
                    'success' => false,
                    'error' => $telegramResponse['description'] ?? 'Failed to send to Telegram',
                    'code' => 'TELEGRAM_API_ERROR'
                ], 500);
            }

            $messageId = $telegramResponse['result']['message_id'];
            $channelUsername = $channelSettings->channel_username ?? str_replace('@', '', $channelSettings->channel_id);
            $publicationUrl = "https://t.me/{$channelUsername}/{$messageId}";

            $publicationContent = [
                'product_name' => $product->name,
                'image_url' => $product->image_url,
                'price' => $product->price,
                'stock_quantity' => $product->stock_quantity,
                'min_quantity' => $product->min_quantity,
                'packaging' => [
                    'box' => $product->box_quantity,
                    'line' => $product->line_quantity,
                ],
                'variants' => $variants->map(function ($v) use ($product) {
                    return [
                        'name' => $v->name,
                        'price_adjustment' => $v->price_adjustment,
                        'final_price' => $product->price + ($v->price_adjustment ?? 0)
                    ];
                })->toArray(),
            ];

            DB::table('product_publications')->insert([
                'store_id' => $request->store_id,
                'product_id' => $request->product_id,
                'channel_settings_id' => $channelSettings->id,
                'telegram_message_id' => (string)$messageId,
                'published_by' => $user->id,
                'publication_content' => json_encode($publicationContent),
                'publication_url' => $publicationUrl,
                'product_updated_at' => $product->updated_at,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return response()->json([
                'success' => true,
                'message_id' => $messageId,
                'channel_url' => $publicationUrl
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'error' => $e->getMessage()
            ], 500);
        }
    }

    public function getStoreProducts(Request $request, $token)
    {
        if (strlen($token) < 10) {
            return response('Invalid token', 400);
        }

        $store = Store::where('api_token', $token)->first();

        if (!$store) {
            return response('Store not found', 404);
        }

        $products = DB::table('products as p')
            ->leftJoin('categories as c', 'p.category_id', '=', 'c.id')
            ->where('p.store_id', $store->id)
            ->where('p.is_active', true)
            ->select('p.id', 'p.sku', 'p.name', 'p.description', 'p.price', 'p.stock_quantity', 'c.name as category_name')
            ->orderBy('p.name')
            ->get();

        foreach ($products as $product) {
            $variants = DB::table('product_variants')
                ->where('product_id', $product->id)
                ->select('id', 'name', 'price_adjustment')
                ->get();
            $product->product_variants = $variants;
        }

        $markdown = $this->generateProductsMarkdown($store, $products);

        return response($markdown)
            ->header('Content-Type', 'text/markdown; charset=utf-8')
            ->header('Cache-Control', 'private, max-age=300')
            ->header('X-Robots-Tag', 'noindex, nofollow');
    }

    public function getStoreOrders(Request $request, $token)
    {
        if (strlen($token) < 10) {
            return response('Invalid token', 400);
        }

        $store = Store::where('api_token', $token)->first();

        if (!$store) {
            return response('Store not found', 404);
        }

        $orders = DB::table('orders as o')
            ->where('o.store_id', $store->id)
            ->where('o.created_at', '>=', now()->subDays(90))
            ->select('o.id', 'o.order_number', 'o.status', 'o.created_at', 'o.total_amount', 'o.paid_amount',
                'o.customer_name', 'o.customer_phone', 'o.delivery_method', 'o.customer_city')
            ->orderByDesc('o.created_at')
            ->get();

        foreach ($orders as $order) {
            $items = DB::table('order_items')
                ->where('order_id', $order->id)
                ->select('product_name', 'product_sku', 'product_variant_name', 'quantity', 'price', 'subtotal')
                ->get();
            $order->order_items = $items;
        }

        $ordersByPhone = [];
        foreach ($orders as $order) {
            $phone = $order->customer_phone;
            if (!isset($ordersByPhone[$phone])) {
                $ordersByPhone[$phone] = [];
            }
            $ordersByPhone[$phone][] = $order;
        }

        $markdown = $this->generateOrdersMarkdown($store, $ordersByPhone);

        return response($markdown)
            ->header('Content-Type', 'text/markdown; charset=utf-8')
            ->header('Cache-Control', 'private, max-age=300')
            ->header('X-Robots-Tag', 'noindex, nofollow');
    }

    protected function generateProductsMarkdown($store, $products)
    {
        $now = now()->format('d.m.Y H:i');

        $md = "# Каталог товаров магазина \"{$store->name}\"\n\n";
        $md .= "Последнее обновление: {$now}\n\n---\n\n";
        $md .= "## Информация о магазине\n\n";
        $md .= "- **Название:** {$store->name}\n";
        if ($store->phone) {
            $md .= "- **Телефон:** {$store->phone}\n";
        }
        if ($store->city) {
            $md .= "- **Город:** {$store->city}\n";
        }
        $md .= "\n---\n\n## Каталог товаров (" . count($products) . " шт)\n\n";

        foreach ($products as $product) {
            $md .= "### {$product->name}\n\n";
            $md .= "- **Артикул:** {$product->sku}\n";
            if ($product->category_name) {
                $md .= "- **Категория:** {$product->category_name}\n";
            }
            $md .= "- **Цена:** " . number_format($product->price, 0, ',', ' ') . " ₸\n";
            $md .= "- **В наличии:** {$product->stock_quantity} шт\n";
            if ($product->description) {
                $md .= "- **Описание:** {$product->description}\n";
            }

            if (isset($product->product_variants) && count($product->product_variants) > 0) {
                $md .= "- **Варианты:**\n";
                foreach ($product->product_variants as $v) {
                    $adjustment = $v->price_adjustment > 0
                        ? '+' . number_format($v->price_adjustment, 0, ',', ' ') . ' ₸'
                        : number_format($v->price_adjustment, 0, ',', ' ') . ' ₸';
                    $md .= "  - {$v->name}: {$adjustment}\n";
                }
            }
            $md .= "\n";
        }

        return $md;
    }

    protected function generateOrdersMarkdown($store, $ordersByPhone)
    {
        $statusLabels = [
            'new' => 'Новый',
            'awaiting_payment' => 'Ожидает оплаты',
            'in_progress' => 'В работе',
            'picking' => 'На сборке',
            'delivered' => 'Доставлен',
            'completed' => 'Завершен',
            'cancelled' => 'Отменен'
        ];

        $deliveryLabels = [
            'pickup' => 'Самовывоз',
            'delivery' => 'Доставка',
            'cargo' => 'Карго'
        ];

        $now = now()->format('d.m.Y H:i');

        $md = "# Заказы магазина \"{$store->name}\"\n\n";
        $md .= "Последнее обновление: {$now}\n\n---\n\n";
        $md .= "## Информация о магазине\n\n";
        $md .= "- **Название:** {$store->name}\n";
        if ($store->phone) {
            $md .= "- **Телефон:** {$store->phone}\n";
        }
        if ($store->city) {
            $md .= "- **Город:** {$store->city}\n";
        }
        $md .= "\n---\n\n## Заказы по номерам телефонов\n\n";

        $phones = array_keys($ordersByPhone);
        sort($phones);

        if (empty($phones)) {
            $md .= "*Заказов пока нет*\n\n";
        } else {
            foreach ($phones as $phone) {
                $phoneOrders = $ordersByPhone[$phone];
                $md .= "### Заказы клиента: {$phone}\n\n";
                $md .= "**Количество заказов:** " . count($phoneOrders) . "\n\n";

                foreach ($phoneOrders as $order) {
                    $md .= "#### Заказ №{$order->order_number}\n\n";
                    $md .= "- **Статус:** " . ($statusLabels[$order->status] ?? $order->status) . "\n";
                    $md .= "- **Дата создания:** " . date('d.m.Y H:i', strtotime($order->created_at)) . "\n";
                    $md .= "- **Имя клиента:** {$order->customer_name}\n";
                    $md .= "- **Телефон:** {$order->customer_phone}\n";
                    if ($order->delivery_method) {
                        $md .= "- **Способ доставки:** " . ($deliveryLabels[$order->delivery_method] ?? $order->delivery_method) . "\n";
                    }
                    if ($order->customer_city) {
                        $md .= "- **Город:** {$order->customer_city}\n";
                    }
                    $md .= "- **Сумма заказа:** " . number_format($order->total_amount, 0, ',', ' ') . " ₸\n";
                    $md .= "- **Оплачено:** " . number_format($order->paid_amount, 0, ',', ' ') . " ₸\n";

                    if (isset($order->order_items) && count($order->order_items) > 0) {
                        $md .= "\n**Товары в заказе:**\n\n";
                        foreach ($order->order_items as $idx => $item) {
                            $md .= ($idx + 1) . ". {$item->product_name} ({$item->product_sku})";
                            if ($item->product_variant_name) {
                                $md .= " - {$item->product_variant_name}";
                            }
                            $md .= " - {$item->quantity} шт × " . number_format($item->price, 0, ',', ' ') . " ₸ = " . number_format($item->subtotal, 0, ',', ' ') . " ₸\n";
                        }
                    }
                    $md .= "\n---\n\n";
                }
            }
        }

        return $md;
    }

    public function getPublicInvoice(Request $request, $orderId)
    {
        // Проверяем доступ по телефону клиента (из query параметра)
        $phone = $request->query('phone');
        
        if (!$phone) {
            return response()->json(['error' => 'Phone parameter is required'], 400);
        }

        // Нормализуем телефон
        $phone = preg_replace('/[^0-9+]/', '', $phone);

        // Находим заказ
        $order = DB::table('orders')
            ->where('id', $orderId)
            ->where('customer_phone', 'like', '%' . $phone . '%')
            ->first();

        if (!$order) {
            return response()->json(['error' => 'Order not found or access denied'], 404);
        }

        // Загружаем товары заказа
        $items = DB::table('order_items')
            ->where('order_id', $orderId)
            ->get();

        // Загружаем данные магазина
        $store = DB::table('stores')
            ->where('id', $order->store_id)
            ->first();

        // Загружаем кастомные способы оплаты
        $customPaymentMethods = DB::table('custom_payment_methods')
            ->where('store_id', $order->store_id)
            ->where('is_active', true)
            ->get();

        return response()->json([
            'order' => $order,
            'items' => $items,
            'store' => $store,
            'custom_payment_methods' => $customPaymentMethods,
        ]);
    }
}

