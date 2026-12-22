import { useEffect, useState } from 'react';
import Layout from '../components/Layout';
import { useStore } from '../contexts/StoreContext';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { statusConfig, paymentMethodLabels } from '../lib/constants';
import { Order, Product } from '../types';
import { useCurrency } from '../hooks/useCurrency';
import { exportToExcel } from '../lib/export';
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
  TrendingUp,
  TrendingDown,
  DollarSign,
  Receipt,
  ShoppingCart,
  Package,
  Users,
  Calendar,
  BarChart3,
  PieChart,
  Filter,
  Download,
  AlertTriangle,
  Target,
  Sparkles,
  ChevronDown,
  ChevronUp,
  X,
  Clock,
} from 'lucide-react';
import { formatDateLocal, getFirstOfMonth, getTodayLocal } from '../lib/date-utils';
import { calculateRFMAnalysis, getRFMSegmentStats, getRFMScoreColor, getRFMScoreIcon, RFMCustomer, RFMSegmentStats } from '../lib/rfm-analysis';
import { calculateDeadStockAnalysis, getDeadStockStats, getRiskLevelColor, getRiskLevelLabel, DeadStockProduct, DeadStockStats } from '../lib/dead-stock-analysis';
import { calculateABCAnalysis } from '../lib/abc-analysis';
import { OrderItem } from '../types';

function toNum(x: unknown): number {
  if (x == null || x === '') return 0;
  const n = Number(x);
  return Number.isFinite(n) ? n : 0;
}

type TabType = 'overview' | 'rfm' | 'deadstock' | 'revenue' | 'abc';

interface AnalyticsData {
  /** Выручка = оплачено с учётом возвратов (paid_amount - return_amount) */
  totalOrderAmount: number;
  /** Оплачено (paid_amount, без вычета возвратов) */
  totalRevenue: number;
  totalDebt: number;
  totalOrders: number;
  totalProducts: number;
  totalCustomers: number;
  averageOrderValue: number;
  revenueGrowth: number;
  ordersGrowth: number;
  topProducts: Array<{
    name: string;
    sku: string;
    quantity: number;
    revenue: number;
  }>;
  topCustomers: Array<{
    name: string;
    phone: string;
    orders: number;
    revenue: number;
  }>;
  revenueByPaymentMethod: Array<{
    method: string;
    methodLabel: string;
    amount: number;
    count: number;
  }>;
  topCategories: Array<{
    category: string;
    quantity: number;
    revenue: number;
  }>;
  dailyRevenue: Array<{
    date: string;
    revenue: number;
    orders: number;
  }>;
  ordersByTimeOfDay: Array<{
    interval: string;
    orders: number;
  }>;
  /** Полный список товаров с выручкой за период (для ABC-анализа) */
  allProductsByRevenue: Array<{
    name: string;
    sku: string;
    quantity: number;
    revenue: number;
  }>;
}

const EMPTY_ANALYTICS_DATA: AnalyticsData = {
  totalOrderAmount: 0,
  totalRevenue: 0,
  totalDebt: 0,
  totalOrders: 0,
  totalProducts: 0,
  totalCustomers: 0,
  averageOrderValue: 0,
  revenueGrowth: 0,
  ordersGrowth: 0,
  topProducts: [],
  topCustomers: [],
  revenueByPaymentMethod: [],
  topCategories: [],
  dailyRevenue: [],
  ordersByTimeOfDay: [],
  allProductsByRevenue: [],
};

