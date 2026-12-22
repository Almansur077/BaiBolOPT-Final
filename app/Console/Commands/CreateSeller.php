<?php

namespace App\Console\Commands;

use App\Models\Profile;
use App\Models\Store;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;

class CreateSeller extends Command
{
    protected $signature = 'seller:create 
                            {--name= : Полное имя продавца}
                            {--phone= : Номер телефона}
                            {--password= : Пароль (минимум 6 символов)}
                            {--store-id= : ID магазина (если не указан, будет использован первый магазин)}
                            {--role=seller : Роль (seller или owner)}';

    protected $description = 'Создать продавца (seller/owner) с полным доступом';

    public function handle()
    {
        $this->info('Создание продавца...');

        // Получаем или создаем магазин
        $storeId = $this->option('store-id');
        if ($storeId) {
            $store = Store::find($storeId);
            if (!$store) {
                $this->error("Магазин с ID {$storeId} не найден");
                return 1;
            }
        } else {
            $store = Store::first();
            if (!$store) {
                $this->warn('Магазин не найден. Создаю магазин по умолчанию...');
                $store = Store::create([
                    'name' => 'Мой магазин',
                    'subdomain' => 'my-store',
                    'phone' => '+77001234567',
                    'city' => 'Алматы',
                    'currency' => '₸',
                    'country' => 'KZ',
                ]);
                $this->info("Магазин создан: ID={$store->id}, Name={$store->name}");
            }
        }

        $this->info("Используется магазин: ID={$store->id}, Name={$store->name}");

        // Получаем данные
        $fullName = $this->option('name') ?: $this->ask('Введите полное имя продавца');
        $phone = $this->option('phone') ?: $this->ask('Введите номер телефона (например, +77001234567)');
        $password = $this->option('password') ?: $this->secret('Введите пароль (минимум 6 символов)');
        $role = $this->option('role');

        // Валидация
        if (strlen($password) < 6) {
            $this->error('Пароль должен содержать минимум 6 символов');
            return 1;
        }

        if (!in_array($role, ['seller', 'owner'])) {
            $this->error('Роль должна быть seller или owner');
            return 1;
        }

        // Проверяем существующий профиль
        $existingProfile = Profile::where('phone', $phone)->first();
        if ($existingProfile) {
            $this->error("Профиль с телефоном {$phone} уже существует (ID: {$existingProfile->id})");
            if (!$this->confirm('Продолжить создание нового профиля?', false)) {
                return 0;
            }
        }

        // Создаем продавца
        $seller = Profile::create([
            'store_id' => $store->id,
            'email' => null,
            'password' => Hash::make($password),
            'full_name' => $fullName,
            'phone' => $phone,
            'city' => 'Алматы',
            'role' => $role,
            'is_blocked' => false,
        ]);

        $this->info('');
        $this->info('✅ Продавец успешно создан!');
        $this->table(
            ['Поле', 'Значение'],
            [
                ['ID', $seller->id],
                ['Имя', $seller->full_name],
                ['Телефон', $seller->phone],
                ['Роль', $seller->role],
                ['Магазин', "{$store->name} (ID: {$store->id})"],
            ]
        );
        $this->info('');
        $this->info('Теперь вы можете войти в систему используя телефон и пароль.');

        return 0;
    }
}

