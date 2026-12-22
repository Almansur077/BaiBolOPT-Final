<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use App\Models\Store;
use App\Models\Profile;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Brand;
use Illuminate\Support\Str;

class ExportDatabaseToSeeders extends Command
{
    protected $signature = 'db:export-to-seeders {--output=}';
    protected $description = 'Экспортирует данные из базы данных в seeders';

    public function handle()
    {
        $this->info('Начинаю экспорт данных из базы данных...');

        // Получаем все данные
        $stores = Store::all();
        $profiles = Profile::all();
        $categories = Category::all();
        $products = Product::all();
        $productVariants = ProductVariant::all();
        $brands = Brand::all();

        // Создаем seeder файлы
        $this->createStoreSeeder($stores);
        $this->createProfileSeeder($profiles);
        $this->createCategorySeeder($categories);
        $this->createBrandSeeder($brands);
        $this->createProductSeeder($products, $productVariants);

        $this->info('✅ Экспорт завершен!');
        $this->info('Созданные seeders:');
        $this->line('- LocalStoreSeeder');
        $this->line('- LocalProfileSeeder');
        $this->line('- LocalCategorySeeder');
        $this->line('- LocalBrandSeeder');
        $this->line('- LocalProductSeeder');
    }

    private function createStoreSeeder($stores)
    {
        $content = "<?php\n\n";
        $content .= "namespace Database\\Seeders;\n\n";
        $content .= "use Illuminate\\Database\\Seeder;\n";
        $content .= "use App\\Models\\Store;\n";
        $content .= "use Illuminate\\Support\\Facades\\DB;\n\n";
        $content .= "class LocalStoreSeeder extends Seeder\n";
        $content .= "{\n";
        $content .= "    public function run(): void\n";
        $content .= "    {\n";
        $content .= "        DB::table('stores')->truncate();\n\n";

        foreach ($stores as $store) {
            $content .= "        Store::create([\n";
            foreach ($store->getAttributes() as $key => $value) {
                if ($key === 'id' || $key === 'created_at' || $key === 'updated_at') {
                    continue;
                }
                // Проверяем, есть ли поле в fillable
                if (!in_array($key, $store->getFillable())) {
                    continue;
                }
                $content .= "            '{$key}' => " . $this->formatValue($value) . ",\n";
            }
            $content .= "        ]);\n\n";
        }

        $content .= "        \$this->command->info('Создано магазинов: ' . " . $stores->count() . ");\n";
        $content .= "    }\n";
        $content .= "}\n";

        file_put_contents(database_path('seeders/LocalStoreSeeder.php'), $content);
    }

    private function createProfileSeeder($profiles)
    {
        $content = "<?php\n\n";
        $content .= "namespace Database\\Seeders;\n\n";
        $content .= "use Illuminate\\Database\\Seeder;\n";
        $content .= "use App\\Models\\Profile;\n";
        $content .= "use Illuminate\\Support\\Facades\\DB;\n\n";
        $content .= "class LocalProfileSeeder extends Seeder\n";
        $content .= "{\n";
        $content .= "    public function run(): void\n";
        $content .= "    {\n";
        $content .= "        DB::table('profiles')->truncate();\n\n";

        foreach ($profiles as $profile) {
            $content .= "        Profile::create([\n";
            foreach ($profile->getAttributes() as $key => $value) {
                if ($key === 'id' || $key === 'created_at' || $key === 'updated_at') {
                    continue;
                }
                // Проверяем, есть ли поле в fillable
                if (!in_array($key, $profile->getFillable())) {
                    continue;
                }
                $content .= "            '{$key}' => " . $this->formatValue($value) . ",\n";
            }
            $content .= "        ]);\n\n";
        }

        $content .= "        \$this->command->info('Создано профилей: ' . " . $profiles->count() . ");\n";
        $content .= "    }\n";
        $content .= "}\n";

        file_put_contents(database_path('seeders/LocalProfileSeeder.php'), $content);
    }

    private function createCategorySeeder($categories)
    {
        $content = "<?php\n\n";
        $content .= "namespace Database\\Seeders;\n\n";
        $content .= "use Illuminate\\Database\\Seeder;\n";
        $content .= "use App\\Models\\Category;\n";
        $content .= "use Illuminate\\Support\\Facades\\DB;\n\n";
        $content .= "class LocalCategorySeeder extends Seeder\n";
        $content .= "{\n";
        $content .= "    public function run(): void\n";
        $content .= "    {\n";
        $content .= "        DB::table('categories')->truncate();\n\n";

        foreach ($categories as $category) {
            $content .= "        Category::create([\n";
            foreach ($category->getAttributes() as $key => $value) {
                if ($key === 'id' || $key === 'created_at' || $key === 'updated_at') {
                    continue;
                }
                // Проверяем, есть ли поле в fillable
                if (!in_array($key, $category->getFillable())) {
                    continue;
                }
                $content .= "            '{$key}' => " . $this->formatValue($value) . ",\n";
            }
            $content .= "        ]);\n\n";
        }

        $content .= "        \$this->command->info('Создано категорий: ' . " . $categories->count() . ");\n";
        $content .= "    }\n";
        $content .= "}\n";

        file_put_contents(database_path('seeders/LocalCategorySeeder.php'), $content);
    }

