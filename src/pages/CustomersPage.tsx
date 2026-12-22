import { useState, useEffect, useMemo, useCallback } from 'react';
import { Users, Search, Phone, Calendar, AlertCircle, Ban, CheckCircle, UserCheck, MessageCircle, TrendingUp, Send, Key, ArrowUpDown, ArrowUp, ArrowDown, Lock, Unlock, MapPin, Filter, X } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import BroadcastMessageModal from '../components/BroadcastMessageModal';
import { useToast } from '../components/ToastContainer';
import { useCurrency } from '../hooks/useCurrency';
import { loadPriceAccessList, grantPriceAccess, revokePriceAccess, type PriceAccessPermission } from '../lib/priceAccess';
import { CUSTOMER_STATUS_LABELS, CustomerStatus } from '../lib/constants';
import { CURRENCIES, COUNTRIES, getCitiesForCountry, CountryCode, CurrencyCode } from '../lib/localization';

const SEARCH_DEBOUNCE_MS = 400;

interface Customer {
  id: string | null;
  full_name: string;
  phone: string;
  customer_status: string;
  is_blocked: boolean;
  telegram_username: string | null;
  created_at: string | null;
  last_order_date: string;
  total_orders_count: number;
  total_orders_sum: number;
  total_debt: number;
  has_account: boolean;
  city: string | null;
}

