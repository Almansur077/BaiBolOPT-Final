<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Models\Product;
use Illuminate\Support\Facades\DB;

class UpdateProductsCostPrice extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'products:update-cost-price 
                            {--percent=70 : Процент от цены продажи для установки себестоимости}
                            {--force : Обновить все товары, даже если себестоимость уже указана}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Обновить себестоимость для существующих товаров (устанавливает процент от цены продажи)';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $percent = (float) $this->option('percent');
        $force = $this->option('force');

        if ($percent < 0 || $percent > 100) {
            $this->error('Процент должен быть от 0 до 100');
            return 1;
        }

        $this->info("Обновление себестоимости товаров...");
        $this->info("Процент от цены продажи: {$percent}%");

        $query = Product::query();
        
        if (!$force) {
            $query->where(function($q) {
                $q->where('cost_price', 0)
                  ->orWhereNull('cost_price');
            });
        }

        $products = $query->get();
        $count = $products->count();

        if ($count === 0) {
            $this->info('Нет товаров для обновления.');
            return 0;
        }

        $this->info("Найдено товаров для обновления: {$count}");

        if (!$this->confirm('Продолжить обновление?', true)) {
            $this->info('Обновление отменено.');
            return 0;
        }

        $bar = $this->output->createProgressBar($count);
        $bar->start();

        $updated = 0;
        foreach ($products as $product) {
            if ($product->price > 0) {
                $costPrice = round(($product->price * $percent) / 100, 2);
                $product->cost_price = $costPrice;
                $product->save();
                $updated++;
            }
            $bar->advance();
        }

        $bar->finish();
        $this->newLine();
        $this->info("Обновлено товаров: {$updated} из {$count}");

        return 0;
    }
}
