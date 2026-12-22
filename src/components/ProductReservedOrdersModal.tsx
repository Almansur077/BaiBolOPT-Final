import { useState, useEffect } from 'react';
import { X, Package, ExternalLink, Loader2 } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { statusConfig } from '../lib/constants';

type Product = Database['public']['Tables']['products']['Row'];

interface OrderItem {
  id: string;
  quantity: number;
  order_id: string;
  orders: {
    id: string;
    order_number: string;
    status: string;
    customer_name: string;
    customer_phone: string;
    created_at: string;
  };
}

interface ProductReservedOrdersModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  onOrderClick?: (orderId: string) => void;
}

export default function ProductReservedOrdersModal({
  isOpen,
  onClose,
  product,
  onOrderClick,
}: ProductReservedOrdersModalProps) {
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && product) {
      loadReservedOrders();
    } else {
      setOrderItems([]);
      setError(null);
    }
  }, [isOpen, product]);

  async function loadReservedOrders() {
    if (!product) return;

    setLoading(true);
    setError(null);

    try {
      // Два запроса: бэкенд не поддерживает вложенный select (orders)
      const { data: itemsData, error: itemsError } = await apiClient
        .from('order_items')
        .select('id, quantity, order_id')
        .eq('product_id', product.id)
        .execute();

      if (itemsError) throw itemsError;

      const rawItems = (itemsData || []) as { id: string; quantity: number; order_id: string }[];
      if (rawItems.length === 0) {
        setOrderItems([]);
        return;
      }

      const orderIds = [...new Set(rawItems.map((i) => i.order_id))];
      const { data: ordersData, error: ordersError } = await apiClient
        .from('orders')
        .select('id, order_number, status, customer_name, customer_phone, created_at')
        .eq('store_id', product.store_id)
        .in('id', orderIds)
        .execute();

      if (ordersError) throw ordersError;

      const ordersList = (ordersData || []) as OrderItem['orders'][];
      const orderMap = new Map(ordersList.map((o) => [o.id, o]));

      const reservedStatuses = ['new', 'awaiting_payment', 'in_progress', 'picking'];
      const items: OrderItem[] = rawItems
        .map((item) => {
          const order = orderMap.get(item.order_id);
          if (!order || !reservedStatuses.includes(order.status)) return null;
          return { ...item, orders: order };
        })
        .filter((x): x is OrderItem => x !== null);

      setOrderItems(items);
    } catch (err) {
      console.error('Error loading reserved orders:', err);
      setError(err instanceof Error ? err.message : 'Ошибка при загрузке заказов');
    } finally {
      setLoading(false);
    }
  }

  function handleOrderClick(orderId: string) {
    if (onOrderClick) {
      onOrderClick(orderId);
    }
    onClose();
  }

  if (!isOpen || !product) return null;

  // Группируем по заказам и суммируем количество
  const ordersMap = new Map<string, { order: OrderItem['orders']; totalQuantity: number; items: OrderItem[] }>();
  
  orderItems.forEach((item) => {
    const orderId = item.order_id;
    if (!ordersMap.has(orderId)) {
      ordersMap.set(orderId, {
        order: item.orders,
        totalQuantity: 0,
        items: [],
      });
    }
    const orderData = ordersMap.get(orderId)!;
    orderData.totalQuantity += item.quantity;
    orderData.items.push(item);
  });

  const groupedOrders = Array.from(ordersMap.values());

  return (
    <div 
      className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div 
        className="bg-white rounded-xl shadow-xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <Package className="w-6 h-6 text-blue-600" />
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
                Заказы с товаром на брони
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                {product.name} (Арт: {product.sku})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loading && (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
              <X className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-red-900">Ошибка</p>
                <p className="text-sm text-red-700 mt-1">{error}</p>
              </div>
            </div>
          )}

          {!loading && !error && groupedOrders.length === 0 && (
            <div className="text-center py-12">
              <Package className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <p className="text-gray-600">Нет заказов с забронированным товаром</p>
            </div>
          )}

          {!loading && !error && groupedOrders.length > 0 && (
            <div className="space-y-3">
              {groupedOrders.map(({ order, totalQuantity }) => {
                const statusInfo = statusConfig[order.status as keyof typeof statusConfig] || {
                  label: order.status,
                  color: 'bg-gray-100 text-gray-700',
                };

                return (
                  <div
                    key={order.id}
                    className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition cursor-pointer"
                    onClick={() => handleOrderClick(order.id)}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="font-semibold text-gray-900">
                            Заказ №{order.order_number}
                          </span>
                          <span className={`text-xs font-semibold px-2 py-1 rounded ${statusInfo.color}`}>
                            {statusInfo.label}
                          </span>
                        </div>
                        <div className="space-y-1 text-sm text-gray-600">
                          <div>
                            <span className="font-medium">Клиент:</span> {order.customer_name}
                          </div>
                          <div>
                            <span className="font-medium">Телефон:</span> {order.customer_phone}
                          </div>
                          <div>
                            <span className="font-medium">Количество:</span>{' '}
                            <span className="font-semibold text-blue-600">{totalQuantity} шт</span>
                          </div>
                          <div>
                            <span className="font-medium">Дата:</span>{' '}
                            {new Date(order.created_at).toLocaleString('ru-RU', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                      </div>
                      <div className="flex-shrink-0">
                        <ExternalLink className="w-5 h-5 text-gray-400" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-gray-200 p-4 sm:p-6">
          <button
            onClick={onClose}
            className="w-full bg-gray-100 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-200 transition font-medium"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}

