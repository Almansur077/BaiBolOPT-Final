import { useState, useEffect } from 'react';
import { FileText, Download, BadgeDollarSign, Users, Filter, TrendingUp, ChevronLeft, ChevronRight, DollarSign } from 'lucide-react';
import Layout from '../components/Layout';
import { useStore } from '../contexts/StoreContext';
import { apiClient } from '../lib/api-client';
import { useCurrency } from '../hooks/useCurrency';
import { exportToExcel } from '../lib/export';
import { getOrderStatusLabel, getPaymentMethodLabel } from '../lib/localization';
import { getFirstOfMonth, getTodayLocal } from '../lib/date-utils';

type TabType = 'revenue' | 'debt' | 'conversion' | 'margin';

interface RevenueData {
  order_number: string;
  customer_name: string;
  customer_phone: string;
  total_amount: number;
  paid_amount: number;
  payment_method: string;
  status: string;
  created_at: string;
  return_amount?: number;
}

interface DebtData {
  order_number: string;
  customer_name: string;
  customer_phone: string;
  total_amount: number;
  paid_amount: number;
  debt_amount: number;
  created_at: string;
  status: string;
  payment_method: string;
  return_amount?: number;
}

interface MonthlyConversionData {
  month: string;
  newOrders: number;
  inProgressOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  conversionRate: number;
}

interface MarginData {
  order_number: string;
  product_name: string;
  product_sku: string;
  quantity: number;
  price: number;
  cost_price: number;
  revenue: number; // price * quantity
  cost: number; // cost_price * quantity
  margin: number; // revenue - cost
  margin_percent: number; // (margin / revenue) * 100
  order_date: string;
}