export default function AnalyticsPage() {
  const { store, loading: storeLoading } = useStore();
  const currency = useCurrency();
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState(() => getFirstOfMonth());
  const [dateTo, setDateTo] = useState(() => getTodayLocal());
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [paymentFilter, setPaymentFilter] = useState<string>('');
  const [customPaymentMethods, setCustomPaymentMethods] = useState<any[]>([]);
  const [paymentLabels, setPaymentLabels] = useState<Record<string, string>>({ ...paymentMethodLabels });
  const [showFilters, setShowFilters] = useState(false);

  const [rfmCustomers, setRfmCustomers] = useState<RFMCustomer[]>([]);
  const [rfmSegmentStats, setRfmSegmentStats] = useState<RFMSegmentStats[]>([]);
  const [rfmLoading, setRfmLoading] = useState(false);
  const [showRFMDetails, setShowRFMDetails] = useState(true);

  const [deadStockProducts, setDeadStockProducts] = useState<DeadStockProduct[]>([]);
  const [deadStockStats, setDeadStockStats] = useState<DeadStockStats | null>(null);
  const [deadStockLoading, setDeadStockLoading] = useState(false);
  const [showDeadStockDetails, setShowDeadStockDetails] = useState(true);
  const [deadStockMinDays, setDeadStockMinDays] = useState(90);

  useEffect(() => {
    if (!store?.id && !storeLoading) {
      setLoading(false);
      return;
    }
    if (store?.id) {
      loadAnalytics();
    }
  }, [store?.id, storeLoading, dateFrom, dateTo, statusFilter, paymentFilter]);

  useEffect(() => {
    if (store?.id) {
      if (activeTab === 'rfm') {
        loadRFMAnalysis();
      }
      if (activeTab === 'deadstock') {
        loadDeadStockAnalysis();
      }
    }
  }, [store?.id, dateFrom, dateTo, activeTab]);

  // Функции для предзаполнения дат
  const setDatePreset = (preset: 'today' | 'yesterday' | 'week' | 'month' | 'quarter' | 'year') => {
    const today = new Date();
    const to = new Date(today);
    let from = new Date(today);

    switch (preset) {
      case 'today':
        from = new Date(today);
        to.setHours(23, 59, 59, 999);
        break;
      case 'yesterday':
        from.setDate(today.getDate() - 1);
        from.setHours(0, 0, 0, 0);
        to.setDate(today.getDate() - 1);
        to.setHours(23, 59, 59, 999);
        break;
      case 'week':
        from.setDate(today.getDate() - 7);
        from.setHours(0, 0, 0, 0);
        break;
      case 'month':
        from.setDate(1);
        from.setHours(0, 0, 0, 0);
        break;
      case 'quarter':
        const quarter = Math.floor(today.getMonth() / 3);
        from.setMonth(quarter * 3, 1);
        from.setHours(0, 0, 0, 0);
        break;
      case 'year':
        from.setMonth(0, 1);
        from.setHours(0, 0, 0, 0);
        break;
    }

    setDateFrom(formatDateLocal(from));
    setDateTo(formatDateLocal(to));
  };

  async function loadRFMAnalysis() {
    if (!store?.id) return;
    setRfmLoading(true);
    try {
      const customers = await calculateRFMAnalysis(store.id, dateFrom, dateTo);
      setRfmCustomers(customers);
      setRfmSegmentStats(getRFMSegmentStats(customers));
    } catch (error) {
      console.error('Error loading RFM analysis:', error);
    } finally {
      setRfmLoading(false);
    }
  }

  async function loadDeadStockAnalysis() {
    if (!store?.id) return;
    setDeadStockLoading(true);
    try {
      const products = await calculateDeadStockAnalysis(store.id, deadStockMinDays);
      setDeadStockProducts(products);
      setDeadStockStats(getDeadStockStats(products));
    } catch (error) {
      console.error('Error loading dead stock analysis:', error);
    } finally {
      setDeadStockLoading(false);
    }
  }

  async function loadAnalytics() {
    if (!store?.id) return;
    if (dateFrom > dateTo) {
      setLoading(false);
      setData(EMPTY_ANALYTICS_DATA);
      setLoadError(null);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      // Конец периода: исключающая граница (все заказы до конца dateTo включительно)
      const dateToNextDay = new Date(dateTo + 'T12:00:00');
      dateToNextDay.setDate(dateToNextDay.getDate() + 1);
      const dateToExclusive = formatDateLocal(dateToNextDay);

      const [
        customMethodsResult,
        ordersResult,
        previousPeriodResult,
        productsData,
        categoriesData,
      ] = await Promise.all([
        apiClient
          .from('custom_payment_methods')
          .select('id, name, is_active')
          .eq('store_id', store.id)
          .order('sort_order', { ascending: true }),
        apiClient
          .from('orders')
          .select('*')
          .eq('store_id', store.id)
          .gte('created_at', dateFrom)
          .lt('created_at', dateToExclusive),
        apiClient
          .from('orders')
          .select('*')
          .eq('store_id', store.id)
          .gte('created_at', getPreviousPeriodStart())
          .lt('created_at', dateFrom),
        apiClient.from('products').select('id, sku, category_id').eq('store_id', store.id),
        apiClient.from('categories').select('id, name').eq('store_id', store.id),
      ]);

      const customMethods = customMethodsResult.data?.filter(m => m.is_active) || [];
      const updatedLabels = { ...paymentMethodLabels };
      customMethods.forEach(method => {
        updatedLabels[method.id] = method.name;
      });
      setCustomPaymentMethods(customMethods);
      setPaymentLabels(updatedLabels);

      if (ordersResult.error) throw ordersResult.error;
      const allOrders = Array.isArray(ordersResult.data) ? ordersResult.data : [];

      if (allOrders.length === 0) {
        console.warn('[Аналитика] API вернул 0 заказов. Период:', dateFrom, '—', dateTo, '(искл.)', dateToExclusive, 'store_id:', store.id);
        try {
          const totalInStore = await apiClient.from('orders').select('*').eq('store_id', store.id);
          const total = Array.isArray(totalInStore.data) ? totalInStore.data.length : 0;
          if (total > 0) {
            console.warn('[Аналитика] Всего заказов в магазине (без дат):', total, '— проверьте период и даты в БД (created_at).');
          }
        } catch (_) { /* ignore */ }
      }

      // Только завершённые и возвращённые заказы (для выручки)
      let filteredOrders = allOrders.filter(o => o.status === 'completed' || o.status === 'returned');
      if (statusFilter) {
        filteredOrders = filteredOrders.filter(o => o.status === statusFilter);
      }
      if (paymentFilter) {
        filteredOrders = filteredOrders.filter(o => o.payment_method === paymentFilter);
      }

      const orderIds = filteredOrders.map(o => o.id);
      const itemsResult = orderIds.length > 0
        ? await apiClient.from('order_items').select('*').in('order_id', orderIds)
        : { data: [], error: null };

      if (itemsResult.error) throw itemsResult.error;
      const orderItems = itemsResult.data || [];

      const itemsByOrder = new Map<string, OrderItem[]>();
      orderItems.forEach(item => {
        if (!itemsByOrder.has(item.order_id)) {
          itemsByOrder.set(item.order_id, []);
        }
        itemsByOrder.get(item.order_id)!.push(item);
      });

      const ordersWithItems = filteredOrders.map(order => ({
        ...order,
        order_items: itemsByOrder.get(order.id) || []
      }));

      // Фильтруем предыдущий период: только завершённые и возвращённые
      const previousPeriodData = {
        data: previousPeriodResult.data?.filter(o => o.status === 'completed' || o.status === 'returned') || [],
        error: previousPeriodResult.error
      };

      const orders = ordersWithItems as (Order & { order_items: OrderItem[] })[];
      const previousOrders = previousPeriodData.data || [];

      // Выручка = оплачено с учётом возвратов (paid_amount - return_amount)
      const totalOrderAmount = orders.reduce((sum, o) => sum + toNum(o.paid_amount) - toNum((o as any).return_amount), 0);
      const totalRevenue = orders.reduce((sum, o) => sum + toNum(o.paid_amount), 0);
      const totalDebt = orders.reduce((sum, o) => sum + toNum(o.debt_amount), 0);
      const totalOrders = orders.length;
      const previousOrderAmount = previousOrders.reduce((sum: number, o: any) => sum + toNum(o.paid_amount) - toNum(o.return_amount ?? 0), 0);
      const previousRevenue = previousOrders.reduce((sum: number, o: any) => sum + toNum(o.paid_amount), 0);
      const previousOrdersCount = previousOrders.length;

      const revenueGrowth =
        previousOrderAmount > 0 ? ((totalOrderAmount - previousOrderAmount) / previousOrderAmount) * 100 : 0;
      const ordersGrowth =
        previousOrdersCount > 0
          ? ((totalOrders - previousOrdersCount) / previousOrdersCount) * 100
          : 0;

      const uniqueCustomers = new Set(orders.map((o) => o.customer_phone).filter(Boolean)).size;

      const productStats = new Map<
        string,
        { name: string; sku: string; quantity: number; revenue: number }
      >();
      orders.forEach((order) => {
        order.order_items.forEach((item) => {
          const key = item.product_sku;
          const existing = productStats.get(key) || {
            name: item.product_name,
            sku: item.product_sku,
            quantity: 0,
            revenue: 0,
          };
          existing.quantity += toNum(item.quantity);
          existing.revenue += toNum(item.subtotal) || toNum(item.price) * toNum(item.quantity);
          productStats.set(key, existing);
        });
      });

      const allProductsByRevenue = Array.from(productStats.values())
        .sort((a, b) => b.revenue - a.revenue);
      const topProducts = allProductsByRevenue.slice(0, 10);

      const customerStats = new Map<
        string,
        { name: string; phone: string; orders: number; revenue: number }
      >();
      orders.forEach((order) => {
        const key = order.customer_phone;
        const existing = customerStats.get(key) || {
          name: order.customer_name,
          phone: order.customer_phone,
          orders: 0,
          revenue: 0,
        };
        existing.orders += 1;
        existing.revenue += toNum(order.paid_amount) - toNum((order as any).return_amount);
        customerStats.set(key, existing);
      });

      const topCustomers = Array.from(customerStats.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10);

      const paymentMethodStats = new Map<string, { amount: number; count: number }>();
      orders.forEach((order) => {
        const paid = toNum(order.paid_amount);
        if (paid > 0) {
          const method = order.payment_method || 'unknown';
          const existing = paymentMethodStats.get(method) || { amount: 0, count: 0 };
          existing.amount += paid;
          existing.count += 1;
          paymentMethodStats.set(method, existing);
        }
      });

      const revenueByPaymentMethod = Array.from(paymentMethodStats.entries()).map(([method, data]) => ({
        method,
        methodLabel: updatedLabels[method] || method,
        amount: data.amount,
        count: data.count,
      }));

      const categoryStats = new Map<string, { quantity: number; revenue: number }>();
      orders.forEach((order) => {
        order.order_items.forEach((item) => {
          const product = productsData.data?.find(p => p.sku === item.product_sku);
          const categoryId = product?.category_id;
          const category = categoriesData.data?.find(c => c.id === categoryId);
          const categoryName = category?.name || 'Без категории';
          const existing = categoryStats.get(categoryName) || { quantity: 0, revenue: 0 };
          existing.quantity += toNum(item.quantity);
          existing.revenue += toNum(item.subtotal) || toNum(item.price) * toNum(item.quantity);
          categoryStats.set(categoryName, existing);
        });
      });

      const topCategories = Array.from(categoryStats.entries())
        .map(([category, data]) => ({
          category,
          quantity: data.quantity,
          revenue: data.revenue,
        }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5);

      const dailyStats = new Map<string, { revenue: number; orders: number }>();
      orders.forEach((order) => {
        const date = formatDateLocal(new Date(order.created_at));
        const existing = dailyStats.get(date) || { revenue: 0, orders: 0 };
        existing.revenue += toNum(order.paid_amount) - toNum((order as any).return_amount);
        existing.orders += 1;
        dailyStats.set(date, existing);
      });

      const dailyRevenue = Array.from(dailyStats.entries())
        .map(([date, data]) => ({
          date,
          revenue: data.revenue,
          orders: data.orders,
        }))
        .sort((a, b) => a.date.localeCompare(b.date));

      const timeOfDayLabels = [
        '00:00–03:00',
        '03:00–06:00',
        '06:00–09:00',
        '09:00–12:00',
        '12:00–15:00',
        '15:00–18:00',
        '18:00–21:00',
        '21:00–00:00',
      ];
      const timeOfDayCounts = new Array(8).fill(0);
      orders.forEach((order) => {
        const hour = new Date(order.created_at).getHours();
        const index = Math.floor(hour / 3) % 8;
        timeOfDayCounts[index] += 1;
      });
      const ordersByTimeOfDay = timeOfDayLabels.map((interval, index) => ({
        interval,
        orders: timeOfDayCounts[index],
      }));

      let averageOrderValue = totalOrders > 0 ? totalOrderAmount / totalOrders : 0;
      if (totalOrders > 0 && totalOrderAmount === 0) {
        const sumFromItems = orders.reduce((sum, o) => {
          const orderSum = (o.order_items || []).reduce(
            (s: number, i: OrderItem) => s + (toNum(i.subtotal) || toNum(i.price) * toNum(i.quantity)),
            0
          );
          return sum + orderSum;
        }, 0);
        averageOrderValue = sumFromItems / totalOrders;
      }

      if (orders.length > 0 && totalOrderAmount === 0) {
        console.warn(
          '[Аналитика] За период загружено заказов:',
          orders.length,
          '— выручка (paid_amount - return_amount) = 0. Проверьте в БД: SELECT id, paid_amount, return_amount, created_at FROM orders WHERE store_id = ? AND created_at >= ? AND created_at < ?;',
          store.id,
          dateFrom,
          dateToExclusive
        );
      }

      setData({
        totalOrderAmount,
        totalRevenue,
        totalDebt,
        totalOrders,
        totalProducts: productsData.data?.length || 0,
        totalCustomers: uniqueCustomers,
        averageOrderValue,
        revenueGrowth,
        ordersGrowth,
        topProducts,
        topCustomers,
        revenueByPaymentMethod,
        topCategories,
        dailyRevenue,
        ordersByTimeOfDay,
        allProductsByRevenue,
      });
    } catch (error) {
      console.error('Error loading analytics:', error);
      setData(EMPTY_ANALYTICS_DATA);
      setLoadError(error instanceof Error ? error.message : 'Не удалось загрузить данные');
    } finally {
      setLoading(false);
    }
  }

  function getPreviousPeriodStart(): string {
    const from = new Date(dateFrom + 'T12:00:00');
    const to = new Date(dateTo + 'T12:00:00');
    const diff = to.getTime() - from.getTime();
    const previousStart = new Date(from.getTime() - diff);
    return formatDateLocal(previousStart);
  }

  async function exportAnalytics() {
    if (!data) return;

    const metricsData = [
      { 'Метрика': 'Выручка', 'Значение': toNum(data.totalOrderAmount) },
      { 'Метрика': 'Оплачено', 'Значение': toNum(data.totalRevenue) },
      { 'Метрика': 'Количество заказов', 'Значение': data.totalOrders },
      { 'Метрика': 'Средний чек', 'Значение': Math.round(toNum(data.averageOrderValue)) },
      { 'Метрика': 'Рост выручки', 'Значение': Math.round(data.revenueGrowth) + '%' },
      { 'Метрика': 'Рост заказов', 'Значение': Math.round(data.ordersGrowth) + '%' },
      { 'Метрика': 'Всего товаров', 'Значение': data.totalProducts },
      { 'Метрика': 'Всего клиентов', 'Значение': data.totalCustomers },
      { 'Метрика': 'Общая задолженность', 'Значение': toNum(data.totalDebt) },
    ];

    const topProductsData = data.topProducts.map(p => ({
      'Название': p.name,
      'Артикул': p.sku,
      'Количество': toNum(p.quantity),
      'Выручка': toNum(p.revenue),
    }));

    const topCustomersData = data.topCustomers.map(c => ({
      'Клиент': c.name,
      'Телефон': c.phone,
      'Заказов': c.orders,
      'Выручка': toNum(c.revenue),
    }));

    const revenueByPaymentData = data.revenueByPaymentMethod.map(pm => ({
      'Способ оплаты': pm.methodLabel,
      'Сумма': toNum(pm.amount),
      'Количество': pm.count,
    }));

    const topCategoriesData = data.topCategories.map(cat => ({
      'Категория': cat.category,
      'Количество': toNum(cat.quantity),
      'Выручка': toNum(cat.revenue),
    }));

    const dailyRevenueData = data.dailyRevenue.map(day => ({
      'Дата': day.date,
      'Выручка': toNum(day.revenue),
      'Заказов': day.orders,
    }));

    const ordersByTimeOfDayData = data.ordersByTimeOfDay.map(row => ({
      'Интервал': row.interval,
      'Заказов': row.orders,
    }));

    const workbookSheets: Record<string, object[]> = {
      'Метрики': metricsData,
      'Топ товары': topProductsData,
      'Топ клиенты': topCustomersData,
      'Выручка по способам оплаты': revenueByPaymentData,
      'Топ категории': topCategoriesData,
      'Ежедневная выручка': dailyRevenueData,
      'Заказы по времени суток': ordersByTimeOfDayData,
    };

    if (data.allProductsByRevenue?.length > 0) {
      const abc = calculateABCAnalysis(data.allProductsByRevenue);
      const abcData = abc.items.map(row => ({
        'Название': row.name,
        'Артикул': row.sku,
        'Количество': row.quantity,
        'Выручка': toNum(row.revenue),
        'Доля %': (row.share * 100).toFixed(2),
        'Кумулятивная %': (row.cumulativeShare * 100).toFixed(2),
        'Группа': row.group,
      }));
      workbookSheets['ABC анализ'] = abcData;
    }

    await exportToExcel({ Sheets: workbookSheets }, `аналитика-${dateFrom}-${dateTo}`);
  }

  if (loading) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <p className="text-sm text-gray-500">Загрузка аналитики...</p>
        </div>
      </Layout>
    );
  }

  if (!store?.id && !storeLoading) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center py-16 px-4">
          <AlertTriangle className="w-12 h-12 text-amber-500 mb-4" />
          <h2 className="text-lg font-semibold text-gray-900 mb-2">Нет доступа к магазину</h2>
          <p className="text-sm text-gray-600 text-center max-w-md">
            Привяжите аккаунт к магазину, чтобы видеть аналитику и выручку.
          </p>
        </div>
      </Layout>
    );
  }

  const statusLabels: Record<string, string> = Object.fromEntries(
    Object.entries(statusConfig).map(([key, value]) => [key, value.label])
  );

  const tabs = [
    { id: 'overview' as TabType, label: 'Общая аналитика', icon: BarChart3 },
    { id: 'rfm' as TabType, label: 'RFM Анализ', icon: Target },
    { id: 'deadstock' as TabType, label: 'Мёртвый запас', icon: AlertTriangle },
    { id: 'revenue' as TabType, label: 'Динамика выручки', icon: TrendingUp },
    { id: 'abc' as TabType, label: 'ABC анализ', icon: PieChart },
  ];

  return (
    <Layout>
      <div className="space-y-6">
        {/* Заголовок и действия */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Аналитика продаж</h1>
            <p className="text-sm sm:text-base text-gray-600 mt-1">
              Отчеты и статистика по оптовым продажам
            </p>
            {data && (
              <p className="text-xs text-gray-500 mt-1">
                Период: с {dateFrom} по {dateTo}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition flex items-center gap-2"
            >
              <Filter className="w-4 h-4" />
              Фильтры
              {showFilters ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <button
              onClick={exportAnalytics}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              Экспорт
            </button>
          </div>
        </div>

        {loadError && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3" role="alert">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-medium text-amber-900">Ошибка загрузки данных</p>
              <p className="text-sm text-amber-800 mt-1">{loadError}</p>
              <p className="text-xs text-amber-700 mt-2">Проверьте период дат и доступ к API. Ниже отображаются нулевые значения.</p>
            </div>
          </div>
        )}

        {data && data.totalOrders > 0 && data.totalOrderAmount === 0 && !loadError && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 flex items-start gap-3" role="status">
            <AlertTriangle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-medium text-blue-900">Заказов за период: {data.totalOrders}, но выручка 0</p>
              <p className="text-xs text-blue-800 mt-1">
                Выручка = оплачено минус возвраты. Проверьте в БД поля <code className="bg-blue-100 px-1 rounded">paid_amount</code> и <code className="bg-blue-100 px-1 rounded">return_amount</code> для заказов за выбранный период.
              </p>
            </div>
          </div>
        )}

        {data && data.totalOrders === 0 && !loadError && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3" role="status">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-medium text-amber-900">За выбранный период заказов не найдено</p>
            </div>
          </div>
        )}

        {/* Расширенные фильтры */}
        {showFilters && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Фильтры</h3>
              <button
                onClick={() => {
                  setStatusFilter('');
                  setPaymentFilter('');
                  setDatePreset('month');
                }}
                className="text-sm text-gray-600 hover:text-gray-900"
              >
                Сбросить все
              </button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
              {/* Быстрые даты */}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-2">Быстрый выбор периода</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => setDatePreset('today')}
                    className="px-3 py-2 text-xs bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                  >
                    Сегодня
                  </button>
                  <button
                    onClick={() => setDatePreset('week')}
                    className="px-3 py-2 text-xs bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                  >
                    Неделя
                  </button>
                  <button
                    onClick={() => setDatePreset('month')}
                    className="px-3 py-2 text-xs bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                  >
                    Месяц
                  </button>
                  <button
                    onClick={() => setDatePreset('quarter')}
                    className="px-3 py-2 text-xs bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                  >
                    Квартал
                  </button>
                  <button
                    onClick={() => setDatePreset('year')}
                    className="px-3 py-2 text-xs bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                  >
                    Год
                  </button>
                  <button
                    onClick={() => setDatePreset('yesterday')}
                    className="px-3 py-2 text-xs bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                  >
                    Вчера
                  </button>
                </div>
              </div>

              {/* Дата от */}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-2">Дата от</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className={`w-full px-3 py-2 text-sm border rounded-lg outline-none ${
                    dateFrom > dateTo
                      ? 'border-red-400 focus:ring-2 focus:ring-red-500 focus:border-red-500'
                      : 'border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500'
                  }`}
                />
              </div>

              {/* Дата до */}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-2">Дата до</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className={`w-full px-3 py-2 text-sm border rounded-lg outline-none ${
                    dateFrom > dateTo
                      ? 'border-red-400 focus:ring-2 focus:ring-red-500 focus:border-red-500'
                      : 'border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500'
                  }`}
                />
                {dateFrom > dateTo && (
                  <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                    Дата от должна быть меньше даты до
                  </p>
                )}
              </div>

              {/* Статус — только завершённые и возвращённые (для выручки) */}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-2">Статус заказа</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="">Завершён и возврат</option>
                  <option value="completed">{statusConfig.completed?.label ?? 'Завершен'}</option>
                  <option value="returned">{statusConfig.returned?.label ?? 'Возврат товара'}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Способ оплаты */}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-2">Способ оплаты</label>
                <select
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="">Все способы</option>
                  <option value="cash">Наличные</option>
                  <option value="kaspi">Kaspi</option>
                  {customPaymentMethods.map((method) => (
                    <option key={method.id} value={method.id}>{method.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Вкладки */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="border-b border-gray-200">
            <nav className="flex overflow-x-auto -mb-px" aria-label="Tabs">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`
                      flex items-center gap-2 px-6 py-4 text-sm font-medium whitespace-nowrap border-b-2 transition-colors
                      ${activeTab === tab.id
                        ? 'border-blue-600 text-blue-600'
                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                      }
                    `}
                  >
                    <Icon className="w-5 h-5" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Контент вкладок */}
          <div className="p-6">
            {activeTab === 'overview' && <OverviewTab data={data} currency={currency} />}
            {activeTab === 'rfm' && (
              <RFMTab
                rfmCustomers={rfmCustomers}
                rfmSegmentStats={rfmSegmentStats}
                rfmLoading={rfmLoading}
                showRFMDetails={showRFMDetails}
                setShowRFMDetails={setShowRFMDetails}
                currency={currency}
              />
            )}
            {activeTab === 'deadstock' && (
              <DeadStockTab
                deadStockProducts={deadStockProducts}
                deadStockStats={deadStockStats}
                deadStockLoading={deadStockLoading}
                showDeadStockDetails={showDeadStockDetails}
                setShowDeadStockDetails={setShowDeadStockDetails}
                deadStockMinDays={deadStockMinDays}
                setDeadStockMinDays={setDeadStockMinDays}
                loadDeadStockAnalysis={loadDeadStockAnalysis}
                currency={currency}
              />
            )}
            {activeTab === 'revenue' && <RevenueTab data={data} currency={currency} />}
            {activeTab === 'abc' && <ABCTab data={data} currency={currency} />}
          </div>
        </div>
      </div>
    </Layout>
  );
}

// Компонент вкладки "Общая аналитика"
function OverviewTab({ data, currency }: { data: AnalyticsData | null; currency: any }) {
  if (!data) {
    return (
      <div className="text-center py-12 text-gray-400">
        <p className="text-sm">Нет данных для отображения</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Карточки метрик */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
        <MetricCard
          title="Выручка"
          value={data.totalOrderAmount}
          growth={data.revenueGrowth}
          icon={DollarSign}
          gradient="from-blue-500 to-blue-600"
          currency={currency}
        />
        <MetricCard
          title="Оплачено"
          value={data.totalRevenue}
          icon={Receipt}
          gradient="from-emerald-500 to-emerald-600"
          currency={currency}
        />
        <MetricCard
          title="В долг отдано"
          value={data.totalDebt}
          icon={TrendingDown}
          gradient="from-amber-500 to-amber-600"
          currency={currency}
        />
        <MetricCard
          title="Заказов"
          value={data.totalOrders}
          growth={data.ordersGrowth}
          icon={ShoppingCart}
          gradient="from-green-500 to-green-600"
          currency={currency}
          format="number"
        />
        <MetricCard
          title="Клиентов"
          value={data.totalCustomers}
          icon={Users}
          gradient="from-purple-500 to-purple-600"
          currency={currency}
          format="number"
        />
        <MetricCard
          title="Средний чек"
          value={Math.round(data.averageOrderValue)}
          icon={BarChart3}
          gradient="from-orange-500 to-orange-600"
          currency={currency}
        />
      </div>

      {/* Топ товары и клиенты */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <TopProductsCard products={data.topProducts} currency={currency} />
        <TopCustomersCard customers={data.topCustomers} currency={currency} />
      </div>

      {/* Выручка по способам оплаты и категории */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PaymentMethodsCard revenueByPaymentMethod={data.revenueByPaymentMethod} currency={currency} />
        <TopCategoriesCard topCategories={data.topCategories} currency={currency} />
      </div>

      {/* Заказы по времени суток */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <h2 className="text-lg font-bold text-gray-900 mb-1 flex items-center gap-2">
          <Clock className="w-5 h-5 text-indigo-600" />
          Заказы по времени суток
        </h2>
        <p className="text-sm text-gray-500 mb-4">Количество созданных заказов по интервалам по 3 часа (локальное время)</p>
        {!data.ordersByTimeOfDay.length || data.ordersByTimeOfDay.every((d) => d.orders === 0) ? (
          <div className="text-center py-8 text-gray-400">
            <Clock className="w-12 h-12 mx-auto mb-2" />
            <p className="text-sm">Нет данных</p>
          </div>
        ) : (
          <div className="h-56 sm:h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.ordersByTimeOfDay}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <XAxis dataKey="interval" tick={{ fontSize: 11 }} stroke="#6b7280" />
                <YAxis tick={{ fontSize: 11 }} stroke="#6b7280" />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload;
                    return (
                      <div className="bg-white border border-gray-200 rounded-lg shadow-lg px-3 py-2 text-sm">
                        <p className="text-gray-600 font-medium">{item.interval}</p>
                        <p className="text-gray-900 font-semibold">{item.orders} заказов</p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="orders" radius={[4, 4, 0, 0]}>
                  {data.ordersByTimeOfDay.map((_, index) => (
                    <Cell key={index} fill="#6366f1" />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}

// Компонент карточки метрики
function MetricCard({
  title,
  value,
  growth,
  icon: Icon,
  gradient,
  currency,
  format = 'currency',
}: {
  title: string;
  value: number;
  growth?: number;
  icon: any;
  gradient: string;
  currency: any;
  format?: 'currency' | 'number';
}) {
  const displayValue =
    typeof value === 'number' && !isNaN(value)
      ? format === 'number'
        ? value.toLocaleString('ru')
        : currency.format(value)
      : '0';

  return (
    <div className={`bg-gradient-to-br ${gradient} rounded-xl p-5 text-white shadow-lg`}>
      <div className="flex items-center justify-between mb-3">
        <div className="p-2 bg-white/20 rounded-lg">
          <Icon className="w-6 h-6" />
        </div>
        {growth !== undefined && (
          <div
            className={`flex items-center gap-1 text-sm font-medium ${
              growth >= 0 ? 'text-green-200' : 'text-red-200'
            }`}
          >
            {growth >= 0 ? (
              <TrendingUp className="w-4 h-4" />
            ) : (
              <TrendingDown className="w-4 h-4" />
            )}
            {Math.round(Math.abs(growth))}%
          </div>
        )}
      </div>
      <div className="text-lg font-bold mb-1 break-words">
        {displayValue}
      </div>
      <div className="text-white/80 text-sm">{title}</div>
    </div>
  );
}

// Компонент топ товаров
function TopProductsCard({ products, currency }: { products: any[]; currency: any }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
      <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
        <Package className="w-5 h-5 text-blue-600" />
        Топ-10 товаров по выручке
      </h2>
      <div className="space-y-3">
        {products.map((product, index) => {
          const maxRevenue = Math.max(...products.map((p) => p.revenue));
          const percentage = maxRevenue > 0 ? (product.revenue / maxRevenue) * 100 : 0;

          return (
            <div key={product.sku} className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="font-bold text-gray-400 text-xs w-5">#{index + 1}</span>
                  <span className="font-medium text-gray-900 truncate">{product.name}</span>
                  <span className="text-gray-500 text-xs">({product.sku})</span>
                </div>
                <div className="text-right ml-4 flex-shrink-0">
                  <div className="font-bold text-gray-900">{currency.format(product.revenue)}</div>
                  <div className="text-xs text-gray-500">{product.quantity} шт</div>
                </div>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-gradient-to-r from-blue-500 to-blue-600 h-2 rounded-full transition-all"
                  style={{ width: `${percentage}%` }}
                />
              </div>
            </div>
          );
        })}
        {products.length === 0 && (
          <div className="text-center py-8 text-gray-400">
            <Package className="w-12 h-12 mx-auto mb-2" />
            <p className="text-sm">Нет данных о продажах</p>
          </div>
        )}
      </div>
    </div>
  );
}

// Компонент топ клиентов
function TopCustomersCard({ customers, currency }: { customers: any[]; currency: any }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
      <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
        <Users className="w-5 h-5 text-green-600" />
        Топ-10 клиентов
      </h2>
      <div className="space-y-3">
        {customers.map((customer, index) => {
          const maxRevenue = Math.max(...customers.map((c) => c.revenue));
          const percentage = maxRevenue > 0 ? (customer.revenue / maxRevenue) * 100 : 0;

          return (
            <div key={customer.phone} className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="font-bold text-gray-400 text-xs w-5">#{index + 1}</span>
                  <div className="min-w-0">
                    <div className="font-medium text-gray-900 truncate">{customer.name}</div>
                    <div className="text-xs text-gray-500">{customer.phone}</div>
                  </div>
                </div>
                <div className="text-right ml-4 flex-shrink-0">
                  <div className="font-bold text-gray-900">{currency.format(customer.revenue)}</div>
                  <div className="text-xs text-gray-500">{customer.orders} заказов</div>
                </div>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-gradient-to-r from-green-500 to-green-600 h-2 rounded-full transition-all"
                  style={{ width: `${percentage}%` }}
                />
              </div>
            </div>
          );
        })}
        {customers.length === 0 && (
          <div className="text-center py-8 text-gray-400">
            <Users className="w-12 h-12 mx-auto mb-2" />
            <p className="text-sm">Нет данных о клиентах</p>
          </div>
        )}
      </div>
    </div>
  );
}

// Компонент выручки по способам оплаты
function PaymentMethodsCard({ revenueByPaymentMethod, currency }: { revenueByPaymentMethod: any[]; currency: any }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
      <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
        <DollarSign className="w-5 h-5 text-green-600" />
        Выручка по способам оплаты
      </h2>
      <div className="space-y-3">
        {revenueByPaymentMethod.map((item) => {
          const total = revenueByPaymentMethod.reduce((sum, p) => sum + p.amount, 0);
          const percentage = total > 0 ? (item.amount / total) * 100 : 0;

          return (
            <div key={item.method} className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <div className="font-medium text-gray-900">{item.methodLabel}</div>
                <div className="text-right">
                  <div className="font-bold text-gray-900">{currency.format(item.amount)}</div>
                  <div className="text-xs text-gray-500">
                    {item.count} заказов ({Math.round(percentage)}%)
                  </div>
                </div>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-gradient-to-r from-green-500 to-green-600 h-2 rounded-full"
                  style={{ width: `${percentage}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Компонент топ категорий
function TopCategoriesCard({ topCategories, currency }: { topCategories: any[]; currency: any }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
      <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
        <PieChart className="w-5 h-5 text-purple-600" />
        Топ категории по выручке
      </h2>
      <div className="space-y-3">
        {topCategories.map((item, index) => {
          const maxRevenue = Math.max(...topCategories.map((c) => c.revenue));
          const percentage = maxRevenue > 0 ? (item.revenue / maxRevenue) * 100 : 0;

          return (
            <div key={item.category} className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="font-bold text-gray-400 text-xs w-5">#{index + 1}</span>
                  <span className="font-medium text-gray-900 truncate">{item.category}</span>
                </div>
                <div className="text-right ml-4 flex-shrink-0">
                  <div className="font-bold text-gray-900">{currency.format(item.revenue)}</div>
                  <div className="text-xs text-gray-500">{item.quantity} шт</div>
                </div>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-gradient-to-r from-purple-500 to-purple-600 h-2 rounded-full"
                  style={{ width: `${percentage}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Компонент вкладки RFM
function RFMTab({
  rfmCustomers,
  rfmSegmentStats,
  rfmLoading,
  showRFMDetails,
  setShowRFMDetails,
  currency,
}: {
  rfmCustomers: RFMCustomer[];
  rfmSegmentStats: RFMSegmentStats[];
  rfmLoading: boolean;
  showRFMDetails: boolean;
  setShowRFMDetails: (show: boolean) => void;
  currency: any;
}) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">RFM Анализ клиентов</h2>
          <p className="text-sm text-gray-600 mt-1">
            Сегментация клиентов по давности покупки (Recency), частоте (Frequency) и сумме (Monetary)
          </p>
        </div>
        <button
          onClick={() => setShowRFMDetails(!showRFMDetails)}
          className="px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-lg transition flex items-center gap-2"
        >
          {showRFMDetails ? (
            <>
              <ChevronUp className="w-4 h-4" />
              Скрыть детали
            </>
          ) : (
            <>
              <ChevronDown className="w-4 h-4" />
              Показать детали
            </>
          )}
        </button>
      </div>

      {rfmLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      ) : rfmCustomers.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <Target className="w-12 h-12 mx-auto mb-2" />
          <p className="text-sm">Недостаточно данных для RFM анализа</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {rfmSegmentStats.slice(0, 5).map((segment) => (
              <div key={segment.segment} className={`${segment.color} rounded-lg p-4 text-white`}>
                <div className="text-2xl mb-1">{segment.icon}</div>
                <div className="text-xs opacity-90 mb-1">{segment.segment}</div>
                <div className="text-xl font-bold">{segment.count}</div>
                <div className="text-xs opacity-75 mt-1">
                  {currency.format(segment.averageRevenue)} ср. чек
                </div>
              </div>
            ))}
          </div>

          {showRFMDetails && (
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-600">Клиент</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-600">Сегмент</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-600">RFM</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-600">Заказы</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-600">Сумма</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {rfmCustomers.slice(0, 50).map((customer) => (
                      <tr key={customer.phone} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900 truncate">{customer.name}</div>
                          <div className="text-xs text-gray-500">{customer.phone}</div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="text-lg">{getRFMScoreIcon(customer.rfmScore)}</span>
                          <div className="text-xs text-gray-600 truncate">{customer.segment}</div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-block px-2 py-1 rounded text-xs font-bold ${getRFMScoreColor(
                              customer.rfmScore
                            )} text-white`}
                          >
                            {customer.rfmScore}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-gray-900">{customer.totalOrders}</td>
                        <td className="px-4 py-3 text-right font-medium text-gray-900">
                          {currency.format(customer.totalSpent)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="p-4 bg-blue-50 rounded-lg">
            <p className="text-sm text-blue-900">
              <span className="font-semibold">RFM-анализ</span> сегментирует клиентов по давности покупки (Recency),
              частоте (Frequency) и сумме (Monetary). Это помогает персонализировать маркетинг и удерживать ценных клиентов.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

// Компонент вкладки мёртвого запаса
function DeadStockTab({
  deadStockProducts,
  deadStockStats,
  deadStockLoading,
  showDeadStockDetails,
  setShowDeadStockDetails,
  deadStockMinDays,
  setDeadStockMinDays,
  loadDeadStockAnalysis,
  currency,
}: {
  deadStockProducts: DeadStockProduct[];
  deadStockStats: DeadStockStats | null;
  deadStockLoading: boolean;
  showDeadStockDetails: boolean;
  setShowDeadStockDetails: (show: boolean) => void;
  deadStockMinDays: number;
  setDeadStockMinDays: (days: number) => void;
  loadDeadStockAnalysis: () => void;
  currency: any;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Анализ мёртвого запаса</h2>
          <p className="text-sm text-gray-600 mt-1">
            Товары без продаж более {deadStockMinDays} дней замораживают капитал
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600">Без продаж, дней:</label>
            <select
              value={deadStockMinDays}
              onChange={(e) => {
                setDeadStockMinDays(Number(e.target.value));
                setTimeout(loadDeadStockAnalysis, 100);
              }}
              className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none"
            >
              <option value="60">60+</option>
              <option value="90">90+</option>
              <option value="120">120+</option>
              <option value="180">180+</option>
            </select>
          </div>
          <button
            onClick={() => setShowDeadStockDetails(!showDeadStockDetails)}
            className="px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-lg transition flex items-center gap-2"
          >
            {showDeadStockDetails ? (
              <>
                <ChevronUp className="w-4 h-4" />
                Скрыть детали
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" />
                Показать детали
              </>
            )}
          </button>
        </div>
      </div>

      {deadStockLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
        </div>
      ) : !deadStockStats || deadStockProducts.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <Sparkles className="w-12 h-12 mx-auto mb-2" />
          <p className="text-sm">Отличная новость! Нет застоявшихся товаров</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-gradient-to-br from-red-500 to-red-600 rounded-lg p-4 text-white">
              <div className="text-xs opacity-90 mb-1">Критичный риск</div>
              <div className="text-2xl font-bold">{deadStockStats.criticalCount}</div>
              <div className="text-xs opacity-75 mt-1">180+ дней</div>
            </div>
            <div className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-lg p-4 text-white">
              <div className="text-xs opacity-90 mb-1">Высокий риск</div>
              <div className="text-2xl font-bold">{deadStockStats.highCount}</div>
              <div className="text-xs opacity-75 mt-1">120-179 дней</div>
            </div>
            <div className="bg-gradient-to-br from-yellow-500 to-yellow-600 rounded-lg p-4 text-white">
              <div className="text-xs opacity-90 mb-1">Средний риск</div>
              <div className="text-2xl font-bold">{deadStockStats.mediumCount}</div>
              <div className="text-xs opacity-75 mt-1">90-119 дней</div>
            </div>
            <div className="bg-gradient-to-br from-gray-500 to-gray-600 rounded-lg p-4 text-white">
              <div className="text-xs opacity-90 mb-1">Замороженный капитал</div>
              <div className="text-lg font-bold">{currency.format(deadStockStats.totalValue)}</div>
              <div className="text-xs opacity-75 mt-1">{deadStockStats.totalProducts} товаров</div>
            </div>
          </div>

          {showDeadStockDetails && (
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-600">Товар</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-600">Риск</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-600">Остаток</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-600">Сумма</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-600">Дней</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {deadStockProducts.map((product) => (
                      <tr key={product.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900 truncate">{product.name}</div>
                          <div className="text-xs text-gray-500 truncate">{product.sku}</div>
                          <div className="text-xs text-blue-600 mt-1 truncate">{product.recommendation}</div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-block px-2 py-1 rounded text-xs font-bold ${getRiskLevelColor(
                              product.riskLevel
                            )}`}
                          >
                            {getRiskLevelLabel(product.riskLevel)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-gray-900">{product.stockQuantity} шт</td>
                        <td className="px-4 py-3 text-right font-medium text-gray-900">
                          {currency.format(product.stockValue)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="font-bold text-gray-900">{product.daysSinceLastSale}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="p-4 bg-orange-50 rounded-lg">
            <p className="text-sm text-orange-900">
              <span className="font-semibold">Мёртвый запас</span> — товары без продаж более {deadStockMinDays} дней.
              Они замораживают капитал. Рекомендуется провести акцию или ликвидировать.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

// Компонент вкладки ABC анализ товаров
function ABCTab({ data, currency }: { data: AnalyticsData | null; currency: any }) {
  if (!data) {
    return (
      <div className="text-center py-12 text-gray-400">
        <p className="text-sm">Нет данных для отображения</p>
      </div>
    );
  }

  const list = data.allProductsByRevenue || [];
  if (list.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-gray-900">ABC анализ товаров</h2>
          <p className="text-sm text-gray-600 mt-1">
            Классификация товаров по вкладу в выручку: A — до 80%, B — 80–95%, C — остальное
          </p>
        </div>
        <div className="text-center py-12 text-gray-400">
          <PieChart className="w-12 h-12 mx-auto mb-2" />
          <p className="text-sm">Нет данных за выбранный период</p>
        </div>
      </div>
    );
  }

  const abc = calculateABCAnalysis(list);
  const { groupA, groupB, groupC, items, totalRevenue } = abc;

  const groupBadgeClass = (group: 'A' | 'B' | 'C') => {
    if (group === 'A') return 'bg-green-600 text-white';
    if (group === 'B') return 'bg-blue-600 text-white';
    return 'bg-gray-500 text-white';
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900">ABC анализ товаров</h2>
        <p className="text-sm text-gray-600 mt-1">
          Классификация товаров по вкладу в выручку: A — до 80%, B — 80–95%, C — остальное
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="inline-block px-2 py-1 rounded text-xs font-bold bg-green-600 text-white">A</span>
            <span className="text-sm font-medium text-gray-700">Основная выручка</span>
          </div>
          <div className="text-2xl font-bold text-gray-900">{groupA.count}</div>
          <div className="text-xs text-gray-500">товаров</div>
          <div className="mt-2 text-lg font-semibold text-gray-900">{currency.format(groupA.revenue)}</div>
          <div className="text-xs text-gray-500">{totalRevenue > 0 ? (groupA.share * 100).toFixed(1) : 0}% выручки</div>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="inline-block px-2 py-1 rounded text-xs font-bold bg-blue-600 text-white">B</span>
            <span className="text-sm font-medium text-gray-700">Средняя значимость</span>
          </div>
          <div className="text-2xl font-bold text-gray-900">{groupB.count}</div>
          <div className="text-xs text-gray-500">товаров</div>
          <div className="mt-2 text-lg font-semibold text-gray-900">{currency.format(groupB.revenue)}</div>
          <div className="text-xs text-gray-500">{totalRevenue > 0 ? (groupB.share * 100).toFixed(1) : 0}% выручки</div>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="inline-block px-2 py-1 rounded text-xs font-bold bg-gray-500 text-white">C</span>
            <span className="text-sm font-medium text-gray-700">Низкая доля</span>
          </div>
          <div className="text-2xl font-bold text-gray-900">{groupC.count}</div>
          <div className="text-xs text-gray-500">товаров</div>
          <div className="mt-2 text-lg font-semibold text-gray-900">{currency.format(groupC.revenue)}</div>
          <div className="text-xs text-gray-500">{totalRevenue > 0 ? (groupC.share * 100).toFixed(1) : 0}% выручки</div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-600">Название</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-600">Артикул</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-600">Кол-во</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-600">Выручка</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-600">Доля %</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-600">Кумулятивная %</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-600">Группа</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {items.map((row) => (
                <tr key={row.sku} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-gray-900 truncate max-w-[200px]">{row.name}</td>
                  <td className="px-4 py-3 text-gray-600 text-sm">{row.sku}</td>
                  <td className="px-4 py-3 text-right text-gray-900">{row.quantity}</td>
                  <td className="px-4 py-3 text-right font-medium text-gray-900">{currency.format(row.revenue)}</td>
                  <td className="px-4 py-3 text-right text-gray-600">{(row.share * 100).toFixed(2)}</td>
                  <td className="px-4 py-3 text-right text-gray-600">{(row.cumulativeShare * 100).toFixed(2)}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`inline-block px-2 py-1 rounded text-xs font-bold ${groupBadgeClass(row.group)}`}>
                      {row.group}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// Компонент вкладки динамики выручки
function RevenueTab({ data, currency }: { data: AnalyticsData | null; currency: any }) {
  if (!data) {
    return (
      <div className="text-center py-12 text-gray-400">
        <p className="text-sm">Нет данных для отображения</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Динамика выручки по дням</h2>
        <p className="text-sm text-gray-600 mt-1">График показывает ежедневную выручку за выбранный период</p>
      </div>

      {data.dailyRevenue.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <Calendar className="w-12 h-12 mx-auto mb-2" />
          <p className="text-sm">Нет данных за выбранный период</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-4 p-4 bg-gray-50 rounded-lg">
            <div className="text-center">
              <div className="text-xs text-gray-500 mb-1">Всего за период</div>
              <div className="text-lg font-bold text-gray-900">{currency.format(data.totalOrderAmount)}</div>
            </div>
            <div className="text-center border-l border-r border-gray-300">
              <div className="text-xs text-gray-500 mb-1">Средний доход/день</div>
              <div className="text-lg font-bold text-gray-900">
                {currency.format(Math.round(data.totalOrderAmount / data.dailyRevenue.length))}
              </div>
            </div>
            <div className="text-center">
              <div className="text-xs text-gray-500 mb-1">Количество дней</div>
              <div className="text-lg font-bold text-gray-900">{data.dailyRevenue.length}</div>
            </div>
          </div>

          <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
            <p className="md:hidden text-xs text-gray-500 mb-3" role="status">
              Свайп влево для просмотра графика по дням
            </p>
            <div className="h-56 sm:h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.dailyRevenue.map((d) => ({
                    date: new Date(d.date).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }),
                    revenue: d.revenue,
                    orders: d.orders,
                  }))}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#6b7280" />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    stroke="#6b7280"
                    tickFormatter={(v) =>
                      v >= 1e6 ? `${(v / 1e6).toFixed(1)} млн` : v >= 1000 ? `${v / 1000}k` : String(v)
                    }
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const item = payload[0].payload;
                      return (
                        <div className="bg-white border border-gray-200 rounded-lg shadow-lg px-3 py-2 text-sm">
                          <p className="text-gray-600 font-medium">{item.date}</p>
                          <p className="text-gray-900 font-semibold">{currency.format(item.revenue)}</p>
                          <p className="text-gray-500 text-xs mt-1">{item.orders} заказов</p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="revenue" radius={[4, 4, 0, 0]}>
                    {data.dailyRevenue.map((_, index) => (
                      <Cell key={index} fill="#3b82f6" />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-xs text-gray-500 mt-2 text-right">
              Всего за период: <span className="font-semibold text-gray-700">{currency.format(data.totalOrderAmount)}</span>
            </p>
          </div>
        </>
      )}
    </div>
  );
}
