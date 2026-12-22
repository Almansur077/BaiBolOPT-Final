import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { useCurrency } from '../hooks/useCurrency';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { loadPriceAccessList, hasPriceAccess, type PriceAccessPermission } from '../lib/priceAccess';
import {
  ArrowLeft,
  Package,
  Clock,
  ChevronRight,
  Search,
  Filter,
} from 'lucide-react';
import { statusConfig } from '../lib/constants';

type Order = Database['public']['Tables']['orders']['Row'];

export default function CustomerOrdersPage() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { store } = useStore();
  const currency = useCurrency();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [priceAccessList, setPriceAccessList] = useState<PriceAccessPermission[]>([]);

  useEffect(() => {
    if (user && profile?.role === 'customer') {
      loadOrders();
    } else if (profile && profile.role !== 'customer') {
      navigate('/dashboard');
    }
  }, [user, profile, statusFilter, searchQuery]);

  useEffect(() => {
    // API требует JWT — загружаем только для авторизованных
    if (store?.id && store?.restricted_price_access_enabled && profile) {
      loadPriceAccessList(store.id).then(setPriceAccessList);
    } else {
      setPriceAccessList([]);
    }
  }, [store, profile]);

  async function loadOrders() {
    if (!user || !profile?.phone) return;

    try {
      let query = apiClient
        .from('orders')
        .select('*')
        .eq('customer_phone', profile.phone)
        .order('created_at', { ascending: false });

      if (statusFilter) {
        query = query.eq('status', statusFilter);
      }

      if (searchQuery.trim()) {
        query = query.ilike('order_number', `%${searchQuery}%`);
      }

      const { data, error } = await query.execute();

      if (error) throw error;
      setOrders(data || []);
    } catch (error) {
      console.error('Error loading orders:', error);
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

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              {store?.logo_url ? (
                <img
                  src={store.logo_url}
                  alt={store.name}
                  className="h-12 w-12 object-contain"
                />
              ) : (
                <Package className="w-12 h-12 text-blue-600" />
              )}
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Мои заказы</h1>
                <p className="text-sm text-gray-600">{store?.name}</p>
              </div>
            </div>

            <button
              onClick={() => navigate('/customer/profile')}
              className="px-4 py-2 text-gray-700 hover:text-blue-600 transition flex items-center gap-2"
            >
              <ArrowLeft className="w-5 h-5" />
              <span className="hidden sm:inline">Назад</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-6">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="relative">
                <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Поиск по номеру заказа..."
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                />
              </div>

              <div className="relative">
                <Filter className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none appearance-none"
                >
                  <option value="">Все статусы</option>
                  {Object.entries(statusConfig).map(([key, config]) => (
                    <option key={key} value={key}>
                      {config.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {orders.length === 0 ? (
              <div className="text-center py-12">
                <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Нет заказов</h3>
                <p className="text-gray-600 mb-6">
                  {searchQuery || statusFilter
                    ? 'Попробуйте изменить параметры поиска'
                    : 'Вы еще не сделали ни одного заказа'}
                </p>
                <button
                  onClick={() => {
                    if (store?.restricted_price_access_enabled && !hasPriceAccess(store, profile, priceAccessList)) {
                      alert('У вас нет доступа к ценам. Для просмотра каталога и оформления заказов необходим доступ к ценам. Свяжитесь с нами для получения доступа.');
                      return;
                    }
                    navigate('/');
                  }}
                  className="px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={store?.restricted_price_access_enabled && !hasPriceAccess(store, profile, priceAccessList)}
                >
                  {store?.restricted_price_access_enabled && !hasPriceAccess(store, profile, priceAccessList)
                    ? 'Доступ к каталогу ограничен'
                    : 'Перейти в каталог'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    onClick={() => navigate(`/customer/orders/${order.id}`)}
                    className="flex items-center justify-between p-6 border border-gray-200 rounded-lg hover:bg-gray-50 transition cursor-pointer"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-3">
                        <span className="text-xl font-bold text-gray-900">
                          Заказ #{order.order_number}
                        </span>
                        <span
                          className={`px-3 py-1 text-xs font-medium rounded-full ${
                            statusConfig[order.status as keyof typeof statusConfig]?.color ||
                            'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {statusConfig[order.status as keyof typeof statusConfig]?.label ||
                            order.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                        <div className="flex items-center gap-2 text-gray-600">
                          <Clock className="w-4 h-4" />
                          <span>{new Date(order.created_at).toLocaleDateString('ru-RU')}</span>
                        </div>
                        <div>
                          <span className="text-gray-600">Сумма: </span>
                          <span className="font-semibold text-gray-900">
                            {currency.format(order.total_amount)}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-600">Оплачено: </span>
                          <span className="font-semibold text-green-600">
                            {currency.format(order.paid_amount)}
                          </span>
                        </div>
                      </div>

                      {order.debt_amount > 0 && (
                        <div className="mt-2 text-sm">
                          <span className="text-gray-600">Долг: </span>
                          <span className="font-semibold text-red-600">
                            {currency.format(order.debt_amount)}
                          </span>
                        </div>
                      )}
                    </div>

                    <ChevronRight className="w-6 h-6 text-gray-400 flex-shrink-0 ml-4" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
