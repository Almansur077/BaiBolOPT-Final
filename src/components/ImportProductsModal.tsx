import { useState } from 'react';
import { X, Upload, Download, FileText } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';

interface ImportProductsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ImportProductsModal({ isOpen, onClose, onSuccess }: ImportProductsModalProps) {
  const { store } = useStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  function downloadTemplate() {
    const template = `Артикул (обязательно),Название (макс 100 символов),Описание (макс 500 символов),Цена (обязательно),Категория,Подкатегория,Бренд,Остаток,Мин заказ,URL изображения,URL,Тип соцсети (instagram/youtube)
FACE-001,Крем для лица увлажняющий,Интенсивно увлажняющий крем с гиалуроновой кислотой,3500,Уход за лицом,,L'Oreal,120,1,https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=600&h=600&fit=crop,https://instagram.com/p/example,instagram
MAKE-001,Помада матовая,Долгоиграющая матовая помада с насыщенным цветом,2500,Декоративная косметика,,Maybelline,45,1,https://images.unsplash.com/photo-1586495777744-4413f21062fa?w=600&h=600&fit=crop,,`;

    const blob = new Blob([template], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'products_template.csv';
    link.click();
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !store) return;

    setLoading(true);
    setError('');

    try {
      const text = await file.text();
      const lines = text.split('\n').filter(line => line.trim());

      if (lines.length < 2) {
        throw new Error('Файл пустой или содержит только заголовок');
      }

      const products = [];
      const errors: string[] = [];
      let successCount = 0;
      let skippedCount = 0;
      
      // Кэш для категорий и брендов в рамках одного импорта
      const categoryCache = new Map<string, string>(); // key: "categoryName" или "categoryName|subcategoryName", value: categoryId
      const brandCache = new Map<string, string>(); // key: brandName, value: brandId
      const createdCategories = new Set<string>();
      const createdBrands = new Set<string>();

      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',').map(v => v.trim());

        if (values.length < 3) {
          skippedCount++;
          continue;
        }

        const sku = values[0];
        const name = values[1];
        const description = values[2] || '';
        const price = parseFloat(values[3]) || 0;
        const categoryName = values[4] || '';
        const subcategoryName = values[5] || '';
        const brandName = values[6] || '';
        const stockQuantity = parseInt(values[7]) || 0;
        const minQuantity = parseInt(values[8]) || 1;
        const imageUrl = values[9] || '';
        const instagramUrl = values[10] || '';
        const socialMediaType = values[11]?.toLowerCase() || '';

        if (!sku || !name) {
          errors.push(`Строка ${i + 1}: отсутствует артикул или название`);
          skippedCount++;
          continue;
        }

        if (price <= 0) {
          errors.push(`Строка ${i + 1} (${sku}): цена должна быть больше 0`);
          skippedCount++;
          continue;
        }

        if (name.length > 100) {
          errors.push(`Строка ${i + 1} (${sku}): название превышает 100 символов`);
          skippedCount++;
          continue;
        }

        if (description.length > 500) {
          errors.push(`Строка ${i + 1} (${sku}): описание превышает 500 символов`);
          skippedCount++;
          continue;
        }

        let categoryId = null;
        
        // Обработка категорий и подкатегорий
        if (categoryName || subcategoryName) {
          const cacheKey = categoryName ? `${categoryName}|${subcategoryName || ''}` : subcategoryName;
          
          // Проверяем кэш
          if (categoryCache.has(cacheKey)) {
            categoryId = categoryCache.get(cacheKey)!;
          } else {
            if (categoryName) {
              // Есть родительская категория
              // Получаем все категории с таким именем и фильтруем на клиенте
              const { data: categories } = await apiClient
                .from('categories')
                .select('id, parent_id')
                .eq('store_id', store.id)
                .eq('name', categoryName)
                .execute();

              const existingCategory = categories?.find(cat => cat.parent_id === null);

              if (existingCategory) {
                categoryId = existingCategory.id;
              } else {
                const insertResult = await apiClient
                  .from('categories')
                  .insert({
                    store_id: store.id,
                    name: categoryName,
                    parent_id: null,
                  })
                  .execute();
                if (!insertResult.error) {
                  const newCategory = Array.isArray(insertResult.data) ? insertResult.data[0] : insertResult.data;
                  if (newCategory) {
                    categoryId = newCategory.id;
                    createdCategories.add(categoryName);
                  }
                } else {
                  errors.push(`Строка ${i + 1} (${sku}): ошибка при создании категории "${categoryName}": ${insertResult.error.message || 'Неизвестная ошибка'}`);
                }
              }

              // Обрабатываем подкатегорию, если указана
              if (categoryId && subcategoryName) {
                const { data: existingSubcategory } = await apiClient
                  .from('categories')
                  .select('id')
                  .eq('store_id', store.id)
                  .eq('name', subcategoryName)
                  .eq('parent_id', categoryId)
                  .maybeSingle()
                  .execute();

                if (existingSubcategory) {
                  categoryId = existingSubcategory.id;
                } else {
                  const insertResult = await apiClient
                    .from('categories')
                    .insert({
                      store_id: store.id,
                      name: subcategoryName,
                      parent_id: categoryId,
                    })
                    .execute();
                  if (!insertResult.error) {
                    const newSubcategory = Array.isArray(insertResult.data) ? insertResult.data[0] : insertResult.data;
                    if (newSubcategory) {
                      categoryId = newSubcategory.id;
                      createdCategories.add(`${categoryName} > ${subcategoryName}`);
                    }
                  } else {
                    errors.push(`Строка ${i + 1} (${sku}): ошибка при создании подкатегории "${subcategoryName}": ${insertResult.error.message || 'Неизвестная ошибка'}`);
                  }
                }
              }
            } else if (subcategoryName) {
              // Указана только подкатегория без родительской - создаем её как обычную категорию
              const { data: existingCategory } = await apiClient
                .from('categories')
                .select('id')
                .eq('store_id', store.id)
                .eq('name', subcategoryName)
                .eq('parent_id', null)
                .maybeSingle()
                .execute();

              if (existingCategory) {
                categoryId = existingCategory.id;
              } else {
                const insertResult = await apiClient
                  .from('categories')
                  .insert({
                    store_id: store.id,
                    name: subcategoryName,
                    parent_id: null,
                  })
                  .execute();
                if (!insertResult.error) {
                  const newCategory = Array.isArray(insertResult.data) ? insertResult.data[0] : insertResult.data;
                  if (newCategory) {
                    categoryId = newCategory.id;
                    createdCategories.add(subcategoryName);
                  }
                } else {
                  errors.push(`Строка ${i + 1} (${sku}): ошибка при создании категории "${subcategoryName}": ${insertResult.error.message || 'Неизвестная ошибка'}`);
                }
              }
            }
            
            // Сохраняем в кэш
            if (categoryId) {
              categoryCache.set(cacheKey, categoryId);
            }
          }
        }

        let brandId = null;
        if (brandName) {
          // Проверяем кэш
          if (brandCache.has(brandName)) {
            brandId = brandCache.get(brandName)!;
          } else {
            const { data: existingBrand } = await apiClient
              .from('brands')
              .select('id')
              .eq('store_id', store.id)
              .eq('name', brandName)
              .maybeSingle()
              .execute();

            if (existingBrand) {
              brandId = existingBrand.id;
            } else {
              const insertResult = await apiClient
                .from('brands')
                .insert({
                  store_id: store.id,
                  name: brandName,
                })
                .execute();
              if (!insertResult.error) {
                const newBrand = Array.isArray(insertResult.data) ? insertResult.data[0] : insertResult.data;
                if (newBrand) {
                  brandId = newBrand.id;
                  createdBrands.add(brandName);
                }
              } else {
                errors.push(`Строка ${i + 1} (${sku}): ошибка при создании бренда "${brandName}": ${insertResult.error.message || 'Неизвестная ошибка'}`);
              }
            }
            
            // Сохраняем в кэш
            if (brandId) {
              brandCache.set(brandName, brandId);
            }
          }
        }

        // Валидация social_media_type
        let validSocialMediaType: 'instagram' | 'youtube' | null = null;
        if (socialMediaType === 'instagram' || socialMediaType === 'youtube') {
          validSocialMediaType = socialMediaType;
        } else if (socialMediaType && socialMediaType !== '') {
          errors.push(`Строка ${i + 1} (${sku}): неверный тип соцсети. Допустимые значения: instagram, youtube`);
        }

        // Валидация instagram_url при наличии social_media_type
        if (validSocialMediaType && !instagramUrl) {
          errors.push(`Строка ${i + 1} (${sku}): указан тип соцсети, но отсутствует URL`);
        }

        products.push({
          store_id: store.id,
          sku,
          name,
          description,
          price,
          category_id: categoryId,
          brand_id: brandId,
          stock_quantity: stockQuantity,
          image_url: imageUrl || null,
          instagram_url: instagramUrl || null,
          social_media_type: validSocialMediaType,
          low_stock_threshold: store.low_stock_threshold || 0,
          is_active: true,
          package_type: 'unit',
          package_quantity: 1,
          min_quantity: minQuantity,
          discount_percent: 0,
          has_variants: false,
          track_inventory_by_variant: false,
          is_sold_in_packages: false,
          reserved_quantity: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
        successCount++;
      }

      if (products.length === 0) {
        setError(`Не найдено валидных товаров для импорта.\n\nПропущено строк: ${skippedCount}\n\n${errors.join('\n')}`);
        setLoading(false);
        return;
      }

      for (const product of products) {
        const { data: existingProduct } = await apiClient
          .from('products')
          .select('id')
          .eq('sku', product.sku)
          .eq('store_id', product.store_id)
          .maybeSingle()
          .execute();

        if (existingProduct) {
          // При обновлении устанавливаем только updated_at, created_at не трогаем
          const updateData = { ...product };
          delete updateData.created_at; // Не обновляем created_at при обновлении
          updateData.updated_at = new Date().toISOString();
          await apiClient
            .from('products')
            .update(updateData)
            .eq('id', existingProduct.id)
            .execute();
        } else {
          await apiClient
            .from('products')
            .insert(product)
            .execute();
        }
      }

      const insertError = null;

      if (insertError) throw insertError;

      let resultMessage = `✅ Успешно импортировано: ${successCount} товаров`;
      
      if (createdCategories.size > 0) {
        resultMessage += `\n📁 Создано категорий: ${createdCategories.size}`;
        const categoriesList = Array.from(createdCategories).slice(0, 10).join(', ');
        if (createdCategories.size > 10) {
          resultMessage += `\n   (${categoriesList}... и еще ${createdCategories.size - 10})`;
        } else {
          resultMessage += `\n   (${categoriesList})`;
        }
      }
      
      if (createdBrands.size > 0) {
        resultMessage += `\n🏷️ Создано брендов: ${createdBrands.size}`;
        const brandsList = Array.from(createdBrands).slice(0, 10).join(', ');
        if (createdBrands.size > 10) {
          resultMessage += `\n   (${brandsList}... и еще ${createdBrands.size - 10})`;
        } else {
          resultMessage += `\n   (${brandsList})`;
        }
      }
      
      if (skippedCount > 0) {
        resultMessage += `\n⚠️ Пропущено: ${skippedCount} строк`;
      }
      if (errors.length > 0) {
        resultMessage += `\n\n❌ Ошибки:\n${errors.join('\n')}`;
      }

      alert(resultMessage);
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error('Import error:', err);
      setError(err.message || 'Ошибка при импорте товаров');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl max-w-2xl w-full">
        <div className="border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-gray-900">Импорт товаров</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h3 className="font-semibold text-blue-900 mb-2 flex items-center gap-2">
              <FileText className="w-5 h-5" />
              Инструкция по импорту
            </h3>
            <ul className="text-sm text-blue-800 space-y-1">
              <li>• Файл должен быть в формате CSV (кодировка UTF-8)</li>
              <li>• Первая строка - заголовки с подсказками (не изменяйте порядок)</li>
              <li>• <strong>Обязательные поля:</strong> Артикул, Название, Цена</li>
              <li>• <strong>Ограничения:</strong> Название до 100 символов, Описание до 500 символов</li>
              <li>• Категории, подкатегории и бренды создаются автоматически, если не существуют</li>
              <li>• Если указана только подкатегория без родительской категории, она создается как обычная категория</li>
              <li>• При совпадении артикула товар будет обновлен</li>
              <li>• <strong>⚠️ Нельзя импортировать товары с модификациями (вариантами)</strong></li>
              <li>• Тип соцсети: instagram или youtube (если указан, обязателен URL)</li>
            </ul>
          </div>

          <div>
            <button
              onClick={downloadTemplate}
              className="w-full px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition flex items-center justify-center gap-2 font-medium"
            >
              <Download className="w-5 h-5" />
              Скачать шаблон CSV
            </button>
          </div>

          {error && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-800">{error}</p>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Загрузить файл CSV
            </label>
            <div className="relative">
              <input
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                disabled={loading}
                className="w-full px-4 py-3 border-2 border-dashed border-gray-300 rounded-lg hover:border-blue-500 transition cursor-pointer file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-blue-600 file:text-white file:cursor-pointer hover:file:bg-blue-700"
              />
            </div>
          </div>

          {loading && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
              <div className="flex flex-col items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-4 border-blue-600 mb-4"></div>
                <p className="text-blue-900 font-semibold text-lg mb-2">Импортируем товары...</p>
                <p className="text-blue-700 text-sm">Пожалуйста, подождите. Это может занять некоторое время.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
