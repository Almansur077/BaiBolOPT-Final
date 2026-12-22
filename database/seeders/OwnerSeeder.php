<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Profile;
use App\Models\Store;
use Illuminate\Support\Facades\Hash;

class OwnerSeeder extends Seeder
{
    /**
     * Run the database seeds.
     * 
     * Создает пользователя с ролью seller (владелец магазина)
     * 
     * Использование:
     * php artisan db:seed --class=OwnerSeeder
     */
    public function run(): void
    {
        // Получаем первый магазин или создаем его
        $store = Store::first();
        if (!$store) {
            $store = Store::create([
                'name' => 'Тестовый магазин',
                'subdomain' => 'test-store',
                'phone' => '+77001234567',
                'city' => 'Алматы',
                'currency' => '₸',
                'country' => 'KZ',
            ]);
            $this->command->info('Создан магазин: ' . $store->name);
        }

        // Проверяем, существует ли уже владелец (seller)
        $existingOwner = Profile::where('role', 'seller')
            ->where('store_id', $store->id)
            ->where('phone', '+77001234567')
            ->first();

        if ($existingOwner) {
            $this->command->info('Владелец уже существует: ' . $existingOwner->full_name . ' (ID: ' . $existingOwner->id . ')');
            $this->command->info('Телефон: ' . $existingOwner->phone);
            return;
        }

        // Создаем владельца с ролью seller
        $owner = Profile::create([
            'store_id' => $store->id,
            'email' => 'owner@baibol-opt.kz',
            'password' => Hash::make('owner123'), // ВАЖНО: Измените пароль после первого входа!
            'full_name' => 'Владелец магазина',
            'phone' => '+77001234567',
            'city' => 'Алматы',
            'role' => 'seller',
            'is_blocked' => false,
        ]);

        $this->command->info('✅ Владелец успешно создан!');
        $this->command->info('ID: ' . $owner->id);
        $this->command->info('Имя: ' . $owner->full_name);
        $this->command->info('Телефон: ' . $owner->phone);
        $this->command->info('Email: ' . $owner->email);
        $this->command->info('Пароль: owner123');
        $this->command->warn('⚠️  ВАЖНО: Измените пароль после первого входа!');
    }
}