export default function ReportsPage() {
  const { store } = useStore();
  const { format: formatPrice } = useCurrency();
  const [activeTab, setActiveTab] = useState<TabType>('revenue');
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  const [revenueData, setRevenueData] = useState<RevenueData[]>([]);
  const [debtData, setDebtData] = useState<DebtData[]>([]);
  const [conversionData, setConversionData] = useState<MonthlyConversionData[]>([]);
  const [marginData, setMarginData] = useState<MarginData[]>([]);

  const [paymentMethods, setPaymentMethods] = useState<Array<{ name: string; label: string }>>([]);
  const [orderStatuses, setOrderStatuses] = useState<string[]>([]);
  const [customPaymentMethods, setCustomPaymentMethods] = useState<Array<{ id: string; name: string }>>([]);

  const [revenueFilters, setRevenueFilters] = useState({
    startDate: getFirstOfMonth(),
    endDate: getTodayLocal(),
    paymentMethod: 'all',
    status: 'all',
  });

  const [debtFilters, setDebtFilters] = useState({
    startDate: '',
    endDate: '',
    customerSearch: '',
    minDebt: '',
    paymentMethod: 'all',
    status: 'all',
  });

  const [revenuePage, setRevenuePage] = useState(1);
  const [debtPage, setDebtPage] = useState(1);
  const [marginPage, setMarginPage] = useState(1);
  const ITEMS_PER_PAGE = 50;

  const [conversionFilters, setConversionFilters] = useState({
    startDate: (() => {
      const d = new Date();
      d.setMonth(0, 1);
      return `${d.getFullYear()}-01-01`;
    })(),
    endDate: getTodayLocal(),
  });

  const [marginFilters, setMarginFilters] = useState({
    startDate: getFirstOfMonth(),
    endDate: getTodayLocal(),
  });

  useEffect(() => {
    if (store?.id) {
      loadCustomPaymentMethods();
    }
  }, [store?.id]);

  useEffect(() => {
    if (store?.id) {
      loadOrdersMeta();
    }
  }, [customPaymentMethods, store?.id]);

  async function loadCustomPaymentMethods() {
    if (!store?.id) return;

    try {
      const methodsResult = await apiClient
        .from('custom_payment_methods')
        .select('*')
        .eq('store_id', store.id);

      const data = methodsResult.data?.filter(m => m.is_active) || [];

      if (data) {
        setCustomPaymentMethods(data);
      }
    } catch (error) {
      console.error('Error loading custom payment methods:', error);
    }
  }

  useEffect(() => {
    if (store?.id && activeTab === 'revenue') {
      handleLoadRevenueReport();
    }
    if (store?.id && activeTab === 'margin') {
      handleLoadMarginReport();
    }
  }, [store?.id, activeTab]);

  useEffect(() => {
    if (store?.id && activeTab === 'debt') {
      handleLoadDebtReport();
    }
  }, [store?.id, activeTab]);

  useEffect(() => {
    if (store?.id && activeTab === 'conversion') {
      handleLoadConversionReport();
    }
  }, [store?.id, activeTab]);

  useEffect(() => {
    if (!store?.id) setInitialLoading(false);
  }, [store?.id]);

  /** Один запрос за заказами: из результата получаем и статусы, и способы оплаты (убирает дублирующий запрос). */
  async function loadOrdersMeta() {
    if (!store?.id) return;

    try {
      const ordersResult = await apiClient
        .from('orders')
        .select('*')
        .eq('store_id', store.id);

      if (ordersResult.error) throw ordersResult.error;

      const orders: Array<{ status: string; payment_method?: string | null }> = ordersResult.data || [];

      const uniqueStatuses: string[] = [...new Set(orders.map(o => o.status))];
      setOrderStatuses(uniqueStatuses);

      const paymentMethodValues: string[] = [
        ...new Set(
          orders
            .filter(o => o.payment_method != null)
            .map(o => o.payment_method as string)
        ),
      ];
      const methods = paymentMethodValues.map(method => ({
        name: method,
        label: getPaymentMethodLabel(method, customPaymentMethods),
      }));
      setPaymentMethods(methods);
    } catch (error) {
      console.error('Error loading orders meta (statuses & payment methods):', error);
    }
  }

  async function handleLoadRevenueReport() {
    if (!store?.id) return;
    setLoading(true);

    try {
      const ordersResult = await apiClient
        .from('orders')
        .select('*')
        .eq('store_id', store.id)
        .gte('created_at', `${revenueFilters.startDate}T00:00:00`)
        .lte('created_at', `${revenueFilters.endDate}T23:59:59`)
        .order('created_at', { ascending: false });

      if (ordersResult.error) throw ordersResult.error;

      // Только завершённые и возвращённые заказы (для выручки), включая все заказы
      let data = ordersResult.data?.filter(o => o.status === 'completed' || o.status === 'returned') || [];

      if (revenueFilters.paymentMethod !== 'all') {
        data = data.filter(o => o.payment_method === revenueFilters.paymentMethod);
      }

      if (revenueFilters.status !== 'all') {
        data = data.filter(o => o.status === revenueFilters.status);
      }

      setRevenueData(data || []);
      setRevenuePage(1);
    } catch (error) {
      console.error('Error loading revenue report:', error);
      alert('Ошибка при загрузке отчета по выручке');
    } finally {
      setLoading(false);
      setInitialLoading(false);
    }
  }

  async function handleLoadDebtReport() {
    if (!store?.id) return;
    setLoading(true);

    try {
      let query = apiClient
        .from('orders')
        .select('*')
        .eq('store_id', store.id);
      if (debtFilters.startDate) {
        query = query.gte('created_at', `${debtFilters.startDate}T00:00:00`);
      }
      if (debtFilters.endDate) {
        query = query.lte('created_at', `${debtFilters.endDate}T23:59:59`);
      }
      const ordersResult = await query.order('created_at', { ascending: false });

      if (ordersResult.error) throw ordersResult.error;

      // Фильтруем на клиенте (долг, не отменён, поиск, мин. долг)
      let data = ordersResult.data?.filter(o =>
        o.total_amount > 0 &&
        o.status !== 'cancelled'
      ) || [];

      if (debtFilters.paymentMethod !== 'all') {
        data = data.filter(o => o.payment_method === debtFilters.paymentMethod);
      }

      if (debtFilters.status !== 'all') {
        data = data.filter(o => o.status === debtFilters.status);
      }

      let filteredData = (data || [])
        .filter(order => order.customer_name && order.customer_name.trim() !== '')
        .map(order => {
          const returnAmount = order.return_amount || 0;

          let adjustedTotal = order.total_amount;
          let adjustedPaid = order.paid_amount || 0;

          if (order.status === 'returned') {
            adjustedTotal = order.total_amount - returnAmount;
            adjustedPaid = (order.paid_amount || 0) - returnAmount;
          }

          return {
            ...order,
            total_amount: adjustedTotal,
            paid_amount: adjustedPaid,
            debt_amount: adjustedTotal - adjustedPaid,
          };
        })
        .filter(order => order.debt_amount > 0);

      if (debtFilters.customerSearch) {
        const search = debtFilters.customerSearch.toLowerCase();
        filteredData = filteredData.filter(
          order =>
            order.customer_name.toLowerCase().includes(search) ||
            order.customer_phone.includes(search)
        );
      }

      if (debtFilters.minDebt) {
        const minDebt = parseFloat(debtFilters.minDebt);
        if (!isNaN(minDebt)) {
          filteredData = filteredData.filter(order => order.debt_amount >= minDebt);
        }
      }

      setDebtData(filteredData);
      setDebtPage(1);
    } catch (error) {
      console.error('Error loading debt report:', error);
      alert('Ошибка при загрузке отчета по долгам');
    } finally {
      setLoading(false);
      setInitialLoading(false);
    }
  }

  async function handleLoadConversionReport() {
    if (!store?.id) return;
    setLoading(true);

    try {
      const ordersResult = await apiClient
        .from('orders')
        .select('*')
        .eq('store_id', store.id)
        .gte('created_at', `${conversionFilters.startDate}T00:00:00`)
        .lte('created_at', `${conversionFilters.endDate}T23:59:59`)
        .order('created_at', { ascending: true });

      if (ordersResult.error) throw ordersResult.error;
      const data = ordersResult.data || [];

      const monthlyData = new Map<string, { new: number; inProgress: number; completed: number; cancelled: number }>();

      (data || []).forEach(order => {
        const date = new Date(order.created_at);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

        if (!monthlyData.has(monthKey)) {
          monthlyData.set(monthKey, { new: 0, inProgress: 0, completed: 0, cancelled: 0 });
        }

        const stats = monthlyData.get(monthKey)!;
        if (order.status === 'new') stats.new++;
        else if (order.status === 'in_progress' || order.status === 'picking') stats.inProgress++;
        else if (order.status === 'completed') stats.completed++;
        else if (order.status === 'cancelled') stats.cancelled++;
      });

      const result: MonthlyConversionData[] = Array.from(monthlyData.entries()).map(([month, stats]) => {
        const totalOrders = stats.new + stats.inProgress + stats.completed + stats.cancelled;
        const conversionRate = totalOrders > 0 ? (stats.completed / totalOrders) * 100 : 0;

        return {
          month,
          newOrders: stats.new,
          inProgressOrders: stats.inProgress,
          completedOrders: stats.completed,
          cancelledOrders: stats.cancelled,
          conversionRate: Math.round(conversionRate),
        };
      });

      setConversionData(result);
    } catch (error) {
      console.error('Error loading conversion report:', error);
      alert('Ошибка при загрузке отчета по конверсии');
    } finally {
      setLoading(false);
      setInitialLoading(false);
    }
  }

  async function handleExportRevenueReport() {
    const data = revenueData.map(order => ({
      'Номер заказа': order.order_number,
      'Клиент': order.customer_name,
      'Телефон': order.customer_phone,
      'Сумма заказа': Math.round(order.total_amount),
      'Сумма возврата': Math.round(order.return_amount || 0),
      'Оплачено': Math.round((order.paid_amount || 0) - (order.return_amount || 0)),
      'Способ оплаты': getPaymentMethodLabel(order.payment_method, customPaymentMethods, (order as any).custom_payment_method_id),
      'Статус': getOrderStatusLabel(order.status),
      'Дата': new Date(order.created_at).toLocaleString('ru-RU'),
    }));

    await exportToExcel(data, `отчет-по-выручке-${new Date().toISOString().split('T')[0]}`);
  }

  async function handleExportDebtReport() {
    const data = debtData.map(order => ({
      'Номер заказа': order.order_number,
      'Клиент': order.customer_name,
      'Телефон': order.customer_phone,
      'Сумма заказа': Math.round(order.total_amount),
      'Сумма возврата': Math.round(order.return_amount || 0),
      'Оплачено': Math.round(order.paid_amount),
      'Долг': Math.round(order.debt_amount),
      'Статус': getOrderStatusLabel(order.status),
      'Способ оплаты': getPaymentMethodLabel(order.payment_method, customPaymentMethods, (order as any).custom_payment_method_id),
      'Дата': new Date(order.created_at).toLocaleString('ru-RU'),
    }));

    await exportToExcel(data, `отчет-по-долгам-${new Date().toISOString().split('T')[0]}`);
  }

  async function handleExportConversionReport() {
    const data = conversionData.map(item => ({
      'Месяц': item.month,
      'Новые': item.newOrders,
      'В обработке': item.inProgressOrders,
      'Завершено': item.completedOrders,
      'Отменено': item.cancelledOrders,
      'Конверсия (%)': item.conversionRate,
    }));

    await exportToExcel(data, `отчет-по-конверсии-${new Date().toISOString().split('T')[0]}`);
  }

  async function handleLoadMarginReport() {
    if (!store?.id) return;
    setLoading(true);

    try {
      // Загружаем заказы за период
      const ordersResult = await apiClient
        .from('orders')
        .select('id, order_number, created_at')
        .eq('store_id', store.id)
        .gte('created_at', `${marginFilters.startDate}T00:00:00`)
        .lte('created_at', `${marginFilters.endDate}T23:59:59`)
        .in('status', ['completed', 'in_progress', 'picking'])
        .order('created_at', { ascending: false });

      if (ordersResult.error) throw ordersResult.error;

      const orders = ordersResult.data || [];
      const orderIds = orders.map(o => o.id);

      if (orderIds.length === 0) {
        setMarginData([]);
        return;
      }

      // Загружаем позиции заказов
      const orderItemsResult = await apiClient
        .from('order_items')
        .select('*')
        .in('order_id', orderIds);

      if (orderItemsResult.error) throw orderItemsResult.error;

      const orderItems = orderItemsResult.data || [];
      const orderMap = new Map(orders.map(o => [o.id, o]));

      // Формируем данные для отчета
      const marginDataList: MarginData[] = orderItems
        .filter(item => item.cost_price > 0) // Только позиции с указанной себестоимостью
        .map(item => {
          const order = orderMap.get(item.order_id);
          const revenue = item.price * item.quantity;
          const cost = item.cost_price * item.quantity;
          const margin = revenue - cost;
          const marginPercent = revenue > 0 ? (margin / revenue) * 100 : 0;

          return {
            order_number: order?.order_number || '',
            product_name: item.product_name,
            product_sku: item.product_sku,
            quantity: item.quantity,
            price: item.price,
            cost_price: item.cost_price,
            revenue,
            cost,
            margin,
            margin_percent: Math.round(marginPercent),
            order_date: order?.created_at || item.created_at,
          };
        })
        .sort((a, b) => new Date(b.order_date).getTime() - new Date(a.order_date).getTime());

      setMarginData(marginDataList);
      setMarginPage(1);
    } catch (error) {
      console.error('Error loading margin report:', error);
      alert('Ошибка при загрузке отчета по марже');
    } finally {
      setLoading(false);
      setInitialLoading(false);
    }
  }

  async function handleExportMarginReport() {
    const data = marginData.map(item => ({
      'Номер заказа': item.order_number,
      'Товар': item.product_name,
      'Артикул': item.product_sku,
      'Количество': item.quantity,
      'Цена': Math.round(item.price),
      'Себестоимость': Math.round(item.cost_price),
      'Выручка': Math.round(item.revenue),
      'Себестоимость (итого)': Math.round(item.cost),
      'Маржа': Math.round(item.margin),
      'Маржинальность (%)': item.margin_percent,
      'Дата заказа': new Date(item.order_date).toLocaleString('ru-RU'),
    }));

    await exportToExcel(data, `отчет-по-марже-${new Date().toISOString().split('T')[0]}`);
  }

  const totalRevenue = revenueData.reduce((sum, order) => sum + ((order.paid_amount || 0) - (order.return_amount || 0)), 0);
  const totalOrders = revenueData.length;

  const totalDebt = debtData.reduce((sum, order) => sum + order.debt_amount, 0);
  const uniqueDebtors = new Set(debtData.map(order => order.customer_phone)).size;

  const paginatedRevenueData = revenueData.slice(
    (revenuePage - 1) * ITEMS_PER_PAGE,
    revenuePage * ITEMS_PER_PAGE
  );
  const revenueTotalPages = Math.ceil(revenueData.length / ITEMS_PER_PAGE);

  const paginatedDebtData = debtData.slice(
    (debtPage - 1) * ITEMS_PER_PAGE,
    debtPage * ITEMS_PER_PAGE
  );
  const debtTotalPages = Math.ceil(debtData.length / ITEMS_PER_PAGE);

  const paginatedMarginData = marginData.slice(
    (marginPage - 1) * ITEMS_PER_PAGE,
    marginPage * ITEMS_PER_PAGE
  );
  const marginTotalPages = Math.ceil(marginData.length / ITEMS_PER_PAGE);

  if (initialLoading) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
          <p className="text-sm text-gray-500">Загрузка отчетов...</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-4 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900">Отчеты</h1>
            <p className="text-xs sm:text-sm lg:text-base text-gray-600 mt-1 sm:mt-2">
              Аналитика выручки и задолженностей
            </p>
          </div>
        </div>

        <div className="flex gap-1 sm:gap-2 border-b border-gray-200 overflow-x-auto">
          <button
            onClick={() => setActiveTab('revenue')}
            className={`px-3 sm:px-4 py-2 sm:py-3 text-xs sm:text-sm font-medium border-b-2 transition whitespace-nowrap ${
              activeTab === 'revenue'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            <div className="flex items-center gap-1 sm:gap-2">
              <BadgeDollarSign className="w-4 h-4 sm:w-5 sm:h-5" />
              <span>Выручка</span>
            </div>
          </button>
          <button
            onClick={() => setActiveTab('debt')}
            className={`px-3 sm:px-4 py-2 sm:py-3 text-xs sm:text-sm font-medium border-b-2 transition whitespace-nowrap ${
              activeTab === 'debt'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            <div className="flex items-center gap-1 sm:gap-2">
              <Users className="w-4 h-4 sm:w-5 sm:h-5" />
              <span>Долги</span>
            </div>
          </button>
          <button
            onClick={() => setActiveTab('conversion')}
            className={`px-3 sm:px-4 py-2 sm:py-3 text-xs sm:text-sm font-medium border-b-2 transition whitespace-nowrap ${
              activeTab === 'conversion'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            <div className="flex items-center gap-1 sm:gap-2">
              <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5" />
              <span>Конверсия</span>
            </div>
          </button>
          <button
            onClick={() => setActiveTab('margin')}
            className={`px-3 sm:px-4 py-2 sm:py-3 text-xs sm:text-sm font-medium border-b-2 transition whitespace-nowrap ${
              activeTab === 'margin'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            <div className="flex items-center gap-1 sm:gap-2">
              <DollarSign className="w-4 h-4 sm:w-5 sm:h-5" />
              <span>Маржа</span>
            </div>
          </button>
        </div>

        {activeTab === 'revenue' && (
          <div className="space-y-4 sm:space-y-6">
            <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-3 sm:p-4 lg:p-6">
              <div className="flex items-center gap-2 mb-3 sm:mb-4">
                <Filter className="w-4 h-4 sm:w-5 sm:h-5 text-gray-600" />
                <h2 className="text-sm sm:text-base lg:text-lg font-semibold text-gray-900">Фильтры</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                    Дата начала
                  </label>
                  <input
                    type="date"
                    value={revenueFilters.startDate}
                    onChange={(e) =>
                      setRevenueFilters({ ...revenueFilters, startDate: e.target.value })
                    }
                    className="w-full px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                    Дата окончания
                  </label>
                  <input
                    type="date"
                    value={revenueFilters.endDate}
                    onChange={(e) =>
                      setRevenueFilters({ ...revenueFilters, endDate: e.target.value })
                    }
                    className="w-full px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                    Способ оплаты
                  </label>
                  <select
                    value={revenueFilters.paymentMethod}
                    onChange={(e) =>
                      setRevenueFilters({ ...revenueFilters, paymentMethod: e.target.value })
                    }
                    className="w-full px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  >
                    <option value="all">Все</option>
                    {paymentMethods.map((method) => (
                      <option key={method.name} value={method.name}>
                        {method.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                    Статус
                  </label>
                  <select
                    value={revenueFilters.status}
                    onChange={(e) =>
                      setRevenueFilters({ ...revenueFilters, status: e.target.value })
                    }
                    className="w-full px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  >
                    <option value="all">Все</option>
                    <option value="completed">{getOrderStatusLabel('completed')}</option>
                    <option value="returned">{getOrderStatusLabel('returned')}</option>
                  </select>
                </div>
              </div>
              <div className="mt-3 sm:mt-4 flex flex-col sm:flex-row gap-2 sm:gap-3">
                <button
                  onClick={handleLoadRevenueReport}
                  disabled={loading}
                  className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Filter className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  Применить
                </button>
                <button
                  onClick={handleExportRevenueReport}
                  disabled={loading || revenueData.length === 0}
                  className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  Экспорт
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs sm:text-sm text-gray-600 mb-1">Общая выручка</div>
                    <div className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900 break-words">
                      {formatPrice(totalRevenue)}
                    </div>
                  </div>
                  <div className="bg-green-100 p-2 sm:p-3 lg:p-4 rounded-lg sm:rounded-xl flex-shrink-0">
                    <BadgeDollarSign className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-green-600" />
                  </div>
                </div>
              </div>
              <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs sm:text-sm text-gray-600 mb-1">Количество заказов</div>
                    <div className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900">{totalOrders}</div>
                  </div>
                  <div className="bg-blue-100 p-2 sm:p-3 lg:p-4 rounded-lg sm:rounded-xl flex-shrink-0">
                    <FileText className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-blue-600" />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto relative scroll-hint-right">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Заказ
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Клиент
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Сумма заказа
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Сумма возврата
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Оплачено
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Способ оплаты
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Статус
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Дата
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {loading ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-12 text-center text-gray-500">
                          Загрузка...
                        </td>
                      </tr>
                    ) : revenueData.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-12 text-center text-gray-500">
                          Нет данных за выбранный период
                        </td>
                      </tr>
                    ) : (
                      paginatedRevenueData.map((order) => (
                        <tr key={order.order_number} className="hover:bg-gray-50">
                          <td className="px-4 py-4 text-sm font-medium text-gray-900">
                            {order.order_number}
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-900">
                            <div>{order.customer_name}</div>
                            <div className="text-xs text-gray-500">{order.customer_phone}</div>
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-900">
                            {formatPrice(order.total_amount)}
                          </td>
                          <td className="px-4 py-4 text-sm text-red-600">
                            {order.return_amount ? formatPrice(order.return_amount) : '-'}
                          </td>
                          <td className="px-4 py-4 text-sm font-medium text-green-600">
                            {formatPrice((order.paid_amount || 0) - (order.return_amount || 0))}
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-600">
                            {getPaymentMethodLabel(order.payment_method, customPaymentMethods, (order as any).custom_payment_method_id)}
                          </td>
                          <td className="px-4 py-4 text-sm">
                            <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                              order.status === 'completed' ? 'bg-green-100 text-green-800' :
                              order.status === 'new' ? 'bg-blue-100 text-blue-800' :
                              order.status === 'awaiting_payment' ? 'bg-yellow-100 text-yellow-800' :
                              order.status === 'in_progress' ? 'bg-indigo-100 text-indigo-800' :
                              order.status === 'picking' ? 'bg-purple-100 text-purple-800' :
                              order.status === 'returned' ? 'bg-red-100 text-red-800' :
                              order.status === 'cancelled' ? 'bg-gray-100 text-gray-800' :
                              'bg-gray-100 text-gray-800'
                            }`}>
                              {getOrderStatusLabel(order.status)}
                            </span>
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-600">
                            {new Date(order.created_at).toLocaleDateString('ru-RU')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {revenueData.length > 0 && (
                <div className="px-3 sm:px-6 py-3 sm:py-4 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="text-xs sm:text-sm text-gray-600 text-center sm:text-left">
                    {((revenuePage - 1) * ITEMS_PER_PAGE) + 1}-{Math.min(revenuePage * ITEMS_PER_PAGE, revenueData.length)} из {revenueData.length}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setRevenuePage(p => Math.max(1, p - 1))}
                      disabled={revenuePage === 1}
                      className="px-2 sm:px-3 py-1.5 text-xs sm:text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </button>
                    <span className="text-xs sm:text-sm text-gray-600 whitespace-nowrap">
                      {revenuePage} / {revenueTotalPages}
                    </span>
                    <button
                      onClick={() => setRevenuePage(p => Math.min(revenueTotalPages, p + 1))}
                      disabled={revenuePage === revenueTotalPages}
                      className="px-2 sm:px-3 py-1.5 text-xs sm:text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
        {activeTab === 'debt' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center gap-2 mb-4">
                <Filter className="w-5 h-5 text-gray-600" />
                <h2 className="text-lg font-semibold text-gray-900">Фильтры</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Дата начала
                  </label>
                  <input
                    type="date"
                    value={debtFilters.startDate}
                    onChange={(e) =>
                      setDebtFilters({ ...debtFilters, startDate: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Дата окончания
                  </label>
                  <input
                    type="date"
                    value={debtFilters.endDate}
                    onChange={(e) =>
                      setDebtFilters({ ...debtFilters, endDate: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Поиск клиента
                  </label>
                  <input
                    type="text"
                    value={debtFilters.customerSearch}
                    onChange={(e) =>
                      setDebtFilters({ ...debtFilters, customerSearch: e.target.value })
                    }
                    placeholder="Имя или телефон"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Минимальный долг
                  </label>
                  <input
                    type="number"
                    value={debtFilters.minDebt}
                    onChange={(e) =>
                      setDebtFilters({ ...debtFilters, minDebt: e.target.value })
                    }
                    placeholder="0"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Способ оплаты
                  </label>
                  <select
                    value={debtFilters.paymentMethod}
                    onChange={(e) =>
                      setDebtFilters({ ...debtFilters, paymentMethod: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  >
                    <option value="all">Все</option>
                    {paymentMethods.map((method) => (
                      <option key={method.name} value={method.name}>
                        {method.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Статус
                  </label>
                  <select
                    value={debtFilters.status}
                    onChange={(e) =>
                      setDebtFilters({ ...debtFilters, status: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  >
                    <option value="all">Все</option>
                    {orderStatuses.map((status) => (
                      <option key={status} value={status}>
                        {getOrderStatusLabel(status)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="mt-4 flex gap-3">
                <button
                  onClick={handleLoadDebtReport}
                  disabled={loading}
                  className="px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 flex items-center gap-2"
                >
                  <Filter className="w-4 h-4" />
                  Применить фильтры
                </button>
                <button
                  onClick={handleExportDebtReport}
                  disabled={loading || debtData.length === 0}
                  className="px-6 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition disabled:opacity-50 flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Экспорт в Excel
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-gray-600 mb-1">Общая задолженность</div>
                    <div className="text-3xl font-bold text-red-600">
                      {formatPrice(totalDebt)}
                    </div>
                  </div>
                  <div className="bg-red-100 p-4 rounded-xl">
                    <BadgeDollarSign className="w-8 h-8 text-red-600" />
                  </div>
                </div>
              </div>
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-gray-600 mb-1">Должников</div>
                    <div className="text-3xl font-bold text-gray-900">{uniqueDebtors}</div>
                  </div>
                  <div className="bg-orange-100 p-4 rounded-xl">
                    <Users className="w-8 h-8 text-orange-600" />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto relative scroll-hint-right">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Заказ
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Клиент
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Сумма заказа
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Сумма возврата
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Оплачено
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Долг
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Способ оплаты
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Статус
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Дата
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {loading ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-12 text-center text-gray-500">
                          Загрузка...
                        </td>
                      </tr>
                    ) : debtData.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-12 text-center text-gray-500">
                          Нет задолженностей
                        </td>
                      </tr>
                    ) : (
                      paginatedDebtData.map((order) => (
                        <tr key={order.order_number} className="hover:bg-gray-50">
                          <td className="px-4 py-4 text-sm font-medium text-gray-900">
                            {order.order_number}
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-900">
                            <div>{order.customer_name}</div>
                            <div className="text-xs text-gray-500">{order.customer_phone}</div>
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-900">
                            {formatPrice(order.total_amount)}
                          </td>
                          <td className="px-4 py-4 text-sm text-red-600">
                            {order.return_amount ? formatPrice(order.return_amount) : '-'}
                          </td>
                          <td className="px-4 py-4 text-sm text-green-600">
                            {formatPrice(order.paid_amount)}
                          </td>
                          <td className="px-4 py-4 text-sm font-bold text-red-600">
                            {formatPrice(order.debt_amount)}
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-600">
                            {getPaymentMethodLabel(order.payment_method, customPaymentMethods, (order as any).custom_payment_method_id)}
                          </td>
                          <td className="px-4 py-4 text-sm">
                            <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                              order.status === 'completed' ? 'bg-green-100 text-green-800' :
                              order.status === 'new' ? 'bg-blue-100 text-blue-800' :
                              order.status === 'awaiting_payment' ? 'bg-yellow-100 text-yellow-800' :
                              order.status === 'in_progress' ? 'bg-indigo-100 text-indigo-800' :
                              order.status === 'picking' ? 'bg-purple-100 text-purple-800' :
                              order.status === 'returned' ? 'bg-red-100 text-red-800' :
                              order.status === 'cancelled' ? 'bg-gray-100 text-gray-800' :
                              'bg-gray-100 text-gray-800'
                            }`}>
                              {getOrderStatusLabel(order.status)}
                            </span>
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-600">
                            {new Date(order.created_at).toLocaleDateString('ru-RU')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {debtData.length > 0 && (
                <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between">
                  <div className="text-sm text-gray-600">
                    Показано {((debtPage - 1) * ITEMS_PER_PAGE) + 1}-{Math.min(debtPage * ITEMS_PER_PAGE, debtData.length)} из {debtData.length}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setDebtPage(p => Math.max(1, p - 1))}
                      disabled={debtPage === 1}
                      className="px-3 py-1.5 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-sm text-gray-600">
                      Страница {debtPage} из {debtTotalPages}
                    </span>
                    <button
                      onClick={() => setDebtPage(p => Math.min(debtTotalPages, p + 1))}
                      disabled={debtPage === debtTotalPages}
                      className="px-3 py-1.5 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
        {activeTab === 'conversion' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center gap-2 mb-4">
                <Filter className="w-5 h-5 text-gray-600" />
                <h2 className="text-lg font-semibold text-gray-900">Фильтры</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Дата начала
                  </label>
                  <input
                    type="date"
                    value={conversionFilters.startDate}
                    onChange={(e) =>
                      setConversionFilters({ ...conversionFilters, startDate: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Дата окончания
                  </label>
                  <input
                    type="date"
                    value={conversionFilters.endDate}
                    onChange={(e) =>
                      setConversionFilters({ ...conversionFilters, endDate: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>
              </div>
              <div className="mt-4 flex gap-3">
                <button
                  onClick={handleLoadConversionReport}
                  disabled={loading}
                  className="px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 flex items-center gap-2"
                >
                  <Filter className="w-4 h-4" />
                  Применить фильтры
                </button>
                <button
                  onClick={handleExportConversionReport}
                  disabled={loading || conversionData.length === 0}
                  className="px-6 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition disabled:opacity-50 flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Экспорт в Excel
                </button>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto relative scroll-hint-right">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Месяц
                      </th>
                      <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700">
                        Новые
                      </th>
                      <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700">
                        В обработке
                      </th>
                      <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700">
                        Завершено
                      </th>
                      <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700">
                        Отменено
                      </th>
                      <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700">
                        Конверсия
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-gray-500">
                          Загрузка...
                        </td>
                      </tr>
                    ) : conversionData.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-gray-500">
                          Нет данных за выбранный период
                        </td>
                      </tr>
                    ) : (
                      conversionData.map((item) => {
                        const totalOrders = item.newOrders + item.inProgressOrders + item.completedOrders + item.cancelledOrders;
                        return (
                          <tr key={item.month} className="hover:bg-gray-50">
                            <td className="px-4 py-4 text-sm font-medium text-gray-900">
                              {new Date(item.month + '-01').toLocaleDateString('ru-RU', { year: 'numeric', month: 'long' })}
                            </td>
                            <td className="px-4 py-4 text-sm text-center text-gray-900">
                              {item.newOrders}
                            </td>
                            <td className="px-4 py-4 text-sm text-center text-yellow-600">
                              {item.inProgressOrders}
                            </td>
                            <td className="px-4 py-4 text-sm text-center font-medium text-green-600">
                              {item.completedOrders}
                            </td>
                            <td className="px-4 py-4 text-sm text-center text-red-600">
                              {item.cancelledOrders}
                            </td>
                            <td className="px-4 py-4 text-center">
                              <div className="inline-flex items-center gap-2">
                                <div className="text-sm font-bold text-gray-900">
                                  {item.conversionRate}%
                                </div>
                                <div className="text-xs text-gray-500">
                                  ({item.completedOrders}/{totalOrders})
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
        {activeTab === 'margin' && (
          <div className="space-y-4 sm:space-y-6">
            <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-3 sm:p-4 lg:p-6">
              <div className="flex items-center gap-2 mb-3 sm:mb-4">
                <Filter className="w-4 h-4 sm:w-5 sm:h-5 text-gray-600" />
                <h2 className="text-sm sm:text-base lg:text-lg font-semibold text-gray-900">Фильтры</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                    Дата начала
                  </label>
                  <input
                    type="date"
                    value={marginFilters.startDate}
                    onChange={(e) =>
                      setMarginFilters({ ...marginFilters, startDate: e.target.value })
                    }
                    className="w-full px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                    Дата окончания
                  </label>
                  <input
                    type="date"
                    value={marginFilters.endDate}
                    onChange={(e) =>
                      setMarginFilters({ ...marginFilters, endDate: e.target.value })
                    }
                    className="w-full px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>
              </div>
              <div className="mt-3 sm:mt-4 flex flex-col sm:flex-row gap-2 sm:gap-3">
                <button
                  onClick={handleLoadMarginReport}
                  disabled={loading}
                  className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Filter className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  Применить
                </button>
                <button
                  onClick={handleExportMarginReport}
                  disabled={loading || marginData.length === 0}
                  className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  Экспорт
                </button>
              </div>
            </div>

            {(() => {
              const totalMargin = marginData.reduce((sum, item) => sum + item.margin, 0);
              const totalRevenue = marginData.reduce((sum, item) => sum + item.revenue, 0);
              const totalCost = marginData.reduce((sum, item) => sum + item.cost, 0);
              const averageMarginPercent = totalRevenue > 0 ? (totalMargin / totalRevenue) * 100 : 0;

              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                  <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs sm:text-sm text-gray-600 mb-1">Общая маржа</div>
                        <div className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900 break-words">
                          {formatPrice(totalMargin)}
                        </div>
                      </div>
                      <div className="bg-green-100 p-2 sm:p-3 lg:p-4 rounded-lg sm:rounded-xl flex-shrink-0">
                        <DollarSign className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-green-600" />
                      </div>
                    </div>
                  </div>
                  <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs sm:text-sm text-gray-600 mb-1">Общая выручка</div>
                        <div className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900 break-words">
                          {formatPrice(totalRevenue)}
                        </div>
                      </div>
                      <div className="bg-blue-100 p-2 sm:p-3 lg:p-4 rounded-lg sm:rounded-xl flex-shrink-0">
                        <BadgeDollarSign className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-blue-600" />
                      </div>
                    </div>
                  </div>
                  <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs sm:text-sm text-gray-600 mb-1">Маржинальность</div>
                        <div className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900">
                          {Math.round(averageMarginPercent)}%
                        </div>
                      </div>
                      <div className="bg-purple-100 p-2 sm:p-3 lg:p-4 rounded-lg sm:rounded-xl flex-shrink-0">
                        <TrendingUp className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-purple-600" />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto relative scroll-hint-right">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Номер заказа
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Товар
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Артикул
                      </th>
                      <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700">
                        Кол-во
                      </th>
                      <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">
                        Цена
                      </th>
                      <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">
                        Себестоимость
                      </th>
                      <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">
                        Выручка
                      </th>
                      <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">
                        Себестоимость (итого)
                      </th>
                      <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">
                        Маржа
                      </th>
                      <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700">
                        Маржинальность
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Дата
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {loading ? (
                      <tr>
                        <td colSpan={11} className="px-4 py-8 text-center text-sm text-gray-500">
                          Загрузка...
                        </td>
                      </tr>
                    ) : marginData.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="px-4 py-8 text-center text-sm text-gray-500">
                          Нет данных за выбранный период. Убедитесь, что у товаров указана себестоимость.
                        </td>
                      </tr>
                    ) : (
                      paginatedMarginData.map((item, index) => (
                        <tr key={(marginPage - 1) * ITEMS_PER_PAGE + index} className="hover:bg-gray-50">
                          <td className="px-4 py-4 text-sm font-medium text-gray-900">
                            {item.order_number}
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-900">
                            {item.product_name}
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-600">
                            {item.product_sku}
                          </td>
                          <td className="px-4 py-4 text-sm text-center text-gray-900">
                            {item.quantity}
                          </td>
                          <td className="px-4 py-4 text-sm text-right text-gray-900">
                            {formatPrice(item.price)}
                          </td>
                          <td className="px-4 py-4 text-sm text-right text-gray-600">
                            {formatPrice(item.cost_price)}
                          </td>
                          <td className="px-4 py-4 text-sm text-right font-medium text-gray-900">
                            {formatPrice(item.revenue)}
                          </td>
                          <td className="px-4 py-4 text-sm text-right text-gray-600">
                            {formatPrice(item.cost)}
                          </td>
                          <td className={`px-4 py-4 text-sm text-right font-bold ${
                            item.margin >= 0 ? 'text-green-600' : 'text-red-600'
                          }`}>
                            {formatPrice(item.margin)}
                          </td>
                          <td className="px-4 py-4 text-sm text-center">
                            <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                              item.margin_percent >= 30 ? 'bg-green-100 text-green-800' :
                              item.margin_percent >= 15 ? 'bg-yellow-100 text-yellow-800' :
                              'bg-red-100 text-red-800'
                            }`}>
                              {item.margin_percent}%
                            </span>
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-600">
                            {new Date(item.order_date).toLocaleDateString('ru-RU')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {marginData.length > 0 && (
                <div className="px-3 sm:px-6 py-3 sm:py-4 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="text-xs sm:text-sm text-gray-600 text-center sm:text-left">
                    {((marginPage - 1) * ITEMS_PER_PAGE) + 1}-{Math.min(marginPage * ITEMS_PER_PAGE, marginData.length)} из {marginData.length}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setMarginPage(p => Math.max(1, p - 1))}
                      disabled={marginPage === 1}
                      className="px-2 sm:px-3 py-1.5 text-xs sm:text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </button>
                    <span className="text-xs sm:text-sm text-gray-600 whitespace-nowrap">
                      {marginPage} / {marginTotalPages}
                    </span>
                    <button
                      onClick={() => setMarginPage(p => Math.min(marginTotalPages, p + 1))}
                      disabled={marginPage === marginTotalPages}
                      className="px-2 sm:px-3 py-1.5 text-xs sm:text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
