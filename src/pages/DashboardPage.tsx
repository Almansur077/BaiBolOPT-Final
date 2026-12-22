import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { apiClient } from '../lib/api-client';
import PickerActions from '../components/PickerActions';
import { useCurrency } from '../hooks/useCurrency';
import { statusConfig } from '../lib/constants';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  Package,
  ShoppingCart,
  Users,
  Clock,
  CheckCircle,
  Bot,
  Settings,
  Warehouse,
  TrendingUp,
  BarChart3,
} from 'lucide-react';

interface Stats {
  totalOrders: number;
  todayOrders: number;
  pendingOrders: number;
  completedOrders: number;
}

interface DailySales {
  date: string;
  revenue: number;
}

interface Order {
  id: string;
  order_number: string;
  customer_name: string;
  status: string;
  total_amount: number;
  created_at: string;
}

interface AnalyticsSummary {
  revenue: number;
  orders: number;
  avgCheck: number;
}

export default function DashboardPage() {
  const { profile } = useAuth();
  const { store, loading: storeLoading } = useStore();
  
  // Используем useCurrency с защитой от ошибок
  const currency = useCurrency();
  const [stats, setStats] = useState<Stats>({
    totalOrders: 0,
    todayOrders: 0,
    pendingOrders: 0,
    completedOrders: 0,
  });
  const [orders, setOrders] = useState<Order[]>([]);
  const [dailySales, setDailySales] = useState<DailySales[]>([]);
  const [analyticsSummary, setAnalyticsSummary] = useState<AnalyticsSummary>({ revenue: 0, orders: 0, avgCheck: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Панель — BaiBolOPT';
    return () => {
      document.title = 'BaiBolOPT';
    };
  }, []);

  useEffect(() => {
    if (store?.id) {
      loadStats();
    }
  }, [store?.id]);

  useEffect(() => {
    if (!store?.id) return;

    const interval = setInterval(() => {
      loadStats();
    }, 30000);

    const handleVisibilityChange = () => {
      if (!document.hidden && store?.id) {
        loadStats();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [store?.id]);

  async function loadStats() {
    if (!store?.id) return;

    try {
      setError(null);

      // Один запрос вместо трёх: все нужные поля для статистики, графика и списка
      const result = await apiClient
        .from('orders')
        .select('id, order_number, customer_name, status, total_amount, created_at')
        .eq('store_id', store.id)
        .order('created_at', { ascending: false })
        .execute();

      const allOrders = result.data || [];
      const ordersExcludingCancelled = allOrders.filter((o) => o.status !== 'cancelled');
      const newOrdersCount = allOrders.filter((o) => o.status === 'new').length;
      const pendingOrders = ordersExcludingCancelled.filter((o) =>
        ['new', 'awaiting_payment', 'in_progress', 'picking'].includes(o.status)
      ).length;
      const completedOrders = ordersExcludingCancelled.filter((o) => o.status === 'completed').length;

      const last7Days = Array.from({ length: 7 }, (_, i) => {
        const date = new Date();
        date.setDate(date.getDate() - (6 - i));
        date.setHours(0, 0, 0, 0);
        return date;
      });
      // Ключ даты в локальной таймзоне (YYYY-MM-DD) без зависимости от локали
      const toLocalDateKey = (d: Date): string => {
        if (Number.isNaN(d.getTime())) return '';
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      };
      // Аналитика за последние 30 дней (для блока на дашборде)
      const cutoff30 = new Date();
      cutoff30.setDate(cutoff30.getDate() - 30);
      cutoff30.setHours(0, 0, 0, 0);
      const ordersLast30 = allOrders.filter((o) => {
        if (o.status === 'cancelled') return false;
        const created = new Date(o.created_at).getTime();
        return created >= cutoff30.getTime();
      });
      const revenue30 = ordersLast30.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
      const count30 = ordersLast30.length;
      setAnalyticsSummary({
        revenue: revenue30,
        orders: count30,
        avgCheck: count30 > 0 ? revenue30 / count30 : 0,
      });
      const salesByDay = last7Days.map(date => {
        const dateKey = toLocalDateKey(date);
        const dayOrders = allOrders.filter(order => {
          if (order.status !== 'completed') return false;
          const orderDate = new Date(order.created_at);
          const orderKey = toLocalDateKey(orderDate);
          return orderKey !== '' && orderKey === dateKey;
        });

        return {
          date: date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }),
          revenue: dayOrders.reduce((sum, order) => sum + (Number(order.total_amount) || 0), 0)
        };
      });

      setStats({
        totalOrders: ordersExcludingCancelled.length,
        todayOrders: newOrdersCount,
        pendingOrders,
        completedOrders,
      });

      setDailySales(salesByDay);
      setOrders(allOrders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить данные');
    } finally {
      setLoading(false);
    }
  }

  const statsCards = [
    {
      title: 'Всего заказов',
      value: stats.totalOrders,
      icon: ShoppingCart,
      color: 'bg-blue-500',
      show: true,
      to: '/orders',
    },
    {
      title: 'Новые заказы',
      value: stats.todayOrders,
      icon: Clock,
      color: 'bg-green-500',
      show: true,
      to: '/orders?status=new',
    },
    {
      title: 'В обработке',
      value: stats.pendingOrders,
      icon: Users,
      color: 'bg-yellow-500',
      show: true,
      to: '/orders',
    },
    {
      title: 'Завершено',
      value: stats.completedOrders,
      icon: CheckCircle,
      color: 'bg-teal-500',
      show: true,
      to: '/orders?status=completed',
    },
  ].filter((card) => card.show);

  const isSeller = profile?.role === 'seller';
  const isManager = profile?.role === 'manager';
  const canSeeRevenue = isSeller || isManager;
  const canSeeCatalog = profile?.role !== 'picker';

  if (profile?.role === 'picker') {
    return (
      <Layout>
        {error && !loading && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center justify-between gap-4 mb-6">
            <p className="text-red-800 text-sm sm:text-base">{error}</p>
            <button
              type="button"
              onClick={() => loadStats()}
              className="flex-shrink-0 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition text-sm font-medium"
            >
              Повторить
            </button>
          </div>
        )}
        {loading ? (
          <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6 animate-pulse">
            <div className="h-6 w-48 bg-gray-200 rounded mb-4" />
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 bg-gray-100 rounded-lg" />
              ))}
            </div>
          </div>
        ) : (
          <PickerActions orders={orders} />
        )}
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
            Добро пожаловать, {profile?.full_name}
          </h1>
          <p className="text-sm sm:text-base text-gray-600 mt-2">
            Обзор вашего магазина и статистика
          </p>
        </div>

        {error && !loading && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center justify-between gap-4">
            <p className="text-red-800 text-sm sm:text-base">{error}</p>
            <button
              type="button"
              onClick={() => loadStats()}
              className="flex-shrink-0 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition text-sm font-medium"
            >
              Повторить
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 sm:p-4 animate-pulse"
                >
                  <div className="flex items-center justify-between">
                    <div className="min-w-0 flex-1 mr-2 space-y-1.5">
                      <div className="h-3 w-14 bg-gray-200 rounded" />
                      <div className="h-5 w-10 bg-gray-200 rounded" />
                    </div>
                    <div className="h-8 w-8 sm:h-9 sm:w-9 bg-gray-200 rounded-md flex-shrink-0" />
                  </div>
                </div>
              ))
            : statsCards.map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.title}
                    to={card.to}
                    className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 sm:p-4 hover:shadow-md transition no-underline cursor-pointer"
                    aria-label={`${card.title}: ${card.value}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1 mr-2">
                        <p className="text-xs font-medium text-gray-600 truncate">{card.title}</p>
                        <p className="text-base sm:text-lg font-bold text-gray-900 mt-0.5 sm:mt-1 break-words">{card.value}</p>
                      </div>
                      <div className={`${card.color} p-1.5 sm:p-2 rounded-md flex-shrink-0`}>
                        <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                      </div>
                    </div>
                  </Link>
                );
              })}
        </div>

        {canSeeRevenue && dailySales.length > 0 && (
          <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
            <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-4">Выручка за последние 7 дней</h2>
            <div className="h-56 sm:h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailySales} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#6b7280" />
                  <YAxis tick={{ fontSize: 11 }} stroke="#6b7280" tickFormatter={(v) => (v >= 1000 ? `${v / 1000}k` : String(v))} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const item = payload[0].payload;
                      return (
                        <div className="bg-white border border-gray-200 rounded-lg shadow-lg px-3 py-2 text-sm">
                          <p className="text-gray-600 font-medium">{item.date}</p>
                          <p className="text-gray-900 font-semibold">{currency.format(item.revenue)}</p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="revenue" radius={[4, 4, 0, 0]}>
                    {dailySales.map((_, index) => (
                      <Cell key={index} fill="#10b981" />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-xs text-gray-500 mt-2 text-right">
              Всего за период: <span className="font-semibold text-gray-700">{currency.format(dailySales.reduce((s, d) => s + (Number(d.revenue) || 0), 0))}</span>
            </p>
          </div>
        )}

        {(isSeller || isManager) && (
          <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
            <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-4">Аналитика</h2>
            <p className="text-sm text-gray-600 mb-4">За последние 30 дней</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div className="p-3 rounded-lg bg-gray-50 border border-gray-100">
                <p className="text-xs font-medium text-gray-600">Выручка</p>
                <p className="text-lg font-bold text-gray-900 mt-0.5">{currency.format(analyticsSummary.revenue)}</p>
              </div>
              <div className="p-3 rounded-lg bg-gray-50 border border-gray-100">
                <p className="text-xs font-medium text-gray-600">Заказов</p>
                <p className="text-lg font-bold text-gray-900 mt-0.5">{analyticsSummary.orders}</p>
              </div>
              <div className="p-3 rounded-lg bg-gray-50 border border-gray-100">
                <p className="text-xs font-medium text-gray-600">Средний чек</p>
                <p className="text-lg font-bold text-gray-900 mt-0.5">{currency.format(analyticsSummary.avgCheck)}</p>
              </div>
            </div>
            <Link
              to="/analytics"
              className="inline-block text-sm font-medium text-blue-600 hover:text-blue-700 no-underline"
            >
              Подробнее →
            </Link>
          </div>
        )}

        {(isSeller || isManager) && orders.length > 0 && (
          <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
            <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-4 sm:mb-6">Последние заказы</h2>
            <div className="space-y-2">
              {orders.slice(0, 7).map((order) => {
                const statusInfo = statusConfig[order.status as keyof typeof statusConfig];
                const statusLabel = statusInfo?.label ?? order.status;
                const statusColor = statusInfo?.color ?? 'bg-gray-100 text-gray-700';
                return (
                  <Link
                    key={order.id}
                    to={`/orders/${order.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-gray-200 hover:bg-gray-50 hover:border-gray-300 transition no-underline text-gray-900"
                  >
                    <div className="min-w-0 flex-1 flex items-center gap-2 sm:gap-3">
                      <span className="font-semibold text-sm sm:text-base truncate">#{order.order_number}</span>
                      <span className="text-sm text-gray-600 truncate">{order.customer_name || '—'}</span>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-4 flex-shrink-0">
                      <span className={`text-xs font-medium px-2 py-0.5 rounded ${statusColor}`}>{statusLabel}</span>
                      <span className="text-sm font-semibold text-gray-900">{currency.format(order.total_amount ?? 0)}</span>
                      <span className="text-xs text-gray-500">
                        {new Date(order.created_at).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
            <Link
              to="/orders"
              className="inline-block mt-4 text-sm font-medium text-blue-600 hover:text-blue-700 no-underline"
            >
              Все заказы →
            </Link>
          </div>
        )}

        <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-5">
          <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-3">Быстрые действия</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
            <Link
              to="/orders"
              className="flex items-center gap-2 p-3 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50/50 transition no-underline"
              aria-label="Перейти к заказам"
            >
              <ShoppingCart className="w-5 h-5 text-blue-600 flex-shrink-0" />
              <span className="font-medium text-sm text-gray-900 truncate">Заказы</span>
            </Link>
            {canSeeCatalog && (
              <Link
                to="/catalog"
                className="flex items-center gap-2 p-3 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50/50 transition no-underline"
                aria-label="Перейти в каталог"
              >
                <Package className="w-5 h-5 text-blue-600 flex-shrink-0" />
                <span className="font-medium text-sm text-gray-900 truncate">Каталог</span>
              </Link>
            )}
            {(isSeller || isManager || profile?.role === 'picker') && (
              <Link
                to="/inventory"
                className="flex items-center gap-2 p-3 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50/50 transition no-underline"
                aria-label="Перейти на склад"
              >
                <Warehouse className="w-5 h-5 text-blue-600 flex-shrink-0" />
                <span className="font-medium text-sm text-gray-900 truncate">Склад</span>
              </Link>
            )}
            {(isSeller || isManager) && (
              <>
                <Link
                  to="/analytics"
                  className="flex items-center gap-2 p-3 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50/50 transition no-underline"
                  aria-label="Перейти в аналитику"
                >
                  <TrendingUp className="w-5 h-5 text-blue-600 flex-shrink-0" />
                  <span className="font-medium text-sm text-gray-900 truncate">Аналитика</span>
                </Link>
                <Link
                  to="/reports"
                  className="flex items-center gap-2 p-3 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50/50 transition no-underline"
                  aria-label="Перейти в отчёты"
                >
                  <BarChart3 className="w-5 h-5 text-blue-600 flex-shrink-0" />
                  <span className="font-medium text-sm text-gray-900 truncate">Отчёты</span>
                </Link>
                <Link
                  to="/ai-analytics"
                  className="flex items-center gap-2 p-3 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50/50 transition no-underline"
                  aria-label="Перейти в AI Аналитику"
                >
                  <Bot className="w-5 h-5 text-blue-600 flex-shrink-0" />
                  <span className="font-medium text-sm text-gray-900 truncate">AI Аналитика</span>
                </Link>
              </>
            )}
            {isSeller && (
              <Link
                to="/settings"
                className="flex items-center gap-2 p-3 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50/50 transition no-underline"
                aria-label="Перейти в настройки магазина"
              >
                <Settings className="w-5 h-5 text-blue-600 flex-shrink-0" />
                <span className="font-medium text-sm text-gray-900 truncate">Настройки</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
