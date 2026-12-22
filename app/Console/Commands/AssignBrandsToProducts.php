<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Models\Product;
use App\Models\Brand;
use Illuminate\Support\Facades\DB;

class AssignBrandsToProducts extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'products:assign-brands';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Присваивает бренды товарам, у которых бренд не указан';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $this->info('Начинаем присвоение брендов товарам...');

        // Получаем все товары без бренда, сгруппированные по store_id
        $productsWithoutBrand = Product::where(function($query) {
                $query->whereNull('brand_id')
                      ->orWhere('brand_id', '');
            })
            ->get()
            ->groupBy('store_id');

        if ($productsWithoutBrand->isEmpty()) {
            $this->info('Все товары уже имеют бренды.');
            return 0;
        }

        $totalAssigned = 0;

        foreach ($productsWithoutBrand as $storeId => $products) {
            $this->info("Обработка магазина ID: {$storeId}");

            // Получаем все бренды для этого магазина
            $brands = Brand::where('store_id', $storeId)->get();

            // Если брендов нет, создаем их
            if ($brands->isEmpty()) {
                $this->info("  Бренды не найдены. Создаем бренды...");
                $brands = $this->createBrands($storeId, $products->count());
            }

            $this->info("  Найдено брендов: {$brands->count()}");
            $this->info("  Товаров без бренда: {$products->count()}");

            // Преобразуем коллекцию брендов в массив для циклического использования
            $brandsArray = $brands->toArray();
            $brandIndex = 0;

            // Присваиваем бренды товарам циклически
            foreach ($products as $product) {
                $brand = $brandsArray[$brandIndex % count($brandsArray)];
                
                $product->brand_id = $brand['id'];
                $product->save();

                $brandIndex++;
                $totalAssigned++;
            }

            $this->info("  Присвоено брендов: {$products->count()}");
        }

        $this->info("\nГотово! Всего присвоено брендов: {$totalAssigned}");
        return 0;
    }

    /**
     * Создает бренды для магазина
     */
    private function createBrands($storeId, $productsCount)
    {
        // Список популярных брендов косметики
        $brandNames = [
            'L\'Oreal', 'Maybelline', 'Revlon', 'MAC', 'NARS', 
            'Estée Lauder', 'Clinique', 'Lancôme', 'Dior', 'Chanel',
            'Yves Saint Laurent', 'Giorgio Armani', 'Tom Ford', 'Urban Decay',
            'Too Faced', 'Tarte', 'Benefit', 'Anastasia Beverly Hills', 'Fenty Beauty',
            'Fenty', 'NYX', 'e.l.f.', 'Milani', 'Wet n Wild', 'ColourPop',
            'Morphe', 'BH Cosmetics', 'Makeup Revolution', 'The Ordinary',
            'CeraVe', 'La Roche-Posay', 'Vichy', 'Avene', 'Bioderma',
            'Neutrogena', 'Olay', 'Garnier', 'Nivea', 'Eucerin'
        ];

        // Определяем количество брендов (минимум 5, максимум 20, или количество товаров / 3)
        $brandsCount = max(5, min(20, (int)($productsCount / 3) + 1));
        
        // Выбираем случайные бренды из списка
        $selectedBrands = array_slice($brandNames, 0, $brandsCount);
        shuffle($selectedBrands);
        $selectedBrands = array_slice($selectedBrands, 0, $brandsCount);

        $createdBrands = [];
        foreach ($selectedBrands as $index => $brandName) {
            $brand = Brand::create([
                'store_id' => $storeId,
                'name' => $brandName,
                'sort_order' => $index + 1,
            ]);
            $createdBrands[] = $brand;
        }

        $this->info("  Создано брендов: " . count($createdBrands));
        return collect($createdBrands);
    }
}

