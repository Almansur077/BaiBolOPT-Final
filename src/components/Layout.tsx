import { ReactNode, useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { apiClient } from '../lib/api-client';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Settings,
  LogOut,
  Store,
  Menu,
  X,
  Bot,
  Users,
  Warehouse,
  FileText,
  TrendingUp,
  BarChart3,
  Send,
  Bell,
  CheckSquare2,
  ShoppingBag,
  BookOpen,
} from 'lucide-react';

interface LayoutProps {
  children: ReactNode;
}

// owner в БД — показываем меню как для seller (роль не используется при создании)
const navigation = [
  { name: 'Панель', href: '/dashboard', icon: LayoutDashboard, roles: ['seller', 'owner', 'manager', 'picker'], pickerName: 'На сборку' },
  { name: 'Каталог', href: '/catalog', icon: Package, roles: ['seller', 'owner', 'manager'] },
  { name: 'Публикации', href: '/publications', icon: Send, roles: ['seller', 'owner', 'manager'] },
  { name: 'Заказы', href: '/orders', icon: ShoppingCart, roles: ['seller', 'owner', 'manager', 'picker'] },
  { name: 'База клиентов', href: '/customers', icon: Users, roles: ['seller', 'owner', 'manager'] },
  { name: 'Склад', href: '/inventory', icon: Warehouse, roles: ['seller', 'owner', 'manager', 'picker'] },
  { name: 'Задачи', href: '/tasks', icon: CheckSquare2, roles: ['seller', 'owner', 'manager', 'picker'] },
  { name: 'Аналитика', href: '/analytics', icon: TrendingUp, roles: ['seller', 'owner', 'manager'] },
  { name: 'Отчеты', href: '/reports', icon: BarChart3, roles: ['seller', 'owner', 'manager'] },
  { name: 'Закупки', href: '/purchase', icon: ShoppingBag, roles: ['manager', 'seller', 'owner'] },
  { name: 'Сотрудники', href: '/team', icon: Users, roles: ['seller', 'owner'] },
  { name: 'AI Аналитика', href: '/ai-analytics', icon: Bot, roles: ['seller', 'owner', 'manager'] },
  { name: 'Уведомления', href: '/notifications', icon: Bell, roles: ['manager', 'picker'] },
  { name: 'Настройки', href: '/settings', icon: Settings, roles: ['seller', 'owner'] },
  { name: 'Руководство пользователя', href: '/manual', icon: BookOpen, roles: ['seller', 'owner', 'manager', 'picker'] },
];

