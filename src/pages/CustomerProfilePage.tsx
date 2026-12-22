import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { useLoyalty } from '../hooks/useLoyalty';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { loadPriceAccessList, hasPriceAccess, type PriceAccessPermission } from '../lib/priceAccess';

type Order = Database['public']['Tables']['orders']['Row'];
import {
  User,
  Phone,
  MapPin,
  ShoppingBag,
  Package,
  Clock,
  ChevronRight,
  LogOut,
  Home,
  CreditCard,
  TrendingUp,
  ArrowRight,
  Sparkles,
  Send,
  Ban,
  AlertTriangle,
  Pencil,
  RefreshCw,
  X,
} from 'lucide-react';
import CustomerTelegramSettings from '../components/CustomerTelegramSettings';
import CitySelect from '../components/CitySelect';
import { statusConfig } from '../lib/constants';

const NO_PRICE_ACCESS_MSG = 'У вас нет доступа к ценам. Для просмотра каталога и оформления заказов необходим доступ к ценам. Свяжитесь с нами для получения доступа.';

export default function CustomerProfilePage() {
  const navigate = useNavigate();
  const { user, profile, refreshProfile, signOut } = useAuth();
  const { store } = useStore();
  const loyalty = useLoyalty();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [stats, setStats] = useState({
    totalOrders: 0,
    totalSpent: 0,
    totalPaid: 0,
    pendingOrders: 0,
    totalDebt: 0,
  });
  const [priceAccessList, setPriceAccessList] = useState<PriceAccessPermission[]>([]);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileEditForm, setProfileEditForm] = useState({ full_name: '', city: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const currentTier = loyalty.getCurrentTier();
  const nextTier = loyalty.getNextTier();
  const progressToNextTier = loyalty.getProgressToNextTier();
  const allTiers = loyalty.getLoyaltyTiers();
  // Для отображения прогресса лояльности берём максимум из profile.total_purchases и суммы оплаченного по заказам,
  // чтобы корректно показывать прогресс даже до пересчёта на бэкенде (программа учитывает только оплаченные суммы)
  const effectiveTotalPurchases = Math.max(
    Number(profile?.total_purchases) || 0,
    Number.isFinite(stats.totalPaid) ? stats.totalPaid : 0
  );
  const effectiveProgressToNextTier = nextTier
    ? Math.min(100, Math.floor((effectiveTotalPurchases / nextTier.threshold) * 100))
    : 100;

  const canGoToCatalog = useCallback(() => {
    if (store?.restricted_price_access_enabled && !hasPriceAccess(store, profile, priceAccessList)) {
      alert(NO_PRICE_ACCESS_MSG);
      return false;
    }
    navigate('/');
    return true;
  }, [store, profile, priceAccessList, navigate]);

  const loadOrders = useCallback(async () => {
    if (!user || !profile?.phone) return;
    setOrdersError(null);
    try {
      // Загружаем все заказы клиента для корректной статистики (лимит 500 чтобы не перегружать запрос возвратов)
      const allOrdersResult = await apiClient
        .from('orders')
        .select('*')
        .eq('customer_phone', profile.phone)
        .order('created_at', { ascending: false })
        .limit(500);

      if (allOrdersResult.error) throw allOrdersResult.error;

      const allOrdersList = (allOrdersResult.data || []) as Order[];
      // В блоке «Мои заказы» показываем только последние 10
      setOrders(allOrdersList.slice(0, 10));

      if (allOrdersList.length === 0) {
        setStats({ totalOrders: 0, totalSpent: 0, totalPaid: 0, pendingOrders: 0, totalDebt: 0 });
        setLoading(false);
        return;
      }

      const toNum = (v: unknown): number => {
        if (v == null) return 0;
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
      };

      // Общая сумма покупок — сумма заказов (total_amount) по всем заказам, кроме отменённых и возвращённых
      const totalSpent = allOrdersList
        .filter((o) => !['cancelled', 'returned'].includes(o.status))
        .reduce((sum, order) => sum + toNum(order.total_amount), 0);

      // Для программы лояльности — только оплаченные суммы по завершённым заказам
      const totalPaid = allOrdersList
        .filter((o) => ['completed', 'delivered'].includes(o.status))
        .reduce((sum, order) => sum + toNum(order.paid_amount), 0);

      const pendingOrders = allOrdersList.filter(
        (o) => !['completed', 'delivered', 'cancelled', 'returned'].includes(o.status)
      ).length;

      // Долг по заказам: сумма debt_amount из API (бэкенд учитывает возвраты: amountDue - paid, amountDue = total - return_amount)
      const totalDebt = allOrdersList
        .filter((o) => !['cancelled', 'returned'].includes(o.status))
        .reduce((sum, order) => sum + Math.max(0, toNum(order.debt_amount)), 0);

      setStats({
        totalOrders: allOrdersList.length,
        totalSpent,
        totalPaid,
        pendingOrders,
        totalDebt,
      });
    } catch (error) {
      console.error('Error loading orders:', error);
      setOrdersError('Не удалось загрузить заказы. Проверьте соединение и попробуйте снова.');
    } finally {
      setLoading(false);
    }
  }, [user, profile?.phone]);

  useEffect(() => {
    if (user && profile?.role === 'customer') {
      loadOrders();
    } else if (profile && profile.role !== 'customer') {
      navigate('/dashboard');
    }
  }, [user, profile?.role, profile?.phone, loadOrders, navigate]);

  useEffect(() => {
    const onFocus = () => {
      if (user && profile?.role === 'customer') loadOrders();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [user, profile?.role, loadOrders]);

  useEffect(() => {
    // API требует JWT — загружаем только для авторизованных
    if (store?.id && store?.restricted_price_access_enabled && profile) {
      loadPriceAccessList(store.id).then(setPriceAccessList);
    } else {
      setPriceAccessList([]);
    }
  }, [store, profile]);

  // Проверка блокировки клиента
  if (profile?.is_blocked) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <Ban className="w-12 h-12 text-red-600" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-3">Аккаунт заблокирован</h2>
          <p className="text-gray-600 mb-6">
            Ваш аккаунт временно заблокирован. Вы не можете просматривать каталог и оформлять заказы.
          </p>
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
              <div className="text-left">
                <p className="text-sm font-medium text-yellow-900 mb-1">Свяжитесь с магазином</p>
                <p className="text-sm text-yellow-700">
                  Для разблокировки аккаунта обратитесь к администратору магазина.
                </p>
              </div>
            </div>
          </div>
          {store?.phone && (
            <a
              href={`tel:${store.phone}`}
              className="inline-flex items-center gap-2 px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors font-medium"
            >
              <Phone className="w-5 h-5" />
              Позвонить в магазин
            </a>
          )}
          <button
            onClick={handleLogout}
            className="block w-full mt-4 px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
          >
            Выйти из аккаунта
          </button>
        </div>
      </div>
    );
  }

  async function handleLogout() {
    await signOut();
    navigate('/');
  }

  async function handleSaveProfile() {
    if (!profile?.id) return;
    setSavingProfile(true);
    try {
      const { error } = await apiClient
        .from('profiles')
        .update({
          full_name: profileEditForm.full_name.trim() || profile.full_name,
          city: profileEditForm.city.trim() || null,
        })
        .eq('id', profile.id)
        .execute();
      if (error) throw error;
      await refreshProfile();
      setEditingProfile(false);
    } catch (e) {
      console.error('Error saving profile:', e);
      alert('Не удалось сохранить данные. Попробуйте позже.');
    } finally {
      setSavingProfile(false);
    }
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
                <h1 className="text-2xl font-bold text-gray-900">{store?.name}</h1>
                <p className="text-sm text-gray-600">Личный кабинет</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={canGoToCatalog}
                className="px-4 py-2 text-gray-700 hover:text-blue-600 transition flex items-center gap-2"
                aria-label="Перейти в каталог"
              >
                <Home className="w-5 h-5" />
                <span className="hidden sm:inline">Каталог</span>
              </button>
              <button
                onClick={handleLogout}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition flex items-center gap-2"
                aria-label="Выйти из аккаунта"
              >
                <LogOut className="w-5 h-5" />
                <span className="hidden sm:inline">Выйти</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-6">
          <button
            type="button"
            onClick={canGoToCatalog}
            className="w-full text-left bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 rounded-2xl shadow-lg overflow-hidden cursor-pointer hover:shadow-xl transition-all duration-300 transform hover:scale-[1.02]"
            aria-label={store?.restricted_price_access_enabled && !hasPriceAccess(store, profile, priceAccessList) ? 'Доступ к каталогу ограничен' : 'Перейти в каталог'}
          >
            <div className="p-8 relative">
              <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-5 rounded-full -mr-32 -mt-32"></div>
              <div className="absolute bottom-0 left-0 w-48 h-48 bg-white opacity-5 rounded-full -ml-24 -mb-24"></div>

              <div className="relative z-10">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-3">
                      <Sparkles className="w-8 h-8 text-yellow-300" />
                      <h2 className="text-3xl font-bold text-white">Начните покупки сейчас!</h2>
                    </div>
                    <p className="text-blue-100 text-lg mb-6 max-w-2xl">
                      Откройте для себя широкий ассортимент товаров по выгодным ценам. Специальные предложения и скидки ждут вас!
                    </p>
                    <div className="flex items-center gap-2 text-white font-semibold text-lg">
                      <span>
                        {store?.restricted_price_access_enabled && !hasPriceAccess(store, profile, priceAccessList)
                          ? 'Доступ к каталогу ограничен'
                          : 'Перейти в каталог'}
                      </span>
                      <ArrowRight className="w-6 h-6" />
                    </div>
                  </div>
                  <div className="hidden lg:block">
                    <ShoppingBag className="w-32 h-32 text-white opacity-20" />
                  </div>
                </div>
              </div>
            </div>
          </button>

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-900">Мой профиль</h2>
              {!editingProfile ? (
                <button
                  type="button"
                  onClick={() => {
                    setProfileEditForm({
                      full_name: profile?.full_name || '',
                      city: profile?.city || '',
                    });
                    setEditingProfile(true);
                  }}
                  className="flex items-center gap-2 text-blue-600 hover:text-blue-700 font-medium"
                  aria-label="Редактировать профиль"
                >
                  <Pencil className="w-5 h-5" />
                  Редактировать
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingProfile(false)}
                    className="p-2 text-gray-500 hover:text-gray-700 rounded-lg"
                    aria-label="Отмена"
                  >
                    <X className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    disabled={savingProfile}
                    className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 font-medium"
                  >
                    {savingProfile ? 'Сохранение…' : 'Сохранить'}
                  </button>
                </div>
              )}
            </div>
            <div className="grid md:grid-cols-2 gap-6">
                {editingProfile ? (
                  <>
                    <div>
                      <label className="block text-sm text-gray-600 mb-1">Имя</label>
                      <input
                        type="text"
                        value={profileEditForm.full_name}
                        onChange={(e) => setProfileEditForm((f) => ({ ...f, full_name: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                        placeholder="Ваше имя"
                      />
                    </div>
                    <div>
                      <CitySelect
                        countryCode="KZ"
                        value={profileEditForm.city}
                        onChange={(value) => setProfileEditForm((f) => ({ ...f, city: value }))}
                        label="Город"
                        placeholder="Город доставки"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-start gap-4">
                      <div className="p-3 bg-blue-100 rounded-lg">
                        <User className="w-6 h-6 text-blue-600" />
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Имя</p>
                        <p className="text-lg font-semibold text-gray-900">{profile?.full_name}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-4">
                      <div className="p-3 bg-green-100 rounded-lg">
                        <Phone className="w-6 h-6 text-green-600" />
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Телефон</p>
                        <p className="text-lg font-semibold text-gray-900">{profile?.phone}</p>
                      </div>
                    </div>
                    {(profile?.city != null && profile.city !== '') && (
                      <div className="flex items-start gap-4 md:col-span-2">
                        <div className="p-3 bg-amber-100 rounded-lg">
                          <MapPin className="w-6 h-6 text-amber-600" />
                        </div>
                        <div>
                          <p className="text-sm text-gray-600">Город</p>
                          <p className="text-lg font-semibold text-gray-900">{profile.city}</p>
                        </div>
                      </div>
                    )}
                  </>
                )}
            </div>
          </div>

          {currentTier && Boolean(store?.loyalty_program_enabled) && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-gray-900">Программа лояльности</h2>
                <div className={`flex items-center gap-2 px-4 py-2 rounded-full ${
                  currentTier.status === 'STANDARD'
                    ? 'bg-gray-50 text-gray-700 border-2 border-gray-200'
                    : currentTier.status === 'SILVER'
                    ? 'bg-blue-50 text-blue-700 border-2 border-blue-300'
                    : 'bg-yellow-50 text-yellow-700 border-2 border-yellow-400'
                } font-semibold`}>
                  <span>{currentTier.icon}</span>
                  {currentTier.label}
                </div>
              </div>

              <div className="space-y-6">
                <div className="mb-4">
                  <div className="flex items-center justify-between text-sm mb-2">
                    <span className="text-gray-600">Ваш прогресс</span>
                    {nextTier ? (
                      <span className="font-semibold text-gray-900">
                        {loyalty.formatPrice(effectiveTotalPurchases)} / {loyalty.formatPrice(nextTier.threshold)}
                      </span>
                    ) : (
                      <span className="font-semibold text-green-600">Максимальный статус!</span>
                    )}
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(effectiveProgressToNextTier, 100)}%` }}
                    ></div>
                  </div>
                  {nextTier && (
                    <p className="text-sm text-gray-600 mt-2">
                      До статуса <span className="font-semibold">{nextTier.label}</span> осталось:{' '}
                      <span className="font-semibold text-blue-600">
                        {loyalty.formatPrice(Math.max(0, nextTier.threshold - effectiveTotalPurchases))}
                      </span>
                    </p>
                  )}
                </div>

                <div>
                  <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-blue-600" />
                    Уровни программы
                  </h3>
                  <div className="grid md:grid-cols-3 gap-4">
                    {allTiers.map((tier) => {
                      const isCurrentTier = tier.status === currentTier.status;
                      const isReached = effectiveTotalPurchases >= tier.threshold;
                      return (
                        <div
                          key={tier.status}
                          className={`p-4 rounded-lg border-2 transition ${
                            isCurrentTier
                              ? 'border-blue-500 bg-blue-50'
                              : isReached
                              ? 'border-green-300 bg-green-50'
                              : 'border-gray-200 bg-gray-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 mb-2">
                            <span className="text-xl">{tier.icon}</span>
                            <span className="font-semibold text-gray-900">{tier.label}</span>
                          </div>
                          {isCurrentTier && (
                            <span className="inline-block text-xs bg-primary-600 text-white px-2 py-0.5 rounded-full mb-2">
                              Текущий
                            </span>
                          )}
                          <div className="text-sm font-semibold text-gray-700 mb-1">
                            {tier.discount}% скидка
                          </div>
                          <p className="text-xs text-gray-600">
                            {tier.threshold > 0
                              ? `От ${loyalty.formatPrice(tier.threshold)}`
                              : 'Начальный уровень'}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="grid md:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-2">
                <div className="p-3 bg-blue-100 rounded-lg">
                  <ShoppingBag className="w-6 h-6 text-blue-600" />
                </div>
              </div>
              <p className="text-sm text-gray-600">Всего заказов</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">{stats.totalOrders === 0 ? 'Нет' : stats.totalOrders}</p>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-2">
                <div className="p-3 bg-green-100 rounded-lg">
                  <CreditCard className="w-6 h-6 text-green-600" />
                </div>
              </div>
              <p className="text-sm text-gray-600">Общая сумма покупок</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">
                {loyalty.formatPrice(Number.isFinite(stats.totalSpent) ? stats.totalSpent : 0)}
              </p>
              <p className="text-sm text-gray-500 mt-2">Долг по заказам</p>
              <p className={`text-lg font-semibold mt-0.5 ${stats.totalDebt > 0 ? 'text-amber-600' : 'text-gray-600'}`}>
                {stats.totalDebt > 0 ? loyalty.formatPrice(Number.isFinite(stats.totalDebt) ? stats.totalDebt : 0) : 'Нет долга'}
              </p>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-2">
                <div className="p-3 bg-orange-100 rounded-lg">
                  <Clock className="w-6 h-6 text-orange-600" />
                </div>
              </div>
              <p className="text-sm text-gray-600">Заказов в обработке</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">{stats.pendingOrders === 0 ? 'Нет' : stats.pendingOrders}</p>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-3 mb-6">
              <Send className="w-6 h-6 text-blue-600" />
              <h2 className="text-2xl font-bold text-gray-900">Telegram уведомления</h2>
            </div>
            <CustomerTelegramSettings storeId={orders[0]?.store_id ?? profile?.store_id ?? store?.id} />
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-900">Мои заказы</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => loadOrders()}
                  disabled={loading}
                  className="p-2 text-gray-500 hover:text-blue-600 rounded-lg disabled:opacity-50"
                  aria-label="Обновить список заказов"
                  title="Обновить"
                >
                  <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  onClick={() => navigate('/customer/orders')}
                  className="text-blue-600 hover:text-blue-700 font-medium flex items-center gap-2"
                >
                  Все заказы
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>

            {ordersError ? (
              <div className="text-center py-8">
                <p className="text-red-600 mb-4">{ordersError}</p>
                <button
                  type="button"
                  onClick={() => { setLoading(true); loadOrders(); }}
                  className="px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition font-medium"
                >
                  Повторить
                </button>
              </div>
            ) : loading ? (
              <div className="space-y-4" aria-busy="true" aria-label="Загрузка заказов">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-4 p-4 border border-gray-200 rounded-lg animate-pulse">
                    <div className="h-10 w-24 bg-gray-200 rounded" />
                    <div className="flex-1">
                      <div className="h-4 bg-gray-200 rounded w-1/3 mb-2" />
                      <div className="h-3 bg-gray-100 rounded w-1/4" />
                    </div>
                  </div>
                ))}
              </div>
            ) : orders.length === 0 ? (
              <div className="text-center py-12">
                <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Нет заказов</h3>
                <p className="text-gray-600 mb-6">Вы еще не сделали ни одного заказа</p>
                <button
                  type="button"
                  onClick={canGoToCatalog}
                  className="px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition font-medium"
                >
                  {store?.restricted_price_access_enabled && !hasPriceAccess(store, profile, priceAccessList)
                    ? 'Доступ к каталогу ограничен'
                    : 'Перейти в каталог'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.slice(0, 5).map((order) => (
                  <div
                    key={order.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/customer/orders/${order.id}`)}
                    onKeyDown={(e) => e.key === 'Enter' && navigate(`/customer/orders/${order.id}`)}
                    className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition cursor-pointer"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <span className="font-semibold text-gray-900">
                          Заказ #{order.order_number}
                        </span>
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded-full ${
                            statusConfig[order.status as keyof typeof statusConfig]?.color ||
                            'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {statusConfig[order.status as keyof typeof statusConfig]?.label ||
                            order.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-sm text-gray-600">
                        <span className="flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          {new Date(order.created_at).toLocaleString('ru-RU', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span className="font-medium text-gray-900">
                          {loyalty.formatPrice(order.total_amount)}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-400" />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Компактный блок: преимущества + Telegram */}
          <div className="bg-gradient-to-br from-blue-50 to-indigo-100 rounded-2xl border border-blue-200 p-4 md:p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4 text-center">Удобства и уведомления</h2>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white/80 rounded-xl p-3 border border-blue-100">
                <span className="text-xl">📊</span>
                <h3 className="font-semibold text-gray-800 text-sm mt-1">История заказов</h3>
                <p className="text-xs text-gray-600">Вся история в одном месте</p>
              </div>
              <div className="bg-white/80 rounded-xl p-3 border border-blue-100">
                <span className="text-xl">🛍️</span>
                <h3 className="font-semibold text-gray-800 text-sm mt-1">Онлайн каталог</h3>
                <p className="text-xs text-gray-600">Заказывайте товары онлайн</p>
              </div>
              {Boolean(store?.loyalty_program_enabled) && (
                <div className="bg-white/80 rounded-xl p-3 border border-blue-100">
                  <span className="text-xl">🎁</span>
                  <h3 className="font-semibold text-gray-800 text-sm mt-1">Лояльность</h3>
                  <p className="text-xs text-gray-600">Скидки и бонусы</p>
                </div>
              )}
              <div className="bg-gradient-to-r from-blue-500/90 to-cyan-500/90 rounded-xl p-3 border border-blue-300">
                <span className="text-xl">📱</span>
                <h3 className="font-semibold text-white text-sm mt-1">Telegram</h3>
                <p className="text-xs text-blue-50">Уведомления о статусах заказов</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
