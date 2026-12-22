<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use App\Models\Category;

class AddCategoryPrefixes extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'categories:add-prefixes';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Добавляет префиксы в существующие категории на основе их названий';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $this->info('Начинаем добавление префиксов в категории...');

        // Получаем все категории без префиксов
        $categories = Category::whereNull('prefix')->get();

        if ($categories->isEmpty()) {
            $this->info('Все категории уже имеют префиксы.');
            return 0;
        }

        $updated = 0;
        foreach ($categories as $category) {
            // Генерируем префикс из первых букв названия (латинские заглавные)
            $prefix = $this->generatePrefixFromName($category->name);
            
            $category->prefix = $prefix;
            $category->save();
            
            $this->line("Категория '{$category->name}' -> префикс: {$prefix}");
            $updated++;
        }

        $this->info("Обновлено категорий: {$updated}");
        return 0;
    }

    /**
     * Генерирует префикс из названия категории
     */
    private function generatePrefixFromName($name)
    {
        // Удаляем все кроме латинских букв, берем первые 10 символов, делаем заглавными
        $prefix = strtoupper(preg_replace('/[^A-Za-z]/', '', $name));
        
        // Если нет латинских букв, используем транслитерацию
        if (empty($prefix)) {
            $prefix = $this->transliterate($name);
        }
        
        // Если всё ещё пусто, используем дефолтный префикс
        if (empty($prefix)) {
            $prefix = 'CAT';
        }
        
        return substr($prefix, 0, 10);
    }

    /**
     * Простая транслитерация кириллицы в латиницу
     */
    private function transliterate($text)
    {
        $translit = [
            'а' => 'A', 'б' => 'B', 'в' => 'V', 'г' => 'G', 'д' => 'D',
            'е' => 'E', 'ё' => 'E', 'ж' => 'ZH', 'з' => 'Z', 'и' => 'I',
            'й' => 'Y', 'к' => 'K', 'л' => 'L', 'м' => 'M', 'н' => 'N',
            'о' => 'O', 'п' => 'P', 'р' => 'R', 'с' => 'S', 'т' => 'T',
            'у' => 'U', 'ф' => 'F', 'х' => 'H', 'ц' => 'C', 'ч' => 'CH',
            'ш' => 'SH', 'щ' => 'SCH', 'ъ' => '', 'ы' => 'Y', 'ь' => '',
            'э' => 'E', 'ю' => 'YU', 'я' => 'YA'
        ];
        
        $text = mb_strtolower($text, 'UTF-8');
        $result = '';
        
        for ($i = 0; $i < mb_strlen($text, 'UTF-8'); $i++) {
            $char = mb_substr($text, $i, 1, 'UTF-8');
            $result .= $translit[$char] ?? '';
        }
        
        return strtoupper($result);
    }
}
