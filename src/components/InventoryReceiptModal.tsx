import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Plus, Printer, Package, Search } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import { useAuth } from '../contexts/AuthContext';
import { Database } from '../lib/database.types';

type Product = Database['public']['Tables']['products']['Row'];
type ProductVariant = Database['public']['Tables']['product_variants']['Row'];

interface ReceiptItem {
  product_id: string;
  product_name: string;
  sku: string;
  quantity: number;
  variant_id?: string;
  variant_name?: string;
}

interface InventoryReceiptModalProps {
  onClose: () => void;
  onSaved: () => void;
}

export default function InventoryReceiptModal({ onClose, onSaved }: InventoryReceiptModalProps) {
  const { store } = useStore();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [productVariantsMap, setProductVariantsMap] = useState<Record<string, ProductVariant[]>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [receiptItems, setReceiptItems] = useState<ReceiptItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [showVariantPickerFor, setShowVariantPickerFor] = useState<Product | null>(null);

  useEffect(() => {
    if (store?.id) {
      loadProducts();
    }
  }, [store?.id]);

  async function loadProducts() {
    if (!store?.id) return;

    const { data: productsData } = await apiClient
      .from('products')
      .select('*')
      .eq('store_id', store.id)
      .order('name', { ascending: true })
      .execute();

    if (productsData) {
      setProducts(productsData);
      const withVariants = productsData.filter((p) => p.track_inventory_by_variant);
      if (withVariants.length > 0) {
        const ids = withVariants.map((p) => p.id);
        const { data: variantsData } = await apiClient
          .from('product_variants')
          .select('*')
          .in('product_id', ids)
          .order('product_id')
          .order('sort_order', { ascending: true })
          .execute();
        const map: Record<string, ProductVariant[]> = {};
        if (variantsData) {
          for (const v of variantsData) {
            const pid = v.product_id;
            if (!map[pid]) map[pid] = [];
            map[pid].push(v);
          }
        }
        setProductVariantsMap(map);
      }
    }
  }

  function addExistingProduct(product: Product, variant?: ProductVariant) {
    const variantId = variant?.id ?? undefined;
    const exists = receiptItems.some(
      (item) => item.product_id === product.id && (item.variant_id ?? null) === (variantId ?? null)
    );
    if (exists) {
      alert(variant ? 'Этот вариант уже добавлен в список' : 'Товар уже добавлен в список');
      return;
    }

    setReceiptItems([
      ...receiptItems,
      {
        product_id: product.id,
        product_name: product.name,
        sku: variant?.sku ?? product.sku,
        quantity: 1,
        variant_id: variant?.id,
        variant_name: variant?.name,
      },
    ]);
    setShowVariantPickerFor(null);
  }

  function openAddProduct(product: Product) {
    const variants = productVariantsMap[product.id];
    if (product.track_inventory_by_variant && variants?.length) {
      setShowVariantPickerFor(product);
    } else {
      addExistingProduct(product);
    }
  }

  function updateQuantity(index: number, quantity: number) {
    const updated = [...receiptItems];
    updated[index].quantity = quantity;
    setReceiptItems(updated);
  }

  function validateAndCorrectQuantity(index: number) {
    const item = receiptItems[index];
    if (!item) return;

    if (item.quantity < 1) {
      const updated = [...receiptItems];
      updated[index].quantity = 1;
      setReceiptItems(updated);
      alert('Минимальное количество: 1 шт. Установлено автоматически.');
    }
  }

  function removeItem(index: number) {
    setReceiptItems(receiptItems.filter((_, i) => i !== index));
  }

  function goToCatalog() {
    onClose();
    navigate('/catalog');
  }

  function handleSaveClick() {
    if (receiptItems.length === 0) {
      alert('Добавьте хотя бы один товар');
      return;
    }
    setShowConfirmation(true);
  }

  async function handleConfirmSave() {
    setShowConfirmation(false);
    setLoading(true);
    try {
      const documentNumber = `ПСТ-${Date.now()}`;

      const { data: document, error: docError } = await apiClient
        .from('inventory_documents')
        .insert({
          store_id: store!.id,
          document_type: 'receipt',
          document_number: documentNumber,
          notes: `Поступление товаров`,
          total_items: receiptItems.length,
          status: 'completed',
          completed_at: new Date().toISOString(),
          created_by: user!.id,
        })
        .select('*')
        .single()
        .execute();

      if (docError) throw docError;

      for (const item of receiptItems) {
        const product = products.find((p) => p.id === item.product_id);
        if (!product) continue;

        const displayName = item.variant_name ? `${item.product_name} (${item.variant_name})` : item.product_name;

        if (item.variant_id) {
          const variantResult = await apiClient
            .from('product_variants')
            .select('stock_quantity')
            .eq('id', item.variant_id)
            .single()
            .execute();
          const variant = variantResult.data;
          if (variant) {
            await apiClient
              .from('product_variants')
              .update({
                stock_quantity: (variant.stock_quantity ?? 0) + item.quantity,
              })
              .eq('id', item.variant_id)
              .execute();
          }
          await apiClient
            .from('inventory_transactions')
            .insert({
              store_id: store!.id,
              product_id: item.product_id,
              variant_id: item.variant_id,
              quantity: item.quantity,
              type: 'receipt',
              notes: `Поступление: ${displayName}`,
              reference_id: document.id,
              reference_type: 'document',
            })
            .execute();
        } else {
          await apiClient
            .from('products')
            .update({
              stock_quantity: product.stock_quantity + item.quantity,
            })
            .eq('id', item.product_id)
            .execute();

          await apiClient
            .from('inventory_transactions')
            .insert({
              store_id: store!.id,
              product_id: item.product_id,
              quantity: item.quantity,
              type: 'receipt',
              notes: `Поступление: ${displayName}`,
              reference_id: document.id,
              reference_type: 'document',
            })
            .execute();
        }
      }

      onSaved();
      onClose();
    } catch (error) {
      console.error('Error saving receipt:', error);
      alert('Ошибка при сохранении поступления');
    } finally {
      setLoading(false);
    }
  }

  function printQRCodes() {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const labels = receiptItems.map((item) => {
      const productUrl = `${window.location.origin}/?product=${item.product_id}`;
      const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(productUrl)}`;
      return { ...item, qrCodeUrl };
    });

    const content = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>QR-коды товаров</title>
        <style>
          @media print {
            @page { margin: 10mm; }
            body { margin: 0; }
          }
          body {
            font-family: Arial, sans-serif;
            padding: 10mm;
          }
          .label {
            display: inline-block;
            width: 80mm;
            min-height: 40mm;
            border: 1px solid #ccc;
            margin: 5mm;
            padding: 5mm;
            page-break-inside: avoid;
            text-align: center;
            vertical-align: top;
          }
          .label h3 {
            margin: 0 0 5px 0;
            font-size: 14px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .label .sku {
            font-size: 12px;
            color: #666;
            margin-bottom: 4px;
          }
          .label .qty {
            font-size: 12px;
            font-weight: bold;
            margin-bottom: 8px;
          }
          .label img {
            max-width: 100%;
            height: auto;
          }
        </style>
      </head>
      <body>
        ${labels
          .map(
            (item) => `
          <div class="label">
            <h3>${item.product_name}</h3>
            <div class="sku">Артикул: ${item.sku}</div>
            <div class="qty">Кол-во: ${item.quantity} шт</div>
            <img src="${item.qrCodeUrl}" alt="QR ${item.sku}">
          </div>
        `
          )
          .join('')}
        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
              window.onafterprint = function() { window.close(); };
            }, 500);
          };
        </script>
      </body>
      </html>
    `;

    printWindow.document.write(content);
    printWindow.document.close();
  }

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black bg-opacity-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
          <h2 className="text-2xl font-bold text-gray-900">Поступление товара</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-center gap-2 text-blue-800">
              <Package className="w-5 h-5" />
              <span className="font-medium">Добавьте товары для поступления</span>
            </div>
          </div>

          <div className="flex gap-2">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Поиск товара по названию или артикулу..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
              />
            </div>
            <button
              onClick={goToCatalog}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center gap-2"
            >
              <Plus className="w-5 h-5" />
              Создать товар
            </button>
          </div>

          {searchTerm && (
            <div className="border border-gray-200 rounded-lg max-h-60 overflow-y-auto">
              {filteredProducts.length === 0 ? (
                <div className="p-4 text-center text-gray-500">Товары не найдены</div>
              ) : (
                filteredProducts.map((product) => (
                  <button
                    key={product.id}
                    onClick={() => openAddProduct(product)}
                    className="w-full p-3 hover:bg-gray-50 border-b border-gray-100 last:border-b-0 text-left"
                  >
                    <div className="font-medium">{product.name}</div>
                    <div className="text-sm text-gray-500">Артикул: {product.sku}</div>
                    <div className="text-sm text-gray-500">
                      Остаток: {product.stock_quantity} шт
                      {product.track_inventory_by_variant && productVariantsMap[product.id]?.length
                        ? ` • Учёт по вариантам`
                        : ''}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}

          {receiptItems.length > 0 && (
            <div className="border border-gray-200 rounded-lg">
              <div className="bg-gray-50 px-4 py-3 border-b border-gray-200 flex items-center justify-between">
                <h3 className="font-bold">Товары к поступлению</h3>
                {receiptItems.length > 0 && (
                  <button
                    onClick={printQRCodes}
                    className="text-sm px-3 py-1 bg-primary-600 text-white rounded hover:bg-primary-700 transition flex items-center gap-1"
                  >
                    <Printer className="w-4 h-4" />
                    Печать QR-кодов
                  </button>
                )}
              </div>
              <div className="divide-y divide-gray-200">
                {receiptItems.map((item, index) => (
                  <div key={index} className="p-4 flex items-center gap-4">
                    <div className="flex-1">
                      <div className="font-medium">
                        {item.product_name}
                        {item.variant_name ? ` (${item.variant_name})` : ''}
                      </div>
                      <div className="text-sm text-gray-500">Артикул: {item.sku}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-sm text-gray-700">Количество:</label>
                      <input
                        type="number"
                        min="1"
                        value={item.quantity === 0 ? '' : item.quantity}
                        onChange={(e) => updateQuantity(index, e.target.value === '' ? 0 : parseInt(e.target.value, 10) || 0)}
                        onBlur={() => validateAndCorrectQuantity(index)}
                        className="w-20 px-2 py-1 border border-gray-300 rounded text-center"
                      />
                    </div>
                    <button
                      onClick={() => removeItem(index)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-3 pt-4 border-t border-gray-200">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition"
            >
              Отмена
            </button>
            <button
              onClick={handleSaveClick}
              disabled={loading || receiptItems.length === 0}
              className="flex-1 px-4 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50"
            >
              {loading ? 'Сохранение...' : 'Сохранить поступление'}
            </button>
          </div>
        </div>
      </div>

      {showVariantPickerFor && (
        <div className="fixed inset-0 z-[60] bg-black bg-opacity-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              Выберите вариант
            </h3>
            <p className="text-sm text-gray-500 mb-4">{showVariantPickerFor.name}</p>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {(productVariantsMap[showVariantPickerFor.id] ?? []).map((v) => (
                <button
                  key={v.id}
                  onClick={() => addExistingProduct(showVariantPickerFor, v)}
                  className="w-full p-3 text-left border border-gray-200 rounded-lg hover:bg-gray-50 transition"
                >
                  <div className="font-medium">{v.name}</div>
                  <div className="text-xs text-gray-500">
                    {v.sku ? `Артикул: ${v.sku}` : ''} • Остаток: {v.stock_quantity ?? 0} шт
                  </div>
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowVariantPickerFor(null)}
              className="mt-4 w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition"
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      {showConfirmation && (
        <div className="fixed inset-0 z-[60] bg-black bg-opacity-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Подтверждение сохранения
            </h3>
            <p className="text-gray-700 mb-6">
              Сохранить поступление товаров? Будет добавлено {receiptItems.length} позиций.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowConfirmation(false)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition"
              >
                Нет
              </button>
              <button
                onClick={handleConfirmSave}
                className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition"
              >
                Да
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
