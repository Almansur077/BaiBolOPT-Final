import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { useCurrency } from '../hooks/useCurrency';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import {
  ArrowLeft,
  Package,
  Clock,
  CreditCard,
  MapPin,
  Phone,
  User,
  FileText,
  Award,
} from 'lucide-react';
import { statusConfig, paymentMethodLabels } from '../lib/constants';

type Order = Database['public']['Tables']['orders']['Row'];
type OrderItem = Database['public']['Tables']['order_items']['Row'] & {
  product?: {
    image_url: string | null;
  };
};
type Payment = Database['public']['Tables']['payments']['Row'];

const paymentTypeLabels = paymentMethodLabels;

export default function CustomerOrderDetailPage() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { store } = useStore();
  const currency = useCurrency();
  const [order, setOrder] = useState<Order | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (orderId && user && profile?.role === 'customer') {
      loadOrder();
    } else if (profile && profile.role !== 'customer') {
      navigate('/dashboard');
    }
  }, [orderId, user, profile]);

  async function loadOrder() {
    if (!orderId || !profile?.phone) return;

    try {
      const [orderData, itemsData, paymentsData] = await Promise.all([
        apiClient
          .from('orders')
          .select('*')
          .eq('id', orderId)
          .eq('customer_phone', profile.phone)
          .maybeSingle()
          .execute(),
        apiClient
          .from('order_items')
          .select('*, product:products(image_url)')
          .eq('order_id', orderId)
          .execute(),
        apiClient
          .from('payments')
          .select('*')
          .eq('order_id', orderId)
          .order('created_at', { ascending: false })
          .execute(),
      ]);

      if (orderData.data) {
        setOrder(orderData.data);
      } else {
        navigate('/customer/orders');
      }

      if (itemsData.data) setItems(itemsData.data);
      if (paymentsData.data) setPayments(paymentsData.data);
    } catch (error) {
      console.error('Error loading order:', error);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Заказ не найден</h2>
          <button
            onClick={() => navigate('/customer/orders')}
            className="px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition"
          >
            Вернуться к заказам
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate('/customer/orders')}
                className="p-2 hover:bg-gray-100 rounded-lg transition"
              >
                <ArrowLeft className="w-6 h-6" />
              </button>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Заказ #{order.order_number}</h1>
                <p className="text-sm text-gray-600">
                  {new Date(order.created_at).toLocaleString('ru-RU')}
                </p>
              </div>
            </div>

            <span
              className={`px-4 py-2 text-sm font-medium rounded-full ${
                statusConfig[order.status as keyof typeof statusConfig]?.color ||
                'bg-gray-100 text-gray-700'
              }`}
            >
              {statusConfig[order.status as keyof typeof statusConfig]?.label || order.status}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Товары</h2>
              <div className="divide-y divide-gray-200">
                {items.map((item) => (
                  <div key={item.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex gap-4">
                      {item.product?.image_url ? (
                        <img
                          src={item.product.image_url}
                          alt={item.product_name}
                          className="w-20 h-20 object-cover rounded-lg border border-gray-200"
                        />
                      ) : (
                        <div className="w-20 h-20 bg-gray-200 rounded-lg flex items-center justify-center">
                          <Package className="w-8 h-8 text-gray-400" />
                        </div>
                      )}
                      <div className="flex-1">
                        <h3 className="font-semibold text-gray-900">{item.product_name}</h3>
                        <p className="text-sm text-gray-600 mt-1">Артикул: {item.product_sku}</p>
                        <div className="flex items-center justify-between mt-2">
                          <span className="text-sm text-gray-600">
                            {item.quantity} шт × {currency.format(item.price)}
                          </span>
                          <span className="font-bold text-gray-900">
                            {currency.format(item.subtotal)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 pt-6 border-t border-gray-200">
                <div className="space-y-2">
                  {(order as any).subtotal_before_discount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Сумма товаров:</span>
                      <span className="font-medium">{currency.format((order as any).subtotal_before_discount || 0)}</span>
                    </div>
                  )}
                  {(order as any).loyalty_discount_percent > 0 && (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-2 my-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-green-700 flex items-center gap-1">
                          <Award className="w-4 h-4" />
                          Скидка {(order as any).customer_status || 'STANDARD'}:
                        </span>
                        <span className="font-semibold text-green-700">
                          -{currency.format((order as any).loyalty_discount_amount || 0)}
                        </span>
                      </div>
                    </div>
                  )}
                  {(order as any).extra_expenses > 0 && (order as any).customer_chose_extra_expenses && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Доп. расходы:</span>
                      <span className="font-medium">+{currency.format((order as any).extra_expenses || 0)}</span>
                    </div>
                  )}
                  {(order as any).kaspi_commission_amount > 0 && (
                    <div className="flex justify-between text-sm text-orange-700">
                      <span>Комиссия Kaspi:</span>
                      <span className="font-medium">+{currency.format((order as any).kaspi_commission_amount || 0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-lg">
                    <span className="font-semibold text-gray-900">Итого:</span>
                    <span className="font-bold text-gray-900">
                      {currency.format(order.total_amount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Оплачено:</span>
                    <span className="font-semibold text-green-600">
                      {currency.format(order.paid_amount)}
                    </span>
                  </div>
                  {order.debt_amount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Долг:</span>
                      <span className="font-semibold text-red-600">
                        {currency.format(order.debt_amount)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {order.notes && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                <h2 className="text-xl font-bold text-gray-900 mb-4">Примечания</h2>
                <p className="text-gray-700">{order.notes}</p>
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Информация о доставке</h2>
              <div className="space-y-4">
                {(order as any).delivery_method && (
                  <div className="flex items-start gap-3">
                    <Package className="w-5 h-5 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-sm text-gray-600">Способ доставки</p>
                      <p className="font-medium text-gray-900">
                        {(order as any).delivery_method === 'pickup' ? 'Самовывоз' :
                         (order as any).delivery_method === 'courier' ? 'Курьер' :
                         (order as any).delivery_method === 'cargo' ? 'Грузоперевозка' :
                         (order as any).delivery_method}
                      </p>
                    </div>
                  </div>
                )}
                {(order as any).delivery_city && (
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-sm text-gray-600">Город</p>
                      <p className="font-medium text-gray-900">{(order as any).delivery_city}</p>
                    </div>
                  </div>
                )}
                {order.delivery_address && (
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-sm text-gray-600">Адрес доставки</p>
                      <p className="font-medium text-gray-900">{order.delivery_address}</p>
                    </div>
                  </div>
                )}
                {(order as any).delivery_info && (
                  <div className="flex items-start gap-3">
                    <FileText className="w-5 h-5 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-sm text-gray-600">Дополнительная информация</p>
                      <p className="font-medium text-gray-900 whitespace-pre-wrap">{(order as any).delivery_info}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {payments.length > 0 && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                <h2 className="text-xl font-bold text-gray-900 mb-4">История оплат</h2>
                <div className="space-y-3">
                  {payments.map((payment) => (
                    <div
                      key={payment.id}
                      className="flex items-start justify-between p-3 bg-gray-50 rounded-lg"
                    >
                      <div className="flex items-start gap-3">
                        <CreditCard className="w-5 h-5 text-green-600 mt-0.5" />
                        <div>
                          <p className="font-medium text-gray-900">
                            {currency.format(payment.amount)}
                          </p>
                          <p className="text-sm text-gray-600">
                            {paymentTypeLabels[payment.payment_method as keyof typeof paymentTypeLabels]}
                          </p>
                          <p className="text-xs text-gray-500 mt-1">
                            {new Date(payment.created_at).toLocaleString('ru-RU')}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Контакты</h2>
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <User className="w-5 h-5 text-gray-400" />
                  <span className="text-gray-900">{order.customer_name}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="w-5 h-5 text-gray-400" />
                  <a
                    href={`tel:${order.customer_phone}`}
                    className="text-blue-600 hover:text-blue-700"
                  >
                    {order.customer_phone}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
