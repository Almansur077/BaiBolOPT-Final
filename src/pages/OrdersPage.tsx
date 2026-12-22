import { useEffect, useState, useRef } from 'react';
import { useNavigate, useSearchParams, useLocation, Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { useStore } from '../contexts/StoreContext';
import { useAuth } from '../contexts/AuthContext';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { Eye, Plus, Search, Download, ChevronLeft, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown, Filter, X, FileSpreadsheet, Lock } from 'lucide-react';
import CreateOrderModal from '../components/CreateOrderModal';
import { exportOrdersToExcel } from '../lib/export';
import { statusConfig, deliveryMethodLabels, paymentMethodLabels } from '../lib/constants';
import { useCurrency } from '../hooks/useCurrency';

type Order = Database['public']['Tables']['orders']['Row'];

const ITEMS_PER_PAGE = 10;
const DEBOUNCE_MS = 400;
const EXPORT_ALL_LIMIT = 2000;

export default function OrdersPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const currency = useCurrency();
  const { store } = useStore();
  const { profile } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [deliveryFilter, setDeliveryFilter] = useState<string>('');
  const [paymentFilter, setPaymentFilter] = useState<string>('');
  const [debtFilter, setDebtFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [sortField, setSortField] = useState<'created_at' | 'total_amount' | 'order_number'>('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [customPaymentMethods, setCustomPaymentMethods] = useState<any[]>([]);
  const [statusStats, setStatusStats] = useState<Record<string, number>>({});
  const [reservedFilter, setReservedFilter] = useState(false);
  const [exportingAll, setExportingAll] = useState(false);
  const isInitialMount = useRef(true);

  const RESERVED_STATUSES = ['new', 'awaiting_payment', 'in_progress', 'picking'] as const;

  // Чтение фильтров из URL при монтировании
  useEffect(() => {
    const phoneParam = searchParams.get('phone');
    const statusParam = searchParams.get('status') ?? '';
    const deliveryParam = searchParams.get('delivery') ?? '';
    const paymentParam = searchParams.get('payment') ?? '';
    const debtParam = searchParams.get('debt') ?? '';
    const dateFromParam = searchParams.get('dateFrom') ?? '';
    const dateToParam = searchParams.get('dateTo') ?? '';
    const pageParam = searchParams.get('page');
    const qParam = searchParams.get('q') ?? '';
    const reservedParam = searchParams.get('reserved');

    if (phoneParam) setSearchQuery(phoneParam);
    if (statusParam !== undefined) setStatusFilter(statusParam);
    if (reservedParam === '1') setReservedFilter(true);
    if (deliveryParam !== undefined) setDeliveryFilter(deliveryParam);
    if (paymentParam !== undefined) setPaymentFilter(paymentParam);
    if (debtParam !== undefined) setDebtFilter(debtParam);
    if (dateFromParam !== undefined) setDateFrom(dateFromParam);
    if (dateToParam !== undefined) setDateTo(dateToParam);
    if (pageParam) {
      const p = parseInt(pageParam, 10);
      if (p >= 1) setCurrentPage(p);
    }
    if (qParam !== undefined && !phoneParam) setSearchQuery(qParam);
  }, []);

  // Дебаунс поиска
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchQuery(searchQuery), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Синхронизация фильтров в URL при изменении пользователем (пропуск первого рендера, чтобы не затирать URL после чтения)
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    const next = new URLSearchParams(searchParams);
    if (searchQuery) next.set('q', searchQuery);
    else next.delete('q');
    if (statusFilter) next.set('status', statusFilter);
    else next.delete('status');
    if (deliveryFilter) next.set('delivery', deliveryFilter);
    else next.delete('delivery');
    if (paymentFilter) next.set('payment', paymentFilter);
    else next.delete('payment');
    if (debtFilter) next.set('debt', debtFilter);
    else next.delete('debt');
    if (dateFrom) next.set('dateFrom', dateFrom);
    else next.delete('dateFrom');
    if (dateTo) next.set('dateTo', dateTo);
    else next.delete('dateTo');
    if (currentPage > 1) next.set('page', String(currentPage));
    else next.delete('page');
    if (reservedFilter) next.set('reserved', '1');
    else next.delete('reserved');
    setSearchParams(next, { replace: true });
  }, [searchQuery, statusFilter, deliveryFilter, paymentFilter, debtFilter, dateFrom, dateTo, currentPage, reservedFilter]);

  useEffect(() => {
    const state = (window.history.state?.usr || location.state) as any;
    if (state?.shouldOpenCreateModal) {
      setShowCreateModal(true);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  // Способы оплаты грузим один раз при смене магазина (редко меняются)
  useEffect(() => {
    if (store?.id) loadCustomPaymentMethods();
  }, [store?.id]);

  useEffect(() => {
    if (store?.id) {
      loadOrders();
      loadOrderStats();
    }
  }, [store?.id, statusFilter, deliveryFilter, paymentFilter, debtFilter, debouncedSearchQuery, dateFrom, dateTo, currentPage, sortField, sortOrder, reservedFilter]);

  useEffect(() => {
    if (!store?.id) return;

    const interval = setInterval(() => {
      loadOrders();
      loadOrderStats();
    }, 30000);

    const handleVisibilityChange = () => {
      if (!document.hidden && store?.id) {
        loadOrders();
        loadOrderStats();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [store?.id, statusFilter, deliveryFilter, paymentFilter, debtFilter, debouncedSearchQuery, dateFrom, dateTo, currentPage, sortField, sortOrder]);

  async function loadCustomPaymentMethods() {
    if (!store?.id) return;

    const result = await apiClient
      .from('custom_payment_methods')
      .select('*')
      .eq('store_id', store.id)
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (result.data) {
      setCustomPaymentMethods(result.data);
    }
  }

  async function loadOrderStats() {
    if (!store?.id) return;

    try {
      const params = new URLSearchParams();
      params.set('store_id', String(store.id));
      if (statusFilter) params.set('status', statusFilter);
      if (deliveryFilter) params.set('delivery_method', deliveryFilter);
      if (paymentFilter) params.set('payment_method', paymentFilter);
      if (debtFilter) params.set('debt', debtFilter);
      if (profile?.role === 'picker') params.set('role', 'picker');
      if (debouncedSearchQuery.trim()) params.set('search', debouncedSearchQuery.trim());
      if (dateFrom) params.set('date_from', new Date(dateFrom).toISOString());
      if (dateTo) {
        const endDate = new Date(dateTo);
        endDate.setHours(23, 59, 59, 999);
        params.set('date_to', endDate.toISOString());
      }
      const data = await apiClient.get(`/api/orders/stats?${params.toString()}`);
      const stats: Record<string, number> = {};
      Object.keys(statusConfig).forEach(status => {
        stats[status] = typeof data[status] === 'number' ? data[status] : 0;
      });
      setStatusStats(stats);
    } catch (error) {
      console.error('Error loading order stats:', error);
    }
  }

  async function loadOrders() {
    if (!store?.id) return;

    setListLoading(true);
    try {
      const from = (currentPage - 1) * ITEMS_PER_PAGE;
      const to = from + ITEMS_PER_PAGE - 1;

      let query = apiClient
        .from('orders')
        .select('*', { count: 'exact' })
        .eq('store_id', store.id)
        .order(sortField, { ascending: sortOrder === 'asc' })
        .range(from, to);

      if (reservedFilter) {
        query = query.in('status', [...RESERVED_STATUSES]);
      } else if (statusFilter) {
        query = query.eq('status', statusFilter);
      }

      if (profile?.role === 'picker' && !reservedFilter) {
        query = query.in('status', ['picking', 'completed']);
      }

      if (deliveryFilter) {
        query = query.eq('delivery_method', deliveryFilter);
      }

      if (paymentFilter) {
        query = query.eq('payment_method', paymentFilter);
      }

      if (debtFilter === 'withDebt') {
        query = query.gt('debt_amount', 0);
      } else if (debtFilter === 'paid') {
        query = query.eq('debt_amount', 0);
      }

      if (debouncedSearchQuery.trim()) {
        query = query.or(
          `order_number.ilike.%${debouncedSearchQuery}%,customer_name.ilike.%${debouncedSearchQuery}%,customer_phone.ilike.%${debouncedSearchQuery}%`
        );
      }

      if (dateFrom) {
        query = query.gte('created_at', new Date(dateFrom).toISOString());
      }

      if (dateTo) {
        const endDate = new Date(dateTo);
        endDate.setHours(23, 59, 59, 999);
        query = query.lte('created_at', endDate.toISOString());
      }

      const result = await query;
      if (result.error) throw result.error;
      setOrders(result.data || []);
      setTotalCount(result.count || result.data?.length || 0);
    } catch (error) {
      console.error('Error loading orders:', error);
    } finally {
      setLoading(false);
      setListLoading(false);
    }
  }

  function getDebtColor(debtAmount: number) {
    if (debtAmount <= 0) return 'text-green-600';
    return 'text-red-600 font-semibold';
  }

  function handleSort(field: typeof sortField) {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  }

  function clearFilters() {
    setStatusFilter('');
    setReservedFilter(false);
    setDeliveryFilter('');
    setPaymentFilter('');
    setDebtFilter('');
    setSearchQuery('');
    setDateFrom('');
    setDateTo('');
    setCurrentPage(1);
  }

  function applyStatusFilter(status: string) {
    setReservedFilter(false);
    setStatusFilter(status);
    setCurrentPage(1);
  }

  function toggleReservedFilter() {
    setReservedFilter((prev) => !prev);
    if (!reservedFilter) setStatusFilter('');
    setCurrentPage(1);
  }

  function getSortIcon(field: typeof sortField) {
    if (sortField !== field) return <ArrowUpDown className="w-4 h-4 text-gray-400" />;
    return sortOrder === 'asc'
      ? <ArrowUp className="w-4 h-4 text-primary-600" />
      : <ArrowDown className="w-4 h-4 text-primary-600" />;
  }

  async function exportAllByFilters() {
    if (!store?.id) return;
    setExportingAll(true);
    setShowExportMenu(false);
    try {
      let query = apiClient
        .from('orders')
        .select('*')
        .eq('store_id', store.id)
        .order(sortField, { ascending: sortOrder === 'asc' })
        .range(0, EXPORT_ALL_LIMIT - 1);

      if (reservedFilter) query = query.in('status', [...RESERVED_STATUSES]);
      else if (statusFilter) query = query.eq('status', statusFilter);
      if (deliveryFilter) query = query.eq('delivery_method', deliveryFilter);
      if (paymentFilter) query = query.eq('payment_method', paymentFilter);
      if (debtFilter === 'withDebt') query = query.gt('debt_amount', 0);
      else if (debtFilter === 'paid') query = query.eq('debt_amount', 0);
      if (profile?.role === 'picker' && !reservedFilter) query = query.in('status', ['picking', 'completed']);
      if (debouncedSearchQuery.trim()) {
        query = query.or(
          `order_number.ilike.%${debouncedSearchQuery}%,customer_name.ilike.%${debouncedSearchQuery}%,customer_phone.ilike.%${debouncedSearchQuery}%`
        );
      }
      if (dateFrom) query = query.gte('created_at', new Date(dateFrom).toISOString());
      if (dateTo) {
        const endDate = new Date(dateTo);
        endDate.setHours(23, 59, 59, 999);
        query = query.lte('created_at', endDate.toISOString());
      }

      const result = await query;
      if (result.error) throw result.error;
      const data = (result.data || []) as Order[];
      await exportOrdersToExcel(data);
    } catch (e) {
      console.error('Export error:', e);
    } finally {
      setExportingAll(false);
    }
  }

  const activeFiltersCount = [statusFilter, deliveryFilter, paymentFilter, debtFilter, dateFrom, dateTo].filter(Boolean).length + (reservedFilter ? 1 : 0);
  const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE);

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-4 md:space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Заказы</h1>
            <p className="text-gray-600 mt-1 md:mt-2 text-sm md:text-base">Управление заказами и их статусами</p>
          </div>
          <div className="flex gap-2 md:gap-3 w-full sm:w-auto">
            {(profile?.role === 'seller' || profile?.role === 'manager') && (
              <div className="relative">
                <button
                  onClick={() => setShowExportMenu(!showExportMenu)}
                  disabled={exportingAll}
                  className="flex-1 sm:flex-none px-3 md:px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition flex items-center justify-center gap-2 text-sm md:text-base disabled:opacity-70"
                  aria-label="Экспорт заказов"
                >
                  {exportingAll ? (
                    <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-600" />
                  ) : (
                    <Download className="w-4 h-4 md:w-5 md:h-5" />
                  )}
                  <span className="hidden sm:inline">Экспорт</span>
                </button>
                {showExportMenu && !exportingAll && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowExportMenu(false)} aria-hidden="true" />
                    <div className="absolute right-0 mt-1 py-1 w-56 bg-white border border-gray-200 rounded-lg shadow-lg z-20">
                      <button
                        onClick={async () => { await exportOrdersToExcel(orders); setShowExportMenu(false); }}
                        className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        Текущая страница ({orders.length})
                      </button>
                      <button
                        onClick={exportAllByFilters}
                        className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                      >
                        <Download className="w-4 h-4" />
                        Все по фильтрам (до {EXPORT_ALL_LIMIT})
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
            {profile?.role !== 'picker' && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="flex-1 sm:flex-none px-3 md:px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition flex items-center justify-center gap-2 text-sm md:text-base"
              >
                <Plus className="w-4 h-4 md:w-5 md:h-5" />
                Создать
              </button>
            )}
          </div>
        </div>

        {/* С бронированием + Status Stats — клик задаёт фильтр по статусу */}
        <div className="flex flex-wrap gap-3 md:gap-4 items-stretch">
          <button
            type="button"
            onClick={toggleReservedFilter}
            className={`rounded-lg border p-3 md:p-4 hover:shadow-md transition text-left flex flex-col min-w-[120px] ${
              reservedFilter ? 'border-blue-500 ring-2 ring-blue-200 bg-blue-50' : 'bg-white border-gray-200'
            }`}
            aria-pressed={reservedFilter}
            aria-label={reservedFilter ? 'Сбросить фильтр «С бронированием»' : 'Показать заказы с бронированием'}
          >
            <div className="text-xs text-gray-600 mb-1 flex items-center gap-1">
              <Lock className="w-3.5 h-3.5" />
              С бронированием
            </div>
            <div className="text-xl md:text-2xl font-bold text-gray-900">
              {RESERVED_STATUSES.reduce((sum, s) => sum + (statusStats[s] || 0), 0)}
            </div>
          </button>
          {Object.entries(statusConfig).map(([status, config]) => {
            const count = statusStats[status] || 0;
            const isActive = !reservedFilter && statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => applyStatusFilter(isActive ? '' : status)}
                className={`bg-white rounded-lg border p-3 md:p-4 hover:shadow-md transition text-left min-w-[100px] ${
                  isActive ? 'border-primary-500 ring-2 ring-primary-200' : 'border-gray-200'
                }`}
                aria-pressed={isActive}
                aria-label={`${config.label}: ${count}. ${isActive ? 'Сбросить фильтр' : 'Показать только этот статус'}`}
              >
                <div className="text-xs text-gray-600 mb-1">{config.label}</div>
                <div className="text-xl md:text-2xl font-bold text-gray-900">{count}</div>
              </button>
            );
          })}
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 md:p-6 relative">
          <div className="mb-4 md:mb-6">
            <div className="flex flex-col sm:flex-row gap-3 mb-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Номер, клиент, телефон..."
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-sm md:text-base"
                />
              </div>
              <button
                onClick={() => setShowFilters(!showFilters)}
                className="sm:w-auto px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition flex items-center justify-center gap-2 relative text-sm md:text-base"
              >
                <Filter className="w-4 h-4 md:w-5 md:h-5" />
                Фильтры
                {activeFiltersCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-primary-600 text-white text-xs rounded-full flex items-center justify-center">
                    {activeFiltersCount}
                  </span>
                )}
              </button>
            </div>

            {showFilters && (
              <div className="space-y-3 p-4 bg-gray-50 rounded-lg border border-gray-200">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-medium text-gray-900">Расширенные фильтры</h3>
                  {activeFiltersCount > 0 && (
                    <button
                      onClick={clearFilters}
                      className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
                    >
                      <X className="w-4 h-4" />
                      Сбросить
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Статус</label>
                    <select
                      value={statusFilter}
                      onChange={(e) => {
                        setStatusFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-sm"
                    >
                      <option value="">Все статусы</option>
                      {Object.entries(statusConfig).map(([key, config]) => (
                        <option key={key} value={key}>
                          {config.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Доставка</label>
                    <select
                      value={deliveryFilter}
                      onChange={(e) => {
                        setDeliveryFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-sm"
                    >
                      <option value="">Все способы</option>
                      {Object.entries(deliveryMethodLabels).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Оплата</label>
                    <select
                      value={paymentFilter}
                      onChange={(e) => {
                        setPaymentFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-sm"
                    >
                      <option value="">Все методы</option>
                      {Object.entries(paymentMethodLabels).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                      {customPaymentMethods.map(method => (
                        <option key={method.id} value={`custom_${method.id}`}>
                          {method.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Долг</label>
                    <select
                      value={debtFilter}
                      onChange={(e) => {
                        setDebtFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-sm"
                    >
                      <option value="">Все</option>
                      <option value="withDebt">С долгом</option>
                      <option value="paid">Оплачено</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Дата от</label>
                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(e) => {
                        setDateFrom(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Дата до</label>
                    <input
                      type="date"
                      value={dateTo}
                      onChange={(e) => {
                        setDateTo(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-sm"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {orders.length === 0 && !listLoading ? (
            <div className="text-center py-12">
              <h3 className="text-lg font-medium text-gray-900 mb-2">Нет заказов</h3>
              <p className="text-gray-600 text-sm mb-4">
                {activeFiltersCount > 0 ? 'По выбранным фильтрам заказов не найдено.' : 'Заказы появятся здесь после их создания.'}
              </p>
              {profile?.role !== 'picker' && activeFiltersCount === 0 && (
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition"
                >
                  <Plus className="w-5 h-5" />
                  Создать первый заказ
                </button>
              )}
              {activeFiltersCount > 0 && (
                <button
                  onClick={clearFilters}
                  className="text-primary-600 hover:text-primary-700 text-sm font-medium"
                >
                  Сбросить фильтры
                </button>
              )}
            </div>
          ) : (
            <>
              {listLoading && (
                <div className="absolute inset-0 bg-white/70 flex items-center justify-center z-10 rounded-xl" aria-hidden="false">
                  <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
                </div>
              )}
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto relative">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left">
                        <button
                          onClick={() => handleSort('order_number')}
                          className="flex items-center gap-1 text-sm font-semibold text-gray-700 hover:text-gray-900"
                        >
                          Номер
                          {getSortIcon('order_number')}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Клиент
                      </th>
                      <th className="px-4 py-3 text-left">
                        <button
                          onClick={() => handleSort('total_amount')}
                          className="flex items-center gap-1 text-sm font-semibold text-gray-700 hover:text-gray-900"
                        >
                          Сумма
                          {getSortIcon('total_amount')}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Долг
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                        Статус
                      </th>
                      <th className="px-4 py-3 text-left">
                        <button
                          onClick={() => handleSort('created_at')}
                          className="flex items-center gap-1 text-sm font-semibold text-gray-700 hover:text-gray-900"
                        >
                          Дата
                          {getSortIcon('created_at')}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">
                        Действия
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {orders.map((order) => {
                      const orderUrl = `/orders/${order.id}`;
                      const linkProps = { to: orderUrl, className: 'absolute inset-0 z-0 block', 'aria-label': `Заказ ${order.order_number}` };
                      return (
                        <tr key={order.id} className="hover:bg-gray-50 cursor-pointer relative">
                          <td className="px-4 py-4 text-sm font-medium text-gray-900 relative">
                            <Link {...linkProps} />
                            <span className="relative z-10">#{order.order_number}</span>
                          </td>
                          <td className="px-4 py-4 relative">
                            <Link {...linkProps} />
                            <div className="relative z-10">
                              <div className="text-sm text-gray-900">{order.customer_name}</div>
                              <div className="text-xs text-gray-500">{order.customer_phone}</div>
                            </div>
                          </td>
                          <td className="px-4 py-4 text-sm font-medium text-gray-900 relative">
                            <Link {...linkProps} />
                            <span className="relative z-10">{currency.format(order.total_amount)}</span>
                          </td>
                          <td className={`px-4 py-4 text-sm relative ${getDebtColor(order.debt_amount)}`}>
                            <Link {...linkProps} />
                            <span className="relative z-10">
                              {order.debt_amount !== 0 ? `${order.debt_amount < 0 ? '+' : ''}${currency.format(Math.abs(order.debt_amount))}` : '—'}
                            </span>
                          </td>
                          <td className="px-4 py-4 relative">
                            <Link {...linkProps} />
                            <span
                              className={`relative z-10 inline-block px-2 py-1 text-xs font-medium rounded-full ${
                                statusConfig[order.status as keyof typeof statusConfig]?.color || 'bg-gray-100 text-gray-700'
                              }`}
                            >
                              {statusConfig[order.status as keyof typeof statusConfig]?.label || order.status}
                            </span>
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-600 relative">
                            <Link {...linkProps} />
                            <span className="relative z-10">{new Date(order.created_at).toLocaleDateString('ru-RU')}</span>
                          </td>
                          <td className="px-4 py-4 text-right relative">
                            <Link {...linkProps} />
                            <Link
                              to={orderUrl}
                              className="relative z-10 inline-flex p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                              aria-label={`Открыть заказ ${order.order_number}`}
                            >
                              <Eye className="w-4 h-4" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    onClick={() => navigate(`/orders/${order.id}`)}
                    className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition cursor-pointer"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <div className="text-sm font-semibold text-gray-900">#{order.order_number}</div>
                        <div className="text-xs text-gray-500 mt-1">
                          {new Date(order.created_at).toLocaleDateString('ru-RU')}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${
                          statusConfig[order.status as keyof typeof statusConfig]?.color || 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {statusConfig[order.status as keyof typeof statusConfig]?.label || order.status}
                      </span>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">Клиент:</span>
                        <span className="font-medium text-gray-900">{order.customer_name}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">Сумма:</span>
                        <span className="font-semibold text-gray-900">
                          {currency.format(order.total_amount)}
                        </span>
                      </div>
                      {order.debt_amount !== 0 && (
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-gray-600">{order.debt_amount < 0 ? 'Переплата:' : 'Долг:'}</span>
                          <span className={getDebtColor(order.debt_amount)}>
                            {currency.format(Math.abs(order.debt_amount))}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="text-xs md:text-sm text-gray-600 order-2 sm:order-1">
                    Показано {((currentPage - 1) * ITEMS_PER_PAGE) + 1} - {Math.min(currentPage * ITEMS_PER_PAGE, totalCount)} из {totalCount}
                  </div>
                  <div className="flex items-center gap-2 order-1 sm:order-2">
                    <button
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <span className="text-xs md:text-sm text-gray-600 px-2">
                      {currentPage} / {totalPages}
                    </span>
                    <button
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <CreateOrderModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSuccess={() => {
          loadOrders();
        }}
      />
    </Layout>
  );
}