export default function Layout({ children }: LayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { profile, signOut } = useAuth();
  const { store } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [newOrdersCount, setNewOrdersCount] = useState(0);
  const [pickingOrdersCount, setPickingOrdersCount] = useState(0);

  // Не опрашивать счётчики заказов на страницах, где бейджи не нужны или данные уже грузятся (уменьшает лишние запросы к API)
  const skipOrdersPolling = ['/settings', '/manual', '/dashboard', '/analytics', '/ai-analytics', '/publications', '/orders', '/team'].includes(location.pathname);
  const ordersCountsLoadingRef = useRef(false);

  useEffect(() => {
    if (store?.id && !skipOrdersPolling) {
      loadOrdersCounts();
      const interval = setInterval(loadOrdersCounts, 30000);
      return () => clearInterval(interval);
    }
  }, [store?.id, skipOrdersPolling]);

  async function loadOrdersCounts() {
    if (!store?.id) return;
    if (ordersCountsLoadingRef.current) return;

    ordersCountsLoadingRef.current = true;
    try {
      const stats = await apiClient.get(`/api/orders/stats?store_id=${store.id}`);
      setNewOrdersCount(stats?.new ?? 0);
      setPickingOrdersCount(stats?.picking ?? 0);
    } catch (error) {
      console.error('Error loading orders counts:', error);
    } finally {
      ordersCountsLoadingRef.current = false;
    }
  }

  async function handleSignOut() {
    try {
      await signOut();
      navigate('/');
    } catch (error) {
      console.error('Error signing out:', error);
    }
  }

  const filteredNavigation = navigation.filter(
    (item) => !profile || item.roles.includes(profile.role)
  );

  return (
    <div className="min-h-screen bg-gray-50 flex overflow-x-hidden">
      {/* Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-gray-200">
        <div className="flex items-center h-16 px-6 border-b border-gray-200">
          <Store className="w-8 h-8 text-primary-600" />
          <span className="ml-2 text-lg font-bold text-gray-900 truncate">
            {store?.name || 'B2B Платформа'}
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 overflow-y-auto">
          <div className="space-y-0.5">
            {filteredNavigation.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.href;
              const isPicker = profile?.role === 'picker';
              const showBadge = isPicker
                ? (item.href === '/dashboard' && pickingOrdersCount > 0)
                : (item.href === '/orders' && newOrdersCount > 0);
              const badgeCount = isPicker && item.href === '/dashboard' ? pickingOrdersCount : newOrdersCount;
              const displayName = (item as any).pickerName && isPicker ? (item as any).pickerName : item.name;

              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={`flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition ${
                    isActive
                      ? 'bg-primary-50 text-primary-700'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <div className="flex items-center min-w-0">
                    <Icon className="w-4 h-4 mr-2 flex-shrink-0" />
                    <span className="truncate">{displayName}</span>
                  </div>
                  {showBadge && (
                    <span className="flex items-center justify-center w-5 h-5 text-[10px] font-bold text-white bg-red-600 rounded-full animate-pulse flex-shrink-0 ml-1">
                      {badgeCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="p-3 border-t border-gray-200">
          <div className="mb-2">
            <div className="text-xs font-medium text-gray-900 truncate">{profile?.full_name}</div>
            <div className="text-[10px] text-gray-500">
              {profile?.role === 'seller' && 'Продавец'}
              {profile?.role === 'manager' && 'Менеджер'}
              {profile?.role === 'picker' && 'Сборщик'}
              {profile?.role === 'customer' && 'Покупатель'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center px-3 py-1.5 text-xs text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
            aria-label="Выйти из аккаунта"
          >
            <LogOut className="w-3.5 h-3.5 mr-1.5" />
            Выйти
          </button>
        </div>
      </aside>

      {/* Mobile Header — z-30 чтобы кнопка «Закрыть» была выше overlay меню (z-20) и всегда кликабельна */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-30 bg-white border-b border-gray-200">
        <div className="flex items-center justify-between h-16 px-4">
          <div className="flex items-center min-w-0">
            <Store className="w-8 h-8 text-primary-600 flex-shrink-0" />
            <span className="ml-2 text-lg font-bold text-gray-900 truncate">
              {store?.name || 'B2B'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg"
            aria-label={mobileMenuOpen ? 'Закрыть меню' : 'Открыть меню'}
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-20 bg-black bg-opacity-50" onClick={() => setMobileMenuOpen(false)} aria-hidden="true">
          <div className="fixed inset-y-0 left-0 w-64 z-20 bg-white flex flex-col shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center h-14 px-4 border-b border-gray-200 flex-shrink-0">
              <Store className="w-6 h-6 text-primary-600" />
              <span className="ml-2 text-base font-bold text-gray-900 truncate">
                {store?.name || 'B2B'}
              </span>
            </div>
            <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
              {filteredNavigation.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.href;
                const isPicker = profile?.role === 'picker';
                const showBadge = isPicker
                  ? (item.href === '/dashboard' && pickingOrdersCount > 0)
                  : (item.href === '/orders' && newOrdersCount > 0);
                const badgeCount = isPicker && item.href === '/dashboard' ? pickingOrdersCount : newOrdersCount;
                const displayName = (item as any).pickerName && isPicker ? (item as any).pickerName : item.name;

                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition ${
                      isActive
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <div className="flex items-center min-w-0">
                      <Icon className="w-4 h-4 mr-2 flex-shrink-0" />
                      <span className="truncate">{displayName}</span>
                    </div>
                    {showBadge && (
                      <span className="flex items-center justify-center w-5 h-5 text-[10px] font-bold text-white bg-red-600 rounded-full animate-pulse flex-shrink-0 ml-1">
                        {badgeCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
            <div className="p-3 border-t border-gray-200 flex-shrink-0">
              <div className="mb-2">
                <div className="font-medium text-gray-900 text-xs truncate">{profile?.full_name}</div>
                <div className="text-[10px] text-gray-500">
                  {profile?.role === 'seller' && 'Продавец'}
                  {profile?.role === 'manager' && 'Менеджер'}
                  {profile?.role === 'picker' && 'Сборщик'}
                  {profile?.role === 'customer' && 'Покупатель'}
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center px-3 py-1.5 text-xs text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                aria-label="Выйти из аккаунта"
              >
                <LogOut className="w-3.5 h-3.5 mr-1.5" />
                Выйти
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:ml-64 overflow-x-hidden">
        <div className="lg:pt-0 pt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
