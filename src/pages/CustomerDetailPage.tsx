import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, User, Phone, Calendar, DollarSign, AlertCircle,
  Ban, CheckCircle, MessageCircle, Package, Clock, Award, Shield
} from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import { useCurrency } from '../hooks/useCurrency';

interface CustomerProfile {
  id: string;
  full_name: string;
  phone: string;
  customer_status: string;
  is_blocked: boolean;
  telegram_username: string | null;
  city: string | null;
  created_at: string;
}

interface Order {
  id: string;
  order_number: string;
  status: string;
  total_amount: number;
  paid_amount: number;
  debt_amount: number;
  created_at: string;
  payment_method: string | null;
  delivery_method: string | null;
}

export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { store } = useStore();
  const { format: formatCurrency } = useCurrency();
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [blockLoading, setBlockLoading] = useState(false);
  const [page, setPage] = useState(1);
  const ordersPerPage = 10;

  const [totalOrders, setTotalOrders] = useState(0);
  const [totalSum, setTotalSum] = useState(0);
  const [totalDebt, setTotalDebt] = useState(0);

  useEffect(() => {
    if (id && store) {
      loadCustomerData();
    }
  }, [id, store, page]);

  const loadCustomerData = async () => {
    if (!id || !store) return;

    setLoading(true);
    try {
      const { data: customerData, error: customerError } = await apiClient
        .from('profiles')
        .select('*')
        .eq('id', id)
        .eq('role', 'customer')
        .single()
        .execute();

      if (customerError) throw customerError;
      setCustomer(customerData);

      const { data: allOrdersData, error: statsError } = await apiClient
        .from('orders')
        .select('total_amount, paid_amount, debt_amount, status')
        .eq('customer_id', id)
        .eq('store_id', store.id)
        .execute();

      if (!statsError && allOrdersData) {
        // Фильтруем отмененные заказы на клиенте
        const allOrders = allOrdersData.filter(order => order.status !== 'cancelled');
        setTotalOrders(allOrders.length);
        setTotalSum(allOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0));
        setTotalDebt(allOrders.reduce((sum, o) => sum + Number(o.debt_amount || 0), 0));
      }

      const from = (page - 1) * ordersPerPage;
      const to = from + ordersPerPage - 1;

      const { data: ordersData, error: ordersError } = await apiClient
        .from('orders')
        .select('*')
        .eq('customer_id', id)
        .eq('store_id', store.id)
        .order('created_at', { ascending: false })
        .range(from, to)
        .execute();

      if (ordersError) throw ordersError;
      setOrders(ordersData || []);
    } catch (error) {
      console.error('Error loading customer data:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleBlockStatus = async () => {
    if (!customer) return;

    const confirmed = confirm(
      customer.is_blocked
        ? 'Разблокировать этого клиента?'
        : 'Заблокировать этого клиента? Клиент не сможет оформлять заказы.'
    );

    if (!confirmed) return;

    setBlockLoading(true);
    try {
      const { error } = await apiClient
        .from('profiles')
        .update({ is_blocked: !customer.is_blocked })
        .eq('id', customer.id)
        .execute();

      if (error) throw error;

      setCustomer({ ...customer, is_blocked: !customer.is_blocked });
      alert(customer.is_blocked ? 'Клиент разблокирован' : 'Клиент заблокирован');
    } catch (error) {
      console.error('Error toggling block status:', error);
      alert('Ошибка при изменении статуса блокировки');
    } finally {
      setBlockLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const badges: Record<string, { color: string; label: string }> = {
      new: { color: 'bg-blue-100 text-blue-800', label: 'Новый' },
      awaiting_payment: { color: 'bg-yellow-100 text-yellow-800', label: 'Ожидает оплату' },
      in_progress: { color: 'bg-indigo-100 text-indigo-800', label: 'В работе' },
      picking: { color: 'bg-purple-100 text-purple-800', label: 'Сборка' },
      completed: { color: 'bg-green-100 text-green-800', label: 'Завершен' },
      cancelled: { color: 'bg-red-100 text-red-800', label: 'Отменен' },
      returned: { color: 'bg-orange-100 text-orange-800', label: 'Возврат' },
    };
    const badge = badges[status] || { color: 'bg-gray-100 text-gray-800', label: status };
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.color}`}>
        {badge.label}
      </span>
    );
  };

  const getLoyaltyBadge = (status: string) => {
    const badges: Record<string, { color: string; label: string; icon: string }> = {
      STANDARD: { color: 'bg-gray-100 text-gray-800', label: 'Стандарт', icon: '⭐' },
      BRONZE: { color: 'bg-orange-100 text-orange-800', label: 'Бронза', icon: '🥉' },
      SILVER: { color: 'bg-gray-300 text-gray-800', label: 'Серебро', icon: '🥈' },
      GOLD: { color: 'bg-yellow-100 text-yellow-800', label: 'Золото', icon: '🥇' },
      PLATINUM: { color: 'bg-purple-100 text-purple-800', label: 'Платина', icon: '💎' },
      VIP: { color: 'bg-red-100 text-red-800', label: 'VIP', icon: '👑' },
    };
    const badge = badges[status] || badges.STANDARD;
    return (
      <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${badge.color}`}>
        <span className="mr-1">{badge.icon}</span>
        {badge.label}
      </span>
    );
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };


  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
          <AlertCircle className="w-16 h-16 text-red-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">Клиент не найден</h3>
          <button
            onClick={() => navigate('/customers')}
            className="mt-4 text-blue-600 hover:text-blue-900 font-medium"
          >
            Вернуться к списку клиентов
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto">
      <button
        onClick={() => navigate('/customers')}
        className="mb-6 flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
      >
        <ArrowLeft className="w-5 h-5" />
        <span>Назад к списку клиентов</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="lg:col-span-2 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-start justify-between mb-6">
            <div className="flex items-center gap-4">
              <div className={`h-16 w-16 rounded-full flex items-center justify-center ${customer.is_blocked ? 'bg-red-100' : 'bg-blue-100'}`}>
                {customer.is_blocked ? (
                  <Ban className="w-8 h-8 text-red-600" />
                ) : (
                  <User className="w-8 h-8 text-blue-600" />
                )}
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">{customer.full_name}</h1>
                <div className="flex items-center gap-2 mt-1">
                  <Phone className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-600">{customer.phone}</span>
                </div>
              </div>
            </div>
            {getLoyaltyBadge(customer.customer_status)}
          </div>

          {Boolean(customer.is_blocked) && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-3">
              <Shield className="w-5 h-5 text-red-600 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium text-red-900">Аккаунт заблокирован</p>
                <p className="text-xs text-red-700 mt-1">Клиент не может оформлять новые заказы</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-gray-400" />
              <div>
                <p className="text-xs text-gray-500">Регистрация</p>
                <p className="text-sm font-medium text-gray-900">
                  {new Date(customer.created_at).toLocaleDateString('ru-RU')}
                </p>
              </div>
            </div>

            {customer.telegram_username && (
              <div className="flex items-center gap-3">
                <MessageCircle className="w-5 h-5 text-blue-500" />
                <div>
                  <p className="text-xs text-gray-500">Telegram</p>
                  <p className="text-sm font-medium text-green-600">Подключен</p>
                </div>
              </div>
            )}

            {customer.city && (
              <div className="flex items-center gap-3">
                <span className="text-xl">📍</span>
                <div>
                  <p className="text-xs text-gray-500">Город</p>
                  <p className="text-sm font-medium text-gray-900">{customer.city}</p>
                </div>
              </div>
            )}
          </div>

          <button
            onClick={toggleBlockStatus}
            disabled={blockLoading}
            className={`w-full md:w-auto px-6 py-2 rounded-lg font-medium transition-colors ${
              customer.is_blocked
                ? 'bg-green-600 hover:bg-green-700 text-white'
                : 'bg-red-600 hover:bg-red-700 text-white'
            } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {blockLoading ? (
              'Обработка...'
            ) : customer.is_blocked ? (
              <>
                <CheckCircle className="w-5 h-5 inline mr-2" />
                Разблокировать клиента
              </>
            ) : (
              <>
                <Ban className="w-5 h-5 inline mr-2" />
                Заблокировать клиента
              </>
            )}
          </button>
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-3 mb-4">
              <Package className="w-6 h-6 text-blue-600" />
              <h3 className="text-lg font-semibold text-gray-900">Всего заказов</h3>
            </div>
            <p className="text-3xl font-bold text-gray-900">{totalOrders}</p>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-3 mb-4">
              <DollarSign className="w-6 h-6 text-green-600" />
              <h3 className="text-lg font-semibold text-gray-900">Сумма заказов</h3>
            </div>
            <p className="text-2xl font-bold text-green-600">{formatCurrency(totalSum)}</p>
          </div>

          {totalDebt > 0 && (
            <div className="bg-white rounded-lg shadow-sm border border-red-200 p-6">
              <div className="flex items-center gap-3 mb-4">
                <AlertCircle className="w-6 h-6 text-red-600" />
                <h3 className="text-lg font-semibold text-gray-900">Общий долг</h3>
              </div>
              <p className="text-2xl font-bold text-red-600">{formatCurrency(totalDebt)}</p>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
          <Clock className="w-6 h-6 text-blue-600" />
          История заказов
        </h2>

        {orders.length === 0 ? (
          <div className="text-center py-12">
            <Package className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">У клиента пока нет заказов</p>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Номер</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Дата</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Статус</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Сумма</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Оплачено</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Долг</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Действия</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {orders.map((order) => (
                    <tr key={order.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        #{order.order_number}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {formatDate(order.created_at)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">{getStatusBadge(order.status)}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {formatCurrency(order.total_amount)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-green-600">
                        {formatCurrency(order.paid_amount)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-red-600">
                        {formatCurrency(order.debt_amount)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <button
                          onClick={() => navigate(`/orders/${order.id}`)}
                          className="text-blue-600 hover:text-blue-900 font-medium"
                        >
                          Открыть
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden space-y-4">
              {orders.map((order) => (
                <div key={order.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-semibold text-gray-900">#{order.order_number}</span>
                    {getStatusBadge(order.status)}
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Дата:</span>
                      <span className="text-gray-900">{formatDate(order.created_at)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Сумма:</span>
                      <span className="font-medium text-gray-900">{formatCurrency(order.total_amount)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Оплачено:</span>
                      <span className="text-green-600">{formatCurrency(order.paid_amount)}</span>
                    </div>
                    {order.debt_amount > 0 && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Долг:</span>
                        <span className="text-red-600 font-medium">{formatCurrency(order.debt_amount)}</span>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => navigate(`/orders/${order.id}`)}
                    className="mt-3 w-full bg-primary-600 text-white px-4 py-2 rounded-lg hover:bg-primary-700 transition-colors text-sm font-medium"
                  >
                    Открыть заказ
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-6 flex items-center justify-between">
              <button
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page === 1}
                className="px-4 py-2 border border-gray-300 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
              >
                Назад
              </button>
              <span className="text-sm text-gray-600">Страница {page}</span>
              <button
                onClick={() => setPage(page + 1)}
                disabled={orders.length < ordersPerPage}
                className="px-4 py-2 border border-gray-300 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
              >
                Вперед
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
