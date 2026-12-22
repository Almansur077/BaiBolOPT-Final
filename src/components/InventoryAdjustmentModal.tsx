import { useState, useEffect } from 'react';
import { X, Search, Package, ChevronLeft, AlertCircle, Check } from 'lucide-react';
import { Database } from '../lib/database.types';
import { apiClient } from '../lib/api-client';

type Product = Database['public']['Tables']['products']['Row'];
type ProductVariant = Database['public']['Tables']['product_variants']['Row'];

interface InventoryAdjustmentModalProps {
  storeId: string;
  onClose: () => void;
  onSubmit: (adjustments: Array<{ product_id: string; variant_id?: string; quantity: number; notes: string }>) => void;
}

interface ProductAdjustment {
  product_id: string;
  product_name: string;
  product_sku: string;
  variant_id?: string;
  variant_name?: string;
  current_stock: number;
  new_stock: number;
  change_amount: number;
}

interface ProductOrVariant {
  id: string;
  name: string;
  sku: string;
  stock_quantity: number;
  product_id: string;
  variant_id?: string;
  variant_name?: string;
  isVariant: boolean;
}

type Step = 'select-product' | 'adjust-product' | 'review';

export default function InventoryAdjustmentModal({
  storeId,
  onClose,
  onSubmit,
}: InventoryAdjustmentModalProps) {
  const [step, setStep] = useState<Step>('select-product');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<ProductOrVariant | null>(null);
  const [adjustments, setAdjustments] = useState<ProductAdjustment[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [globalNotes, setGlobalNotes] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [searchResults, setSearchResults] = useState<ProductOrVariant[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (searchQuery.length < 2) {
      setSearchResults([]);
      setLoading(false);
      return;
    }

    const timer = setTimeout(() => {
      searchProducts();
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, storeId]);

  async function searchProducts() {
    setLoading(true);
    const query = searchQuery.toLowerCase();
    const items: ProductOrVariant[] = [];

    const { data: products } = await apiClient
      .from('products')
      .select('*')
      .eq('store_id', storeId)
      .or(`name.ilike.%${query}%,sku.ilike.%${query}%`)
      .limit(20)
      .execute();

    if (products) {
      for (const product of products) {
        if (product.track_inventory_by_variant) {
          const { data: variants } = await apiClient
            .from('product_variants')
            .select('*')
            .eq('product_id', product.id)
            .order('name', { ascending: true })
            .execute();

          if (variants && variants.length > 0) {
            variants.forEach((variant) => {
              items.push({
                id: variant.id,
                name: product.name,
                sku: product.sku,
                stock_quantity: variant.stock_quantity,
                product_id: product.id,
                variant_id: variant.id,
                variant_name: variant.name,
                isVariant: true,
              });
            });
          }
        } else {
          items.push({
            id: product.id,
            name: product.name,
            sku: product.sku,
            stock_quantity: product.stock_quantity,
            product_id: product.id,
            isVariant: false,
          });
        }
      }
    }

    setSearchResults(items);
    setLoading(false);
  }

  function handleItemSelect(item: ProductOrVariant) {
    setSelectedItem(item);
    setInputValue('');
    setStep('adjust-product');
  }

  function parseInput(input: string, currentStock: number): number | null {
    const trimmed = input.trim();
    if (!trimmed) return null;

    if (trimmed.startsWith('+')) {
      const amount = parseFloat(trimmed.substring(1));
      if (isNaN(amount)) return null;
      return currentStock + amount;
    } else if (trimmed.startsWith('-')) {
      const amount = parseFloat(trimmed.substring(1));
      if (isNaN(amount)) return null;
      return Math.max(0, currentStock - amount);
    } else {
      const amount = parseFloat(trimmed);
      if (isNaN(amount)) return null;
      return Math.max(0, amount);
    }
  }

  function handleAddAdjustment() {
    if (!selectedItem) return;

    const newStock = parseInput(inputValue, selectedItem.stock_quantity);
    if (newStock === null || newStock === selectedItem.stock_quantity) {
      alert('Введите корректное изменение остатка');
      return;
    }

    const newAdjustment: ProductAdjustment = {
      product_id: selectedItem.product_id,
      product_name: selectedItem.name,
      product_sku: selectedItem.sku,
      variant_id: selectedItem.variant_id,
      variant_name: selectedItem.variant_name,
      current_stock: selectedItem.stock_quantity,
      new_stock: newStock,
      change_amount: newStock - selectedItem.stock_quantity,
    };

    const key = selectedItem.variant_id
      ? `${selectedItem.product_id}-${selectedItem.variant_id}`
      : selectedItem.product_id;

    const filtered = adjustments.filter(adj => {
      const adjKey = adj.variant_id ? `${adj.product_id}-${adj.variant_id}` : adj.product_id;
      return adjKey !== key;
    });

    setAdjustments([...filtered, newAdjustment]);
    setSelectedItem(null);
    setInputValue('');
    setStep('select-product');
  }

  function handleBackFromAdjust() {
    setSelectedItem(null);
    setInputValue('');
    setStep('select-product');
  }

  function handleReview() {
    if (adjustments.length === 0) {
      alert('Добавьте хотя бы одну корректировку');
      return;
    }
    setStep('review');
  }

  function handleConfirmSubmit() {
    const adjustmentsList = adjustments.map((adj) => ({
      product_id: adj.product_id,
      variant_id: adj.variant_id,
      quantity: adj.change_amount,
      notes: globalNotes,
    }));

    onSubmit(adjustmentsList);
  }

  function removeAdjustment(index: number) {
    setAdjustments(adjustments.filter((_, i) => i !== index));
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            {(step === 'adjust-product' || step === 'review') && (
              <button
                onClick={() => {
                  if (step === 'adjust-product') {
                    handleBackFromAdjust();
                  } else {
                    setStep('select-product');
                  }
                }}
                className="p-2 hover:bg-gray-100 rounded-lg transition"
              >
                <ChevronLeft className="w-5 h-5 text-gray-700" />
              </button>
            )}
            <div>
              <h2 className="text-lg sm:text-2xl font-bold text-gray-900">
                {step === 'select-product' && 'Корректировка остатков'}
                {step === 'adjust-product' && 'Установите остатки'}
                {step === 'review' && 'Проверьте изменения'}
              </h2>
              <p className="text-xs sm:text-sm text-gray-600 mt-1">
                {step === 'select-product' && 'Выберите товар для корректировки'}
                {step === 'adjust-product' && 'Введите новые остатки или изменения'}
                {step === 'review' && 'Просмотрите все изменения перед применением'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition"
          >
            <X className="w-5 h-5 sm:w-6 sm:h-6 text-gray-500" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {step === 'select-product' && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="w-5 h-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Поиск по названию или артикулу..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                />
              </div>

              <div className="space-y-2">
                {searchQuery.length < 2 ? (
                  <div className="text-center py-12 text-gray-400">
                    <Search className="w-12 h-12 mx-auto mb-2" />
                    <p className="text-sm">Введите минимум 2 символа для поиска</p>
                  </div>
                ) : loading ? (
                  <div className="text-center py-12 text-gray-400">
                    <Package className="w-12 h-12 mx-auto mb-2 animate-pulse" />
                    <p className="text-sm">Поиск товаров...</p>
                  </div>
                ) : searchResults.length === 0 ? (
                  <div className="text-center py-12 text-gray-400">
                    <Package className="w-12 h-12 mx-auto mb-2" />
                    <p className="text-sm">Товары не найдены</p>
                  </div>
                ) : (
                  searchResults.map((item) => {
                    const key = item.variant_id ? `${item.product_id}-${item.variant_id}` : item.product_id;
                    const hasAdjustment = adjustments.some(adj => {
                      const adjKey = adj.variant_id ? `${adj.product_id}-${adj.variant_id}` : adj.product_id;
                      return adjKey === key;
                    });

                    return (
                      <button
                        key={key}
                        onClick={() => handleItemSelect(item)}
                        className="w-full border border-gray-200 rounded-lg p-4 hover:border-blue-300 hover:bg-blue-50 transition text-left"
                      >
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-gray-900 flex items-center gap-2">
                              {item.name}
                              {hasAdjustment && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded-full">
                                  <Check className="w-3 h-3" />
                                  Изменено
                                </span>
                              )}
                            </div>
                            <div className="text-sm text-gray-500 mt-1">
                              Артикул: {item.sku}
                              {item.isVariant && item.variant_name && (
                                <span className="ml-2 text-gray-600">(модификация: {item.variant_name})</span>
                              )}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-xs text-gray-500">Остаток</div>
                            <div className="text-xl font-bold text-blue-600">
                              {item.stock_quantity}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {step === 'adjust-product' && selectedItem && (
            <div className="space-y-6">
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <div className="font-medium text-gray-900">{selectedItem.name}</div>
                <div className="text-sm text-gray-500 mt-1">
                  Артикул: {selectedItem.sku}
                  {selectedItem.isVariant && selectedItem.variant_name && (
                    <span className="ml-2 text-gray-600">(модификация: {selectedItem.variant_name})</span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-center mb-6">
                  <div className="text-sm text-gray-500">Текущий остаток</div>
                  <div className="text-4xl font-bold text-blue-600 mt-2">
                    {selectedItem.stock_quantity}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Новый остаток или изменение
                  </label>
                  <input
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder="200 или +5 или -3"
                    className="w-full px-4 py-3 text-lg border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    autoFocus
                  />
                  <p className="text-sm text-gray-500 mt-2">
                    Введите число (200), +число (+5) или -число (-3)
                  </p>
                </div>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-blue-900">
                    <p className="font-medium mb-1">Примеры ввода:</p>
                    <ul className="space-y-1 text-xs">
                      <li><strong>200</strong> - установить остаток 200</li>
                      <li><strong>+5</strong> - добавить 5 к текущему остатку</li>
                      <li><strong>-3</strong> - убавить 3 от текущего остатка</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 'review' && (
            <div className="space-y-4">
              {adjustments.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <Package className="w-12 h-12 mx-auto mb-2" />
                  <p className="text-sm">Нет изменений для применения</p>
                </div>
              ) : (
                <>
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <div className="text-sm font-medium text-blue-900">
                      Всего изменений: {adjustments.length}
                    </div>
                  </div>

                  <div className="space-y-3">
                    {adjustments.map((adj, index) => (
                      <div key={index} className="border border-gray-200 rounded-lg p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-gray-900">{adj.product_name}</div>
                            <div className="text-sm text-gray-500">Артикул: {adj.product_sku}</div>
                            {adj.variant_name && (
                              <div className="text-sm text-gray-600 mt-1">
                                Модификация: {adj.variant_name}
                              </div>
                            )}
                            <div className="flex items-center gap-3 mt-3">
                              <div className="text-sm">
                                <span className="text-gray-500">Было:</span>
                                <span className="ml-1 font-bold text-gray-900">{adj.current_stock}</span>
                              </div>
                              <div className="text-sm">
                                <span className="text-gray-500">→</span>
                              </div>
                              <div className="text-sm">
                                <span className="text-gray-500">Станет:</span>
                                <span className="ml-1 font-bold text-blue-600">{adj.new_stock}</span>
                              </div>
                              <div className={`text-sm font-medium ${adj.change_amount > 0 ? 'text-green-600' : 'text-red-600'}`}>
                                ({adj.change_amount > 0 ? '+' : ''}{adj.change_amount})
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() => removeAdjustment(index)}
                            className="p-2 hover:bg-red-100 rounded-lg transition text-red-600"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Общее примечание (необязательно)
                    </label>
                    <textarea
                      value={globalNotes}
                      onChange={(e) => setGlobalNotes(e.target.value)}
                      rows={3}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                      placeholder="Причина корректировок..."
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="p-4 sm:p-6 border-t border-gray-200 bg-gray-50">
          {step === 'select-product' && (
            <div className="flex items-center gap-3">
              {adjustments.length > 0 && (
                <button
                  onClick={handleReview}
                  className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium"
                >
                  Просмотр изменений ({adjustments.length})
                </button>
              )}
              <button
                onClick={onClose}
                className={`${adjustments.length > 0 ? 'flex-1' : 'w-full'} px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition font-medium`}
              >
                Отмена
              </button>
            </div>
          )}

          {step === 'adjust-product' && (
            <div className="flex items-center gap-3">
              <button
                onClick={handleAddAdjustment}
                className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium"
              >
                Добавить
              </button>
              <button
                onClick={handleBackFromAdjust}
                className="flex-1 px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition font-medium"
              >
                Отмена
              </button>
            </div>
          )}

          {step === 'review' && (
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowConfirm(true)}
                disabled={adjustments.length === 0}
                className="flex-1 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Применить изменения
              </button>
              <button
                onClick={() => setStep('select-product')}
                className="flex-1 px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition font-medium"
              >
                Добавить еще
              </button>
            </div>
          )}
        </div>
      </div>

      {showConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[60]">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <div className="flex items-start gap-3 mb-4">
              <AlertCircle className="w-6 h-6 text-orange-600 flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="text-lg font-bold text-gray-900">Применить изменения?</h3>
                <p className="text-sm text-gray-600 mt-1">
                  Вы уверены, что хотите применить корректировки к {adjustments.length} товарам?
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleConfirmSubmit}
                className="flex-1 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-medium"
              >
                Да, применить
              </button>
              <button
                onClick={() => setShowConfirm(false)}
                className="flex-1 px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition font-medium"
              >
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