export default function CustomersPage() {
  const { store } = useStore();
  const navigate = useNavigate();
  const { format: formatCurrency } = useCurrency();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchQueryDebounced, setSearchQueryDebounced] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [blockedFilter, setBlockedFilter] = useState<string>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [sortField, setSortField] = useState<'orders' | 'lastOrder' | 'debt' | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [priceAccessList, setPriceAccessList] = useState<PriceAccessPermission[]>([]);
  const [loadingAccess, setLoadingAccess] = useState<Record<string, boolean>>({});
  const itemsPerPage = 20;

  // Получаем статусы из справочника
  const availableStatuses = useMemo(() => {
    return Object.entries(CUSTOMER_STATUS_LABELS).map(([value, label]) => ({
      value: value as CustomerStatus,
      label,
    }));
  }, []);

  // Получаем страну из валюты магазина
  const countryCode = useMemo<CountryCode | null>(() => {
    if (!store?.currency) return null;
    const currency = CURRENCIES[store.currency as CurrencyCode];
    return currency?.country || null;
  }, [store?.currency]);

  // Состояние для хранения всех загруженных клиентов (до фильтрации)
  const [allCustomers, setAllCustomers] = useState<Customer[]>([]);

  // Debounce поиска
  useEffect(() => {
    const timer = setTimeout(() => setSearchQueryDebounced(searchQuery), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Сброс на первую страницу при смене фильтров, поиска или сортировки
  useEffect(() => {
    setPage(1);
  }, [searchQueryDebounced, statusFilter, accountFilter, blockedFilter, cityFilter, sortField, sortDirection]);

  // Получаем список городов для фильтрации
  const availableCities = useMemo(() => {
    const citiesSet = new Set<string>();
    if (countryCode) {
      getCitiesForCountry(countryCode).forEach(city => citiesSet.add(city));
    }
    allCustomers.forEach(c => { if (c.city) citiesSet.add(c.city); });
    return Array.from(citiesSet).sort();
  }, [countryCode, allCustomers]);

  // Загрузка данных только при смене магазина.
  // price_access загружается после списка клиентов — список показывается быстрее.
  useEffect(() => {
    if (store) {
      loadCustomers();
    }
  }, [store]);

  const loadPriceAccess = async () => {
    if (!store?.id) return;
    try {
      const permissions = await loadPriceAccessList(store.id);
      setPriceAccessList(permissions);
    } catch (error) {
      console.error('Error loading price access list:', error);
    }
  };

  const loadCustomers = async () => {
    if (!store) return;

    setLoading(true);
    try {
      // Получаем только нужные поля для списка клиентов (оптимизация)
      const ordersResult = await apiClient
        .from('orders')
        .select('id,store_id,customer_phone,customer_name,customer_id,customer_status,total_amount,debt_amount,created_at,status')
        .eq('store_id', store.id)
        .order('created_at', { ascending: false });

      if (ordersResult.error) throw ordersResult.error;
      const allOrders = ordersResult.data || [];

      // Фильтруем отменённые заказы
      const ordersData = allOrders.filter(order => order.status !== 'cancelled');

      if (!ordersData || ordersData.length === 0) {
        setAllCustomers([]);
        setLoading(false);
        return;
      }

      // Группируем по телефону для получения уникальных клиентов
      const customerMap = new Map<string, {
        customer_id: string | null;
        customer_name: string;
        customer_phone: string;
        customer_status: string;
        orders: Array<{
          total_amount: number;
          debt_amount: number;
          created_at: string;
        }>;
      }>();

      ordersData.forEach(order => {
        const phone = order.customer_phone;
        if (!customerMap.has(phone)) {
          customerMap.set(phone, {
            customer_id: order.customer_id,
            customer_name: order.customer_name,
            customer_phone: order.customer_phone,
            customer_status: order.customer_status || 'STANDARD',
            orders: []
          });
        }
        const customer = customerMap.get(phone)!;
        customer.orders.push({
          total_amount: order.total_amount,
          debt_amount: order.debt_amount,
          created_at: order.created_at
        });
        // Обновляем customer_id если есть
        if (order.customer_id && !customer.customer_id) {
          customer.customer_id = order.customer_id;
        }
      });

      // Получаем все уникальные телефоны для поиска профилей
      const uniquePhones = Array.from(customerMap.keys());

      // Получаем данные профилей для клиентов (по ID и по телефону)
      let profilesMap = new Map<string, any>();

      if (uniquePhones.length > 0) {
        const profilesResult = await apiClient
          .from('profiles')
          .select('id,full_name,phone,customer_status,is_blocked,telegram_username,created_at,city,role')
          .in('phone', uniquePhones);

        // Фильтруем только клиентов
        const profilesData = profilesResult.data?.filter(p => p.role === 'customer') || [];

        if (profilesResult.error) {
          console.error('Error loading customer profiles:', profilesResult.error);
        }

        const profileIds = profilesData?.map(p => p.id) || [];

        let chatIdsMap = new Map<string, boolean>();
        if (profileIds.length > 0) {
          const chatIdsResult = await apiClient
            .from('customer_chat_ids')
            .select('user_id,is_active')
            .in('user_id', profileIds);
          const chatIdsData = chatIdsResult.data || [];

          chatIdsData?.forEach(chat => {
            if (chat.is_active) {
              chatIdsMap.set(chat.user_id, true);
            }
          });
        }

        profilesData?.forEach(profile => {
          const hasTelegram = profile.telegram_username || chatIdsMap.has(profile.id);
          const profileWithTelegram = {
            ...profile,
            telegram_username: hasTelegram ? (profile.telegram_username || 'connected') : null
          };
          profilesMap.set(profile.id, profileWithTelegram);
          profilesMap.set(profile.phone, profileWithTelegram);
        });
      }

      // Формируем итоговый список клиентов
      let customersList: Customer[] = Array.from(customerMap.values()).map(customerData => {
        // Ищем профиль по customer_id или по телефону
        let profile = null;
        if (customerData.customer_id) {
          profile = profilesMap.get(customerData.customer_id);
        }
        if (!profile) {
          profile = profilesMap.get(customerData.customer_phone);
        }

        const totalOrdersCount = customerData.orders.length;
        const totalOrdersSum = customerData.orders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
        const totalDebt = customerData.orders.reduce((sum, o) => sum + Number(o.debt_amount || 0), 0);
        const sortedOrders = [...customerData.orders].sort((a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        const lastOrderDate = sortedOrders[0]?.created_at || '';

        return {
          id: profile?.id || customerData.customer_id,
          full_name: profile?.full_name || customerData.customer_name,
          phone: customerData.customer_phone,
          customer_status: profile?.customer_status || customerData.customer_status,
          is_blocked: profile?.is_blocked || false,
          telegram_username: profile?.telegram_username || null,
          created_at: profile?.created_at || null,
          city: profile?.city || null,
          last_order_date: lastOrderDate,
          total_orders_count: totalOrdersCount,
          total_orders_sum: totalOrdersSum,
          total_debt: totalDebt,
          has_account: !!profile,
        };
      });

      setAllCustomers(customersList);
    } catch (error) {
      console.error('Error loading customers:', error);
      showToast('Ошибка загрузки базы клиентов', 'error');
    } finally {
      setLoading(false);
      // price_access загружается после списка — иконки замка появятся при загрузке
      if (store?.restricted_price_access_enabled) {
        loadPriceAccess();
      }
    }
  };

  // Фильтрация, сортировка и пагинация в памяти (без повторной загрузки с API)
  const { filteredAndSorted, totalFilteredCount, customers } = useMemo(() => {
    let list = [...allCustomers];

    if (searchQueryDebounced.trim()) {
      const q = searchQueryDebounced.toLowerCase();
      list = list.filter(c =>
        c.full_name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
      );
    }
    if (statusFilter !== 'all') list = list.filter(c => c.customer_status === statusFilter);
    if (blockedFilter === 'blocked') list = list.filter(c => c.is_blocked);
    if (blockedFilter === 'not_blocked') list = list.filter(c => !c.is_blocked);
    if (accountFilter === 'with_account') list = list.filter(c => c.has_account);
    if (accountFilter === 'without_account') list = list.filter(c => !c.has_account);
    if (cityFilter !== 'all' && cityFilter) list = list.filter(c => c.city === cityFilter);

    const sortFieldCur = sortField;
    const sortDir = sortDirection;
    if (sortFieldCur) {
      list.sort((a, b) => {
        let comparison = 0;
        if (sortFieldCur === 'orders') comparison = a.total_orders_sum - b.total_orders_sum;
        else if (sortFieldCur === 'lastOrder') {
          if (!a.last_order_date) return 1;
          if (!b.last_order_date) return -1;
          comparison = new Date(a.last_order_date).getTime() - new Date(b.last_order_date).getTime();
        } else if (sortFieldCur === 'debt') comparison = a.total_debt - b.total_debt;
        return sortDir === 'asc' ? comparison : -comparison;
      });
    } else {
      list.sort((a, b) => {
        if (!a.last_order_date) return 1;
        if (!b.last_order_date) return -1;
        return new Date(b.last_order_date).getTime() - new Date(a.last_order_date).getTime();
      });
    }

    const total = list.length;
    const from = (page - 1) * itemsPerPage;
    const pageSlice = list.slice(from, from + itemsPerPage);
    return { filteredAndSorted: list, totalFilteredCount: total, customers: pageSlice };
  }, [allCustomers, searchQueryDebounced, statusFilter, accountFilter, blockedFilter, cityFilter, sortField, sortDirection, page, itemsPerPage]);

  const totalPages = Math.max(1, Math.ceil(totalFilteredCount / itemsPerPage));
  const hasActiveFilters = searchQuery !== '' || statusFilter !== 'all' || accountFilter !== 'all' || blockedFilter !== 'all' || (cityFilter !== 'all' && cityFilter !== '');

  const resetFilters = useCallback(() => {
    setSearchQuery('');
    setSearchQueryDebounced('');
    setStatusFilter('all');
    setAccountFilter('all');
    setBlockedFilter('all');
    setCityFilter('all');
    setPage(1);
  }, []);

  const getStatusBadgeConfig = (status: string) => {
    const badges: Record<string, { color: string; label: string }> = {
      STANDARD: { color: 'bg-gray-100 text-gray-800', label: 'Стандарт' },
      SILVER: { color: 'bg-blue-100 text-blue-800', label: 'Серебро' },
      GOLD: { color: 'bg-yellow-100 text-yellow-800', label: 'Золото' },
    };
    return badges[status] || badges.STANDARD;
  };

  const getStatusBadge = (status: string) => {
    const badge = getStatusBadgeConfig(status);
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.color}`}>
        {badge.label}
      </span>
    );
  };

  const formatDate = (date: string | null) => {
    if (!date) return 'Нет заказов';
    return new Date(date).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };


  const handleSort = (field: 'orders' | 'lastOrder' | 'debt') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
    setPage(1);
  };

  const getSortIcon = (field: 'orders' | 'lastOrder' | 'debt') => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-gray-400" />;
    }
    return sortDirection === 'asc'
      ? <ArrowUp className="w-3 h-3 text-blue-600" />
      : <ArrowDown className="w-3 h-3 text-blue-600" />;
  };

  const handleCustomerClick = (customer: Customer) => {
    if (customer.has_account && customer.id) {
      navigate(`/customers/${customer.id}`);
    } else {
      navigate(`/orders?phone=${encodeURIComponent(customer.phone)}`);
    }
  };


  const hasPriceAccess = (customerId: string | null): boolean => {
    if (!customerId || !store?.id) return false;
    return priceAccessList.some(
      (permission) => permission.profile_id === customerId && permission.store_id === store.id
    );
  };

  const getPriceAccessPermission = (customerId: string | null): PriceAccessPermission | null => {
    if (!customerId || !store?.id) return null;
    return priceAccessList.find(
      (permission) => permission.profile_id === customerId && permission.store_id === store.id
    ) || null;
  };

  const handleGrantPriceAccess = async (customer: Customer, e: React.MouseEvent) => {
    e.stopPropagation();

    if (!customer.has_account || !customer.id || !store?.id) {
      showToast('Можно предоставить доступ только клиентам с личным кабинетом', 'warning');
      return;
    }

    if (hasPriceAccess(customer.id)) {
      showToast('Доступ к ценам уже предоставлен', 'info');
      return;
    }

    if (!confirm(`Предоставить доступ к ценам для ${customer.full_name}?`)) {
      return;
    }

    setLoadingAccess((prev) => ({ ...prev, [customer.id!]: true }));

    try {
      const permission = await grantPriceAccess(store.id, customer.id);
      if (permission) {
        await loadPriceAccess();
        showToast(`Доступ к ценам предоставлен для ${customer.full_name}`, 'success');
      } else {
        showToast('Ошибка при предоставлении доступа', 'error');
      }
    } catch (error) {
      console.error('Error granting price access:', error);
      showToast('Ошибка при предоставлении доступа', 'error');
    } finally {
      setLoadingAccess((prev) => ({ ...prev, [customer.id!]: false }));
    }
  };

  const handleRevokePriceAccess = async (customer: Customer, e: React.MouseEvent) => {
    e.stopPropagation();

    if (!customer.has_account || !customer.id || !store?.id) {
      return;
    }

    const permission = getPriceAccessPermission(customer.id);
    if (!permission) {
      return;
    }

    if (!confirm(`Отозвать доступ к ценам у ${customer.full_name}?`)) {
      return;
    }

    setLoadingAccess((prev) => ({ ...prev, [customer.id!]: true }));

    try {
      const success = await revokePriceAccess(permission.id, store.id);
      if (success) {
        await loadPriceAccess();
        showToast(`Доступ к ценам отозван у ${customer.full_name}`, 'success');
      } else {
        showToast('Ошибка при отзыве доступа', 'error');
      }
    } catch (error) {
      console.error('Error revoking price access:', error);
      showToast('Ошибка при отзыве доступа', 'error');
    } finally {
      setLoadingAccess((prev) => ({ ...prev, [customer.id!]: false }));
    }
  };

  const handleResetPassword = async (customer: Customer, e: React.MouseEvent) => {
    e.stopPropagation();

    if (!customer.has_account || !customer.id) {
      showToast('Можно сбросить пароль только для клиентов с личным кабинетом', 'warning');
      return;
    }

    const newPassword = prompt('Введите новый пароль для клиента (минимум 6 символов):');

    if (!newPassword) {
      return;
    }

    if (newPassword.length < 6) {
      showToast('Пароль должен содержать минимум 6 символов', 'warning');
      return;
    }

    if (!confirm(`Вы уверены, что хотите изменить пароль для ${customer.full_name}?`)) {
      return;
    }

    try {
      const sessionData = localStorage.getItem('session');
      if (!sessionData) {
        showToast('Ошибка авторизации. Пожалуйста, войдите снова.', 'error');
        return;
      }

      const session = JSON.parse(sessionData);

      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/functions/reset-customer-password`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            customer_id: customer.id,
            new_password: newPassword,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Failed to reset password');
      }

      showToast(`Пароль изменён для ${customer.full_name}. Сообщите клиенту новый пароль.`, 'success');
    } catch (error) {
      console.error('Error resetting password:', error);
      showToast(`Ошибка при сбросе пароля: ${error instanceof Error ? error.message : 'Неизвестная ошибка'}`, 'error');
    }
  };

  return (
    <Layout>
      <div className="p-4 md:p-6 max-w-7xl mx-auto">
        <div className="mb-6">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-3">
              <Users className="w-8 h-8 text-blue-600" />
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-gray-900">База клиентов</h1>
                <p className="text-gray-600 text-sm md:text-base">Все клиенты магазина с историей заказов</p>
              </div>
            </div>
            <button
              onClick={() => setShowBroadcastModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium whitespace-nowrap"
            >
              <Send className="w-5 h-5" />
              <span className="hidden sm:inline">Рассылка</span>
            </button>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-6 p-4">
          <div className="flex flex-col gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                type="text"
                placeholder="Поиск по имени или телефону..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none" />
                <select
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent appearance-none bg-white"
                >
                  <option value="all">Все клиенты</option>
                  <option value="with_account">С личным кабинетом</option>
                  <option value="without_account">Без личного кабинета</option>
                </select>
              </div>

              <div className="relative">
                <UserCheck className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent appearance-none bg-white"
                >
                  <option value="all">Все статусы</option>
                  {availableStatuses.map(status => (
                    <option key={status.value} value={status.value}>{status.label}</option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <Ban className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none" />
                <select
                  value={blockedFilter}
                  onChange={(e) => setBlockedFilter(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent appearance-none bg-white"
                >
                  <option value="all">Все клиенты</option>
                  <option value="not_blocked">Активные</option>
                  <option value="blocked">Заблокированные</option>
                </select>
              </div>

              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none" />
                <select
                  value={cityFilter}
                  onChange={(e) => setCityFilter(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent appearance-none bg-white"
                >
                  <option value="all">Все города</option>
                  {availableCities.map(city => (
                    <option key={city} value={city}>{city}</option>
                  ))}
                </select>
              </div>
            </div>

            {hasActiveFilters && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
                <span className="text-xs text-gray-500">Активные фильтры:</span>
                {searchQuery && (
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-blue-50 text-blue-800 text-xs">
                    Поиск: {searchQuery}
                    <button type="button" onClick={() => { setSearchQuery(''); setSearchQueryDebounced(''); }} className="hover:bg-blue-100 rounded p-0.5" aria-label="Сбросить поиск">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {statusFilter !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 text-gray-800 text-xs">
                    {CUSTOMER_STATUS_LABELS[statusFilter as CustomerStatus] || statusFilter}
                    <button type="button" onClick={() => setStatusFilter('all')} className="hover:bg-gray-200 rounded p-0.5" aria-label="Сбросить статус">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {accountFilter !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 text-gray-800 text-xs">
                    {accountFilter === 'with_account' ? 'С аккаунтом' : 'Без аккаунта'}
                    <button type="button" onClick={() => setAccountFilter('all')} className="hover:bg-gray-200 rounded p-0.5" aria-label="Сбросить фильтр аккаунта">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {blockedFilter !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 text-gray-800 text-xs">
                    {blockedFilter === 'blocked' ? 'Заблокированные' : 'Активные'}
                    <button type="button" onClick={() => setBlockedFilter('all')} className="hover:bg-gray-200 rounded p-0.5" aria-label="Сбросить блокировку">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {cityFilter !== 'all' && cityFilter && (
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 text-gray-800 text-xs">
                    {cityFilter}
                    <button type="button" onClick={() => setCityFilter('all')} className="hover:bg-gray-200 rounded p-0.5" aria-label="Сбросить город">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-medium text-blue-600 hover:text-blue-800 hover:underline"
                >
                  Сбросить все
                </button>
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        ) : customers.length === 0 ? (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">Клиенты не найдены</h3>
            <p className="text-gray-600 mb-4">
              {hasActiveFilters
                ? 'По выбранным фильтрам никого не найдено. Измените условия или сбросьте фильтры.'
                : 'В магазине пока нет клиентов с заказами.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium"
              >
                Сбросить фильтры
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="hidden md:block bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                        Клиент
                      </th>
                      <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                        Телефон
                      </th>
                      <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                        Статус
                      </th>
                      <th className="px-2 py-2 text-center text-xs font-medium text-gray-500 uppercase">
                        Связь
                      </th>
                      <th
                        className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100 transition-colors"
                        onClick={() => handleSort('lastOrder')}
                      >
                        <div className="flex items-center gap-1">
                          <span>Посл. заказ</span>
                          {getSortIcon('lastOrder')}
                        </div>
                      </th>
                      <th
                        className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100 transition-colors"
                        onClick={() => handleSort('orders')}
                      >
                        <div className="flex items-center gap-1">
                          <span>Заказов / Сумма</span>
                          {getSortIcon('orders')}
                        </div>
                      </th>
                      <th
                        className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100 transition-colors"
                        onClick={() => handleSort('debt')}
                      >
                        <div className="flex items-center gap-1">
                          <span>Долг</span>
                          {getSortIcon('debt')}
                        </div>
                      </th>
                      <th className="px-2 py-2 text-center text-xs font-medium text-gray-500 uppercase">
                        Доступ к ценам
                      </th>
                      <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                        Действия
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {customers.map((customer, idx) => (
                      <tr
                        key={customer.id ? `id-${customer.id}` : `phone-${customer.phone}-${idx}`}
                        className={`hover:bg-gray-50 cursor-pointer ${customer.is_blocked ? 'bg-red-50' : ''}`}
                        onClick={() => handleCustomerClick(customer)}
                      >
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <div className="flex-shrink-0 h-8 w-8 bg-blue-100 rounded-full flex items-center justify-center">
                              {customer.is_blocked ? (
                                <Ban className="w-4 h-4 text-red-600" />
                              ) : (
                                <UserCheck className="w-4 h-4 text-blue-600" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-gray-900 truncate">{customer.full_name}</div>
                              <div className="text-[10px] text-gray-500">
                                {customer.has_account ? (
                                  <span className="text-green-600 flex items-center gap-0.5">
                                    <CheckCircle className="w-2.5 h-2.5" />
                                    Есть аккаунт
                                  </span>
                                ) : (
                                  <span className="text-gray-400">Без аккаунта</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex items-center text-xs text-gray-900">
                            <Phone className="w-3 h-3 mr-1 text-gray-400" />
                            <span className="truncate">{customer.phone}</span>
                          </div>
                          {customer.city && (
                            <div className="text-[10px] text-gray-500 mt-0.5">📍 {customer.city}</div>
                          )}
                        </td>
                        <td className="px-2 py-2">
                          {getStatusBadge(customer.customer_status)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          {customer.telegram_username ? (
                            <MessageCircle className="w-4 h-4 text-blue-500 mx-auto" />
                          ) : (
                            <span className="text-gray-400 text-xs">-</span>
                          )}
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex items-center text-xs text-gray-900">
                            <Calendar className="w-3 h-3 mr-1 text-gray-400" />
                            <span className="truncate">{formatDate(customer.last_order_date)}</span>
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          <div className="text-xs">
                            <div className="flex items-center text-blue-600 font-medium">
                              <TrendingUp className="w-3 h-3 mr-0.5" />
                              <span className="truncate">{customer.total_orders_count} заказ(ов)</span>
                            </div>
                            <div className="text-gray-900 font-medium mt-0.5 truncate">
                              {formatCurrency(customer.total_orders_sum)}
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          {customer.total_debt > 0 ? (
                            <div className="flex items-center text-xs font-medium text-red-600">
                              <AlertCircle className="w-3 h-3 mr-0.5" />
                              <span className="truncate">{formatCurrency(customer.total_debt)}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-green-600">0 ₸</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-center">
                          {customer.has_account && customer.id && store?.restricted_price_access_enabled ? (
                            hasPriceAccess(customer.id) ? (
                              <div className="flex items-center justify-center gap-1">
                                <Unlock className="w-4 h-4 text-green-600" />
                                <span className="text-[10px] text-green-600 font-medium">Есть доступ</span>
                              </div>
                            ) : (
                              <div className="flex items-center justify-center gap-1">
                                <Lock className="w-4 h-4 text-gray-400" />
                                <span className="text-[10px] text-gray-400">Нет доступа</span>
                              </div>
                            )
                          ) : (
                            <span className="text-xs text-gray-400">-</span>
                          )}
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex items-center gap-1">
                            {customer.has_account && customer.id && store?.restricted_price_access_enabled ? (
                              hasPriceAccess(customer.id) ? (
                                <button
                                  onClick={(e) => handleRevokePriceAccess(customer, e)}
                                  disabled={loadingAccess[customer.id] || false}
                                  className="inline-flex items-center justify-center gap-0.5 px-2 py-1 rounded text-[10px] font-medium bg-red-100 text-red-700 hover:bg-red-200 transition-colors disabled:opacity-50"
                                  title="Отозвать доступ к ценам"
                                >
                                  <Lock className="w-3 h-3" />
                                  Отозвать
                                </button>
                              ) : (
                                <button
                                  onClick={(e) => handleGrantPriceAccess(customer, e)}
                                  disabled={loadingAccess[customer.id] || false}
                                  className="inline-flex items-center justify-center gap-0.5 px-2 py-1 rounded text-[10px] font-medium bg-green-100 text-green-700 hover:bg-green-200 transition-colors disabled:opacity-50"
                                  title="Предоставить доступ к ценам"
                                >
                                  <Unlock className="w-3 h-3" />
                                  Дать доступ
                                </button>
                              )
                            ) : null}
                            {customer.has_account && customer.id ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  handleResetPassword(customer, e);
                                }}
                                className="inline-flex items-center justify-center gap-0.5 px-2 py-1 rounded text-[10px] font-medium bg-blue-100 text-blue-700 hover:bg-blue-200 transition-colors"
                                title="Задать новый пароль"
                              >
                                <Key className="w-3 h-3" />
                                Пароль
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="md:hidden space-y-4">
              {customers.map((customer, idx) => (
                <div
                  key={customer.id ? `id-${customer.id}` : `phone-${customer.phone}-${idx}`}
                  className={`bg-white rounded-lg shadow-sm border border-gray-200 p-4 ${customer.is_blocked ? 'border-red-300 bg-red-50' : ''}`}
                  onClick={() => handleCustomerClick(customer)}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="flex-shrink-0 h-12 w-12 bg-blue-100 rounded-full flex items-center justify-center">
                        {customer.is_blocked ? (
                          <Ban className="w-6 h-6 text-red-600" />
                        ) : (
                          <UserCheck className="w-6 h-6 text-blue-600" />
                        )}
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">{customer.full_name}</h3>
                        <div className="flex items-center gap-2 text-sm text-gray-600 mt-1">
                          <Phone className="w-4 h-4" />
                          {customer.phone}
                        </div>
                      </div>
                    </div>
                    {customer.telegram_username && (
                      <MessageCircle className="w-5 h-5 text-blue-500" />
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Статус:</span>
                      {getStatusBadge(customer.customer_status)}
                    </div>

                    {customer.has_account ? (
                      <div className="text-xs text-green-600 flex items-center gap-1">
                        <CheckCircle className="w-3 h-3" />
                        Клиент имеет личный кабинет
                      </div>
                    ) : (
                      <div className="text-xs text-gray-500">
                        Клиент без личного кабинета (заказы по телефону)
                      </div>
                    )}

                    {customer.has_account && customer.id && store?.restricted_price_access_enabled && (
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-gray-600">Доступ к ценам:</span>
                        {hasPriceAccess(customer.id) ? (
                          <div className="flex items-center gap-1 text-green-600">
                            <Unlock className="w-4 h-4" />
                            <span className="text-sm font-medium">Есть доступ</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-gray-400">
                            <Lock className="w-4 h-4" />
                            <span className="text-sm">Нет доступа</span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Последний заказ:</span>
                      <span className="text-sm font-medium text-gray-900">
                        {formatDate(customer.last_order_date)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Заказов / Сумма:</span>
                      <div className="text-right">
                        <div className="text-sm font-medium text-blue-600">{customer.total_orders_count} заказ(ов)</div>
                        <div className="text-sm font-medium text-gray-900">{formatCurrency(customer.total_orders_sum)}</div>
                      </div>
                    </div>

                    {customer.total_debt > 0 && (
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-gray-600">Долг:</span>
                        <span className="text-sm font-medium text-red-600 flex items-center gap-1">
                          <AlertCircle className="w-4 h-4" />
                          {formatCurrency(customer.total_debt)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-col gap-2">
                    <div className="flex gap-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCustomerClick(customer);
                        }}
                        className="flex-1 bg-primary-600 text-white px-4 py-2 rounded-lg hover:bg-primary-700 transition-colors text-sm font-medium"
                      >
                        {customer.has_account ? 'Открыть профиль' : 'Показать заказы'}
                      </button>

                      {customer.has_account && customer.id && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleResetPassword(customer, e);
                          }}
                          className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-100 text-blue-700 hover:bg-blue-200 transition-colors"
                          title="Задать новый пароль"
                        >
                          <Key className="w-5 h-5" />
                        </button>
                      )}
                    </div>

                    {customer.has_account && customer.id && store?.restricted_price_access_enabled && (
                      <div className="flex gap-2">
                        {hasPriceAccess(customer.id) ? (
                          <button
                            onClick={(e) => handleRevokePriceAccess(customer, e)}
                            disabled={loadingAccess[customer.id] || false}
                            className="flex-1 px-4 py-2 rounded-lg text-sm font-medium bg-red-100 text-red-700 hover:bg-red-200 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                            title="Отозвать доступ к ценам"
                          >
                            <Lock className="w-4 h-4" />
                            Отозвать доступ к ценам
                          </button>
                        ) : (
                          <button
                            onClick={(e) => handleGrantPriceAccess(customer, e)}
                            disabled={loadingAccess[customer.id] || false}
                            className="flex-1 px-4 py-2 rounded-lg text-sm font-medium bg-green-100 text-green-700 hover:bg-green-200 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                            title="Предоставить доступ к ценам"
                          >
                            <Unlock className="w-4 h-4" />
                            Дать доступ к ценам
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex items-center justify-between flex-wrap gap-2">
              <button
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page === 1}
                className="px-4 py-2 border border-gray-300 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
              >
                Назад
              </button>
              <span className="text-sm text-gray-600">
                Страница {page} из {totalPages}
                {totalFilteredCount > 0 && (
                  <span className="text-gray-500 ml-1">
                    (показано {(page - 1) * itemsPerPage + 1}–{Math.min(page * itemsPerPage, totalFilteredCount)} из {totalFilteredCount})
                  </span>
                )}
              </span>
              <button
                onClick={() => setPage(page + 1)}
                disabled={page >= totalPages}
                className="px-4 py-2 border border-gray-300 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
              >
                Вперед
              </button>
            </div>
          </>
        )}

        {showBroadcastModal && store && (
          <BroadcastMessageModal
            onClose={() => setShowBroadcastModal(false)}
            storeId={store.id}
          />
        )}
      </div>
    </Layout>
  );
}