    private function createBrandSeeder($brands)
    {
        $content = "<?php\n\n";
        $content .= "namespace Database\\Seeders;\n\n";
        $content .= "use Illuminate\\Database\\Seeder;\n";
        $content .= "use App\\Models\\Brand;\n";
        $content .= "use Illuminate\\Support\\Facades\\DB;\n\n";
        $content .= "class LocalBrandSeeder extends Seeder\n";
        $content .= "{\n";
        $content .= "    public function run(): void\n";
        $content .= "    {\n";
        $content .= "        DB::table('brands')->truncate();\n\n";

        foreach ($brands as $brand) {
            $content .= "        Brand::create([\n";
            foreach ($brand->getAttributes() as $key => $value) {
                if ($key === 'id' || $key === 'created_at' || $key === 'updated_at') {
                    continue;
                }
                // Проверяем, есть ли поле в fillable
                if (!in_array($key, $brand->getFillable())) {
                    continue;
                }
                $content .= "            '{$key}' => " . $this->formatValue($value) . ",\n";
            }
            $content .= "        ]);\n\n";
        }

        $content .= "        \$this->command->info('Создано брендов: ' . " . $brands->count() . ");\n";
        $content .= "    }\n";
        $content .= "}\n";

        file_put_contents(database_path('seeders/LocalBrandSeeder.php'), $content);
    }

    private function createProductSeeder($products, $productVariants)
    {
        $content = "<?php\n\n";
        $content .= "namespace Database\\Seeders;\n\n";
        $content .= "use Illuminate\\Database\\Seeder;\n";
        $content .= "use App\\Models\\Product;\n";
        $content .= "use App\\Models\\ProductVariant;\n";
        $content .= "use Illuminate\\Support\\Facades\\DB;\n\n";
        $content .= "class LocalProductSeeder extends Seeder\n";
        $content .= "{\n";
        $content .= "    public function run(): void\n";
        $content .= "    {\n";
        $content .= "        DB::table('product_variants')->truncate();\n";
        $content .= "        DB::table('product_images')->truncate();\n";
        $content .= "        DB::table('products')->truncate();\n\n";

        // Группируем варианты по product_id
        $variantsByProduct = $productVariants->groupBy('product_id');

        foreach ($products as $product) {
            $content .= "        \$product" . $product->id . " = Product::create([\n";
            foreach ($product->getAttributes() as $key => $value) {
                if ($key === 'id' || $key === 'created_at' || $key === 'updated_at') {
                    continue;
                }
                // Проверяем, есть ли поле в fillable
                if (!in_array($key, $product->getFillable())) {
                    continue;
                }
                $content .= "            '{$key}' => " . $this->formatValue($value) . ",\n";
            }
            $content .= "        ]);\n\n";

            // Добавляем варианты для этого продукта
            if (isset($variantsByProduct[$product->id])) {
                foreach ($variantsByProduct[$product->id] as $variant) {
                    $content .= "        ProductVariant::create([\n";
                    $content .= "            'product_id' => \$product" . $product->id . "->id,\n";
                    foreach ($variant->getAttributes() as $key => $value) {
                        if (in_array($key, ['id', 'product_id', 'created_at', 'updated_at'])) {
                            continue;
                        }
                        // Проверяем, есть ли поле в fillable
                        if (!in_array($key, $variant->getFillable())) {
                            continue;
                        }
                        $content .= "            '{$key}' => " . $this->formatValue($value) . ",\n";
                    }
                    $content .= "        ]);\n\n";
                }
            }

            // Добавляем дополнительные изображения, если есть
            $images = DB::table('product_images')->where('product_id', $product->id)->get();
            if ($images->count() > 0) {
                foreach ($images as $image) {
                    $content .= "        DB::table('product_images')->insert([\n";
                    $content .= "            'product_id' => \$product" . $product->id . "->id,\n";
                    $content .= "            'image_url' => " . $this->formatValue($image->image_url) . ",\n";
                    $content .= "            'sort_order' => " . ($image->sort_order ?? 0) . ",\n";
                    $content .= "            'created_at' => now(),\n";
                    $content .= "            'updated_at' => now(),\n";
                    $content .= "        ]);\n\n";
                }
            }
        }

        $content .= "        \$this->command->info('Создано товаров: ' . " . $products->count() . ");\n";
        $content .= "        \$this->command->info('Создано вариантов: ' . " . $productVariants->count() . ");\n";
        $content .= "    }\n";
        $content .= "}\n";

        file_put_contents(database_path('seeders/LocalProductSeeder.php'), $content);
    }

    private function formatValue($value)
    {
        if ($value === null) {
            return 'null';
        }
        if (is_bool($value)) {
            return $value ? 'true' : 'false';
        }
        // Если значение - строка, которая выглядит как число (например, телефон с +), всегда возвращаем как строку
        if (is_string($value) && (str_starts_with($value, '+') || str_starts_with($value, '0'))) {
            return "'" . addslashes($value) . "'";
        }
        // Если это строка, содержащая не только цифры, возвращаем как строку
        if (is_string($value)) {
            // Проверяем, является ли строка числом (без знака + в начале)
            if (is_numeric($value) && !str_starts_with($value, '+') && !str_starts_with($value, '0')) {
                // Если это чистое число без ведущих нулей, возвращаем как число
                return $value;
            }
            return "'" . addslashes($value) . "'";
        }
        if (is_numeric($value)) {
            return $value;
        }
        if (is_array($value) || is_object($value)) {
            return var_export($value, true);
        }
        return "'" . addslashes((string)$value) . "'";
    }
}
