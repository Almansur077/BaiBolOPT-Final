<?php

namespace App\Console\Commands;

use App\Models\Profile;
use App\Services\CustomerLoyaltyService;
use Illuminate\Console\Command;

class RecalculateCustomerLoyalty extends Command
{
    protected $signature = 'loyalty:recalculate
                            {--store= : ID магазина (опционально, иначе все покупатели)}';

    protected $description = 'Пересчитать total_purchases и customer_status для всех профилей покупателей по завершённым заказам';

    public function handle(CustomerLoyaltyService $service): int
    {
        $storeId = $this->option('store');

        $query = Profile::query()
            ->where('role', 'customer')
            ->whereNotNull('store_id');

        if ($storeId !== null && $storeId !== '') {
            $query->where('store_id', (int) $storeId);
        }

        $profiles = $query->get();
        $this->info('Найдено покупателей: ' . $profiles->count());

        $bar = $this->output->createProgressBar($profiles->count());
        $bar->start();

        foreach ($profiles as $profile) {
            $service->recalculateForProfile($profile);
            $bar->advance();
        }

        $bar->finish();
        $this->newLine();
        $this->info('Готово.');

        return 0;
    }
}
