import { useState, useEffect } from 'react';
import { X, Plus, Trash2, Search, AlertCircle } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import { useCurrency } from '../hooks/useCurrency';
import { Database } from '../lib/database.types';
import { sendTelegramNotification, formatOrderUpdatedNotification } from '../lib/telegram';
import { deliveryMethodLabels, paymentMethodLabels } from '../lib/constants';

type Order = Database['public']['Tables']['orders']['Row'];
type OrderItem = Database['public']['Tables']['order_items']['Row'];
type Product = Database['public']['Tables']['products']['Row'] & {
  product_variants?: Array<{ id: string; name: string; price_adjustment: number }>;
};

interface EditOrderModalProps {
  order: Order;
  orderItems: OrderItem[];
  onClose: () => void;
  onSave: () => void;
}

interface EditableItem {
  id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  variant_id?: string | null;
  variant_name?: string | null;
  price: number;
  quantity: number;
  subtotal: number;
}

export default function EditOrderModal({ order, orderItems, onClose, onSave }: EditOrderModalProps) {
  const { store } = useStore();
  const currency = useCurrency();
  const [loading, setLoading] = useState(false);
  
  // Определяем начальное значение способа оплаты (только kaspi, cash и кастомные из настроек магазина)
  const getInitialPaymentMethod = () => {
    if (order.payment_method) {
      if (order.payment_method.startsWith('custom_')) {
        return order.payment_method.replace('custom_', '');
      }
      if (['kaspi', 'cash'].includes(order.payment_method)) {
        return order.payment_method;
      }
      // Старые заказы могли иметь другие значения — считаем кастомным по id
      return order.payment_method;
    }
    return order.payment_method || '';
  };
  
  const [paymentMethod, setPaymentMethod] = useState(getInitialPaymentMethod());
  const [customerCity, setCustomerCity] = useState(order.customer_city || '');
  const [deliveryMethod, setDeliveryMethod] = useState(order.delivery_method || '');
  const [items, setItems] = useState<EditableItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showProductSearch, setShowProductSearch] = useState(false);
  const [customPaymentMethods, setCustomPaymentMethods] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    loadProducts();
    loadCustomPaymentMethods();

    const editableItems: EditableItem[] = orderItems.map(item => ({
      id: item.id,
      product_id: item.product_id!,
      product_name: item.product_name,
      product_sku: item.product_sku,
      variant_id: item.product_variant_id,
      variant_name: item.product_variant_name,
      price: Number(item.price),
      quantity: item.quantity,
      subtotal: Number(item.subtotal),
    }));
    setItems(editableItems);
    
    // Обновляем способ оплаты и доставки при изменении заказа
    setPaymentMethod(getInitialPaymentMethod());
    setCustomerCity(order.customer_city || '');
    // Нормализуем доставку: только pickup и cargo (старые заказы с "delivery" показываем как cargo)
    const dm = order.delivery_method || '';
    setDeliveryMethod(dm === 'pickup' || dm === 'cargo' ? dm : dm === 'delivery' ? 'cargo' : dm);
  }, [order, orderItems]);

  const loadProducts = async () => {
    if (!store) return;

    const { data } = await apiClient
      .from('products')
      .select(`
        *,
        product_variants (id, name, price_adjustment)
      `)
      .eq('store_id', store.id)
      .eq('is_active', true)
      .order('name', { ascending: true })
      .execute();

    if (data) setProducts(data as any);
  };

  const loadCustomPaymentMethods = async () => {
    if (!store) return;

    const { data } = await apiClient
      .from('custom_payment_methods')
      .select('id, name')
      .eq('store_id', store.id)
      .eq('is_active', true)
      .execute();

    if (data) setCustomPaymentMethods(data);
  };

  // Функция для определения, является ли способ оплаты кастомным
  const isCustomPaymentMethod = (method: string): boolean => {
    return customPaymentMethods.some(m => m.id === method);
  };

  // Функция для получения значения payment_method для сохранения (kaspi, cash или custom_<id>)
  const getPaymentMethodValue = (): string | null => {
    if (!paymentMethod) return null;
    if (['kaspi', 'cash'].includes(paymentMethod)) {
      return paymentMethod;
    }
    if (isCustomPaymentMethod(paymentMethod)) {
      return `custom_${paymentMethod}`;
    }
    return paymentMethod;
  };


  const addProduct = (product: Product, variantId?: string) => {
    const variant = product.product_variants?.find(v => v.id === variantId);
    const price = Number(product.price) + (variant?.price_adjustment || 0);

    const newItem: EditableItem = {
      id: `temp-${Date.now()}`,
      product_id: product.id,
      product_name: product.name,
      product_sku: product.sku,
      variant_id: variantId || null,
      variant_name: variant?.name || null,
      price,
      quantity: 1,
      subtotal: price,
    };

    setItems([...items, newItem]);
    setShowProductSearch(false);
    setSearchQuery('');
  };

  const updateItemQuantity = (itemId: string, quantity: number) => {
    if (quantity < 1) return;

    setItems(items.map(item => {
      if (item.id === itemId) {
        return {
          ...item,
          quantity,
          subtotal: item.price * quantity,
        };
      }
      return item;
    }));
  };

  const removeItem = (itemId: string) => {
    if (items.length === 1) {
      alert('Нельзя удалить все товары из заказа');
      return;
    }
    setItems(items.filter(item => item.id !== itemId));
  };

  const calculateTotal = () => {
    return Math.ceil(items.reduce((sum, item) => sum + item.subtotal, 0));
  };

  const handleSave = async () => {
    if (items.length === 0) {
      alert('Заказ должен содержать хотя бы один товар');
      return;
    }

    setLoading(true);

    try {
      // Рассчитываем сумму товаров
      // ВАЖНО: Эта сумма не включает комиссии, дополнительные расходы и скидки
      // Для полного пересчета нужно использовать RPC функцию на бэкенде
      const itemsSubtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
      
      // Пока используем простой расчет суммы товаров
      // TODO: Добавить пересчет комиссий и дополнительных расходов на основе новой суммы товаров
      const totalAmount = Math.ceil(itemsSubtotal);

      const paymentMethodValue = getPaymentMethodValue();

      await apiClient
        .from('orders')
        .update({
          payment_method: paymentMethodValue,
          customer_city: customerCity || null,
          delivery_method: deliveryMethod || null,
          total_amount: totalAmount,
        })
        .eq('id', order.id)
        .execute();

      const existingItemIds = orderItems.map(i => i.id);
      const currentItemIds = items.filter(i => !String(i.id).startsWith('temp-')).map(i => i.id);
      const itemsToDelete = existingItemIds.filter(id => !currentItemIds.includes(id));

      // Return stock and release reserve for deleted items
      if (itemsToDelete.length > 0 && store?.auto_deduct_inventory) {
        for (const itemId of itemsToDelete) {
          const deletedItem = orderItems.find(oi => oi.id === itemId);
          if (deletedItem && deletedItem.product_id) {
            const { data: product } = await apiClient
              .from('products')
              .select('stock_quantity, reserved_quantity')
              .eq('id', deletedItem.product_id)
              .single()
              .execute();

            if (product) {
              const updates = {
                reserved_quantity: Math.max(0, (product.reserved_quantity ?? 0) - deletedItem.quantity),
              } as { reserved_quantity: number; stock_quantity?: number };
              if (!deletedItem.product_variant_id) {
                updates.stock_quantity = (product.stock_quantity ?? 0) + deletedItem.quantity;
              }
              await apiClient
                .from('products')
                .update(updates)
                .eq('id', deletedItem.product_id)
                .execute();
            }
            if (deletedItem.product_variant_id) {
              const { data: variant } = await apiClient
                .from('product_variants')
                .select('stock_quantity')
                .eq('id', deletedItem.product_variant_id)
                .single()
                .execute();
              if (variant) {
                await apiClient
                  .from('product_variants')
                  .update({ stock_quantity: (variant.stock_quantity ?? 0) + deletedItem.quantity })
                  .eq('id', deletedItem.product_variant_id)
                  .execute();
              }
            }
          }
        }

        await apiClient
          .from('order_items')
          .delete()
          .in('id', itemsToDelete)
          .execute();
      }

      // Handle quantity changes for existing items — adjust stock and reserve
      if (store?.auto_deduct_inventory) {
        for (const item of items) {
          if (!String(item.id).startsWith('temp-')) {
            const originalItem = orderItems.find(oi => oi.id === item.id);
            if (originalItem && originalItem.quantity !== item.quantity) {
              const quantityDiff = item.quantity - originalItem.quantity;

              const { data: product } = await apiClient
                .from('products')
                .select('stock_quantity, reserved_quantity')
                .eq('id', item.product_id)
                .single()
                .execute();

              if (product) {
                const updates = {
                  reserved_quantity: Math.max(0, (product.reserved_quantity ?? 0) + quantityDiff),
                } as { reserved_quantity: number; stock_quantity?: number };
                if (!item.variant_id) {
                  updates.stock_quantity = Math.max(0, (product.stock_quantity ?? 0) - quantityDiff);
                }
                await apiClient
                  .from('products')
                  .update(updates)
                  .eq('id', item.product_id)
                  .execute();
              }
              if (item.variant_id) {
                const { data: variant } = await apiClient
                  .from('product_variants')
                  .select('stock_quantity')
                  .eq('id', item.variant_id)
                  .single()
                  .execute();
                if (variant) {
                  await apiClient
                    .from('product_variants')
                    .update({
                      stock_quantity: Math.max(0, (variant.stock_quantity ?? 0) - quantityDiff),
                    })
                    .eq('id', item.variant_id)
                    .execute();
                }
              }
            }
          }
        }
      }

      // Update or insert items
      for (const item of items) {
        if (String(item.id).startsWith('temp-')) {
          // New item — deduct stock and add reserve (same as at order creation)
          if (store?.auto_deduct_inventory) {
            const { data: product } = await apiClient
              .from('products')
              .select('stock_quantity, reserved_quantity')
              .eq('id', item.product_id)
              .single()
              .execute();

            if (product) {
              await apiClient
                .from('products')
                .update({
                  reserved_quantity: (product.reserved_quantity ?? 0) + item.quantity,
                  ...(item.variant_id
                    ? {}
                    : { stock_quantity: Math.max(0, (product.stock_quantity ?? 0) - item.quantity) }),
                })
                .eq('id', item.product_id)
                .execute();
            }
            if (item.variant_id) {
              const { data: variant } = await apiClient
                .from('product_variants')
                .select('stock_quantity')
                .eq('id', item.variant_id)
                .single()
                .execute();
              if (variant) {
                await apiClient
                  .from('product_variants')
                  .update({
                    stock_quantity: Math.max(0, (variant.stock_quantity ?? 0) - item.quantity),
                  })
                  .eq('id', item.variant_id)
                  .execute();
              }
            }
          }

          await apiClient
            .from('order_items')
            .insert({
              order_id: order.id,
              product_id: item.product_id,
              product_name: item.product_name,
              product_sku: item.product_sku,
              product_variant_id: item.variant_id,
              product_variant_name: item.variant_name,
              price: item.price,
              quantity: item.quantity,
              subtotal: item.subtotal,
            })
            .execute();
        } else {
          await apiClient
            .from('order_items')
            .update({
              quantity: item.quantity,
              subtotal: item.subtotal,
            })
            .eq('id', item.id)
            .execute();
        }
      }

      // Отправка уведомления покупателю об изменении заказа
      if (store?.id && order.customer_id) {
        try {
          // Проверяем, есть ли у покупателя Telegram
          const { data: customerChat } = await apiClient
            .from('customer_chat_ids')
            .select('chat_id, is_active')
            .eq('store_id', store.id)
            .eq('user_id', order.customer_id)
            .eq('is_active', true)
            .maybeSingle()
            .execute();

          if (customerChat?.chat_id) {
            // Определяем изменения для уведомления
            const changes: string[] = [];
            
            if (paymentMethodValue !== order.payment_method) {
              changes.push('Изменен способ оплаты');
            }
            if (customerCity !== order.customer_city) {
              changes.push('Изменен город клиента');
            }
            if (deliveryMethod !== order.delivery_method) {
              changes.push('Изменен способ доставки');
            }
            if (items.length !== orderItems.length) {
              changes.push(`Изменено количество товаров: ${orderItems.length} → ${items.length}`);
            }
            if (totalAmount !== Number(order.total_amount)) {
              changes.push(`Изменена сумма заказа: ${currency.format(Number(order.total_amount))} → ${currency.format(totalAmount)}`);
            }
            
            // Формируем ссылку на накладную
            // Используем публичный API endpoint с телефоном клиента для доступа
            const phoneParam = encodeURIComponent(order.customer_phone || '');
            const invoiceUrl = `${window.location.origin}/invoice/${order.id}?phone=${phoneParam}`;
            
            // Отправляем уведомление
            await sendTelegramNotification({
              storeId: store.id,
              eventType: 'order_updated',
              message: formatOrderUpdatedNotification(
                order.order_number,
                invoiceUrl,
                order.customer_name,
                changes.length > 0 ? changes : ['Заказ был изменен']
              ),
              userId: order.customer_id,
            });
          }
        } catch (notificationError) {
          // Не прерываем сохранение, если уведомление не отправилось
          console.error('Error sending order update notification:', notificationError);
        }
      }

      onSave();
      onClose();
    } catch (error) {
      console.error('Error updating order:', error);
      alert('Ошибка при сохранении изменений');
    } finally {
      setLoading(false);
    }
  };

  const filteredProducts = products.filter(p =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.sku.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalAmount = calculateTotal();

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900">
            Редактирование заказа {order.order_number}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-blue-900">
              <p className="font-medium mb-1">Важно:</p>
              <ul className="list-disc list-inside space-y-1">
                <li>При изменении товаров пересчитывается общая сумма заказа</li>
                <li>Изменения вступят в силу сразу после сохранения</li>
                <li>История изменений сохраняется</li>
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Способ оплаты
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">Не указан</option>
                <option value="kaspi">{paymentMethodLabels.kaspi}</option>
                <option value="cash">{paymentMethodLabels.cash}</option>
                {customPaymentMethods.map(method => (
                  <option key={method.id} value={method.id}>{method.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Город клиента
              </label>
              <input
                type="text"
                value={customerCity}
                onChange={(e) => setCustomerCity(e.target.value)}
                placeholder="Не указан"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Способ доставки
              </label>
              <select
                value={deliveryMethod}
                onChange={(e) => setDeliveryMethod(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">Не указан</option>
                <option value="pickup">{deliveryMethodLabels.pickup}</option>
                <option value="cargo">{deliveryMethodLabels.cargo}</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">Товары в заказе</h3>
              <button
                onClick={() => setShowProductSearch(!showProductSearch)}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm"
              >
                <Plus className="w-4 h-4" />
                Добавить товар
              </button>
            </div>

            {showProductSearch && (
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-4">
                <div className="relative mb-3">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Поиск товара..."
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                <div className="max-h-60 overflow-y-auto space-y-2">
                  {filteredProducts.map(product => (
                    <div key={product.id} className="bg-white border border-gray-200 rounded p-3">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <p className="font-medium text-gray-900">{product.name}</p>
                          <p className="text-sm text-gray-600">{product.sku} • {currency.format(Number(product.price))}</p>
                          {product.stock_quantity !== undefined && (
                            <p className="text-xs text-gray-500">На складе: {product.stock_quantity} шт</p>
                          )}
                        </div>
                        {product.product_variants && product.product_variants.length > 0 ? (
                          <div className="flex flex-col gap-1">
                            {product.product_variants.map(variant => (
                              <button
                                key={variant.id}
                                onClick={() => addProduct(product, variant.id)}
                                className="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 transition whitespace-nowrap"
                              >
                                + {variant.name}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <button
                            onClick={() => addProduct(product)}
                            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm"
                          >
                            Добавить
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {filteredProducts.length === 0 && (
                    <p className="text-center text-gray-600 py-4">Товары не найдены</p>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-3">
              {items.map((item) => (
                <div key={item.id} className="bg-white border border-gray-200 rounded-lg p-4">
                  <div className="flex items-start gap-4">
                    <div className="flex-1">
                      <p className="font-medium text-gray-900">{item.product_name}</p>
                      <p className="text-sm text-gray-600">{item.product_sku}</p>
                      {item.variant_name && (
                        <span className="inline-block px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-xs mt-1">
                          {item.variant_name}
                        </span>
                      )}
                      <p className="text-sm text-gray-900 mt-1">
                        {currency.format(item.price)} × {item.quantity} = {currency.format(item.subtotal)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => updateItemQuantity(item.id, item.quantity - 1)}
                        disabled={item.quantity <= 1}
                        className="w-8 h-8 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        value={item.quantity}
                        onChange={(e) => updateItemQuantity(item.id, parseInt(e.target.value) || 1)}
                        min="1"
                        className="w-16 text-center border border-gray-300 rounded py-1"
                      />
                      <button
                        onClick={() => updateItemQuantity(item.id, item.quantity + 1)}
                        className="w-8 h-8 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-50"
                      >
                        +
                      </button>
                      <button
                        onClick={() => removeItem(item.id)}
                        className="ml-2 p-2 text-red-600 hover:bg-red-50 rounded transition"
                        title="Удалить"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mt-4">
              <div className="flex items-center justify-between text-lg font-bold">
                <span>Сумма товаров:</span>
                <span>{currency.format(totalAmount)}</span>
              </div>
              {Number(order.total_amount) !== totalAmount && (
                <div className="mt-2 space-y-1">
                  <p className="text-sm text-amber-600">
                    Было: {currency.format(Number(order.total_amount))}
                  </p>
                  <p className="text-xs text-gray-500">
                    ⚠️ Итоговая сумма может отличаться из-за комиссий, скидок и дополнительных расходов
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 p-6 border-t border-gray-200">
          <button
            onClick={onClose}
            disabled={loading}
            className="px-6 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition font-medium disabled:opacity-50"
          >
            Отмена
          </button>
          <button
            onClick={handleSave}
            disabled={loading || items.length === 0}
            className="px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Сохранение...' : 'Сохранить изменения'}
          </button>
        </div>
      </div>
    </div>
  );
}
