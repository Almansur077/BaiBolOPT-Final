import { useState, useEffect } from 'react';
import { X, Send, Loader, Package, DollarSign, Hash, Box, Palette } from 'lucide-react';
import { Database } from '../lib/database.types';
import { formatProductMessage } from '../lib/telegramChannel';
import { useCurrency } from '../hooks/useCurrency';

type Product = Database['public']['Tables']['products']['Row'];
type ProductVariant = Database['public']['Tables']['product_variants']['Row'];

interface ProductPublishModalProps {
  product: Product;
  variants: ProductVariant[];
  isOpen: boolean;
  onClose: () => void;
  onPublish: (options: { show_packaging: boolean; show_variants: boolean }) => Promise<void>;
  templateSettings?: Record<string, boolean>;
  /** Название бренда для превью и подсказки (если товар с брендом) */
  brandName?: string | null;
}

export default function ProductPublishModal({
  product,
  variants,
  isOpen,
  onClose,
  onPublish,
  templateSettings = {},
  brandName = null,
}: ProductPublishModalProps) {
  const currency = useCurrency();
  const hasPackagingData = product.is_sold_in_packages && (product.box_quantity || product.line_quantity);
  const [showPackaging, setShowPackaging] = useState(templateSettings.show_packaging ?? true);
  const [showVariants, setShowVariants] = useState(templateSettings.show_variants ?? true);
  const [publishing, setPublishing] = useState(false);
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (isOpen) {
      updatePreview();
    }
  }, [isOpen, showPackaging, showVariants, product, variants, currency.currency, brandName]);

  function updatePreview() {
    const message = formatProductMessage(product, variants, {
      showPackaging,
      showVariants,
      showMinQuantity: templateSettings.show_min_quantity ?? true,
      showStock: templateSettings.show_stock ?? true,
      showDescription: templateSettings.show_description ?? true,
      includeLink: templateSettings.include_product_link ?? true,
      currencyCode: currency.currency,
      brandName: brandName ?? undefined,
    });
    setPreview(message);
  }

  async function handlePublish() {
    setPublishing(true);
    try {
      await onPublish({ show_packaging: showPackaging, show_variants: showVariants });
      onClose();
    } catch (error) {
      console.error('Error publishing:', error);
    } finally {
      setPublishing(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
              <Send className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">Публикация в Telegram</h2>
              <p className="text-sm text-gray-500">Превью сообщения</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl border border-blue-200 p-6">
            <h3 className="text-sm font-semibold text-blue-900 mb-4 flex items-center gap-2">
              <Package className="w-4 h-4" />
              Превью публикации
            </h3>

            <div className="bg-white rounded-lg p-4 shadow-sm border border-gray-200">
              {product.image_url && (
                <div className="mb-4">
                  <img
                    src={product.image_url}
                    alt={product.name}
                    className="w-full h-48 object-cover rounded-lg"
                  />
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-start gap-2">
                  <Package className="w-5 h-5 text-gray-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-gray-900 text-lg">{product.name}</div>
                    {brandName && (
                      <div className="text-sm text-gray-600 mt-0.5">🏷 Бренд: {brandName}</div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 text-gray-700">
                  <DollarSign className="w-4 h-4" />
                  <span>Цена: {currency.format(Number(product.price))}</span>
                </div>

                {templateSettings.show_stock !== false && templateSettings.show_stock !== 0 && product.stock_quantity !== null && (
                  <div className="flex items-center gap-2 text-gray-700">
                    <Hash className="w-4 h-4" />
                    <span>Доступно: {product.stock_quantity} шт</span>
                  </div>
                )}

                {templateSettings.show_min_quantity !== false && templateSettings.show_min_quantity !== 0 && Number(product.min_quantity) > 0 && (
                  <div className="flex items-center gap-2 text-gray-700">
                    <Hash className="w-4 h-4" />
                    <span>Минимальный заказ: {product.min_quantity} шт</span>
                  </div>
                )}

                {templateSettings.show_description !== false && product.description && product.description.trim() && (
                  <div className="pt-2 border-t border-gray-200">
                    <div className="text-sm font-semibold text-gray-900 mb-1">📝 Описание:</div>
                    <div className="text-sm text-gray-700 whitespace-pre-wrap">{product.description.trim()}</div>
                  </div>
                )}

                {showPackaging && !!product.is_sold_in_packages && (Number(product.box_quantity) > 0 || Number(product.line_quantity) > 0) && (
                  <div className="pt-2 border-t border-gray-200">
                    <div className="flex items-start gap-2">
                      <Box className="w-4 h-4 text-gray-600 flex-shrink-0 mt-1" />
                      <div>
                        <div className="font-semibold text-gray-900 mb-1">Упаковка:</div>
                        {product.box_quantity > 0 && (
                          <div className="text-sm text-gray-700">• Коробка: {product.box_quantity} шт</div>
                        )}
                        {product.line_quantity > 0 && (
                          <div className="text-sm text-gray-700">• Линия: {product.line_quantity} шт</div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {showVariants && variants && variants.length > 0 && (
                  <div className="pt-2 border-t border-gray-200">
                    <div className="flex items-start gap-2">
                      <Palette className="w-4 h-4 text-gray-600 flex-shrink-0 mt-1" />
                      <div>
                        <div className="font-semibold text-gray-900 mb-1">Варианты:</div>
                        {variants.map((variant) => {
                          const variantPrice = Number(product.price) + Number(variant.price_adjustment || 0);
                          const adjustment = variant.price_adjustment
                            ? ` (${variant.price_adjustment > 0 ? '+' : ''}${currency.format(Number(variant.price_adjustment))})`
                            : '';
                          return (
                            <div key={variant.id} className="text-sm text-gray-700">
                              • {variant.name} - {currency.format(variantPrice)}{adjustment}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {templateSettings.include_product_link !== false && templateSettings.include_product_link !== 0 && (
                  <div className="pt-2 border-t border-gray-200">
                    <a
                      href={`https://baibol-opt.kz/?product=${product.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:text-blue-800 text-sm flex items-center gap-1"
                    >
                      🔗 Заказать на сайте
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-900">Опции публикации</h3>

            <label className={`flex items-start gap-3 p-3 rounded-lg transition ${hasPackagingData ? 'cursor-pointer hover:bg-gray-50' : 'cursor-not-allowed opacity-75'}`}>
              <input
                type="checkbox"
                checked={showPackaging}
                onChange={(e) => setShowPackaging(e.target.checked)}
                disabled={!hasPackagingData}
                className="w-5 h-5 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
              />
              <div>
                <div className="text-sm font-medium text-gray-900">
                  Показать информацию об упаковке
                </div>
                <div className="text-xs text-gray-500 mt-0.5">
                  {hasPackagingData
                    ? 'Отображать коробку и/или линию (только для товаров «Продаётся упаковками»)'
                    : 'Доступно только для товаров с включённой опцией «Продаётся только упаковками» и указанными коробкой/линией'}
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer p-3 hover:bg-gray-50 rounded-lg transition">
              <input
                type="checkbox"
                checked={showVariants}
                onChange={(e) => setShowVariants(e.target.checked)}
                disabled={!variants || variants.length === 0}
                className="w-5 h-5 text-blue-600 border-gray-300 rounded focus:ring-blue-500 mt-0.5"
              />
              <div>
                <div className="text-sm font-medium text-gray-900">
                  Показать варианты товара
                </div>
                <div className="text-xs text-gray-500 mt-0.5">
                  {variants && variants.length > 0
                    ? `Найдено ${variants.length} вариант(ов)`
                    : 'Нет вариантов товара'}
                </div>
              </div>
            </label>
          </div>
        </div>

        <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex gap-3">
          <button
            onClick={onClose}
            disabled={publishing}
            className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition font-medium"
          >
            Отмена
          </button>
          <button
            onClick={handlePublish}
            disabled={publishing}
            className="flex-1 bg-blue-600 text-white px-4 py-2.5 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition font-medium flex items-center justify-center gap-2"
          >
            {publishing ? (
              <>
                <Loader className="w-5 h-5 animate-spin" />
                Публикация...
              </>
            ) : (
              <>
                <Send className="w-5 h-5" />
                Опубликовать
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
