import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { apiClient } from '../lib/api-client';
import { Store as StoreIcon } from 'lucide-react';
import PhoneInput from '../components/PhoneInput';
import { optimizeImageUrl } from '../lib/image-optimization';
import type { Store } from '../types';

/** Скрытое поле для honeypot (боты заполняют, люди — нет) */
const honeypotStyle: React.CSSProperties = {
  position: 'absolute',
  left: '-9999px',
  width: 1,
  height: 1,
  opacity: 0,
  pointerEvents: 'none',
};

export default function LoginPage() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [store, setStore] = useState<Store | null>(null);
  const pageLoadedAt = useRef(Math.floor(Date.now() / 1000));
  const { signIn, user, profile } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    loadStore();
  }, []);

  async function loadStore() {
    try {
      const result = await apiClient
        .from('stores')
        .select('*')
        .limit(1)
        .maybeSingle();

      if (result.data) setStore(result.data);
    } catch (error) {
      console.error('Error loading store:', error);
    }
  }

  useEffect(() => {
    if (user && profile) {
      if (profile.role === 'customer') {
        navigate('/', { replace: true });
      } else if (profile.role === 'picker') {
        navigate('/orders', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    }
  }, [user, profile, navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await signIn(phone, password, {
        website: honeypot,
        page_loaded_at: pageLoadedAt.current,
      });
    } catch (err: unknown) {
      console.error('Login error:', err);
      setError(err instanceof Error ? err.message : 'Неверный номер телефона или пароль');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-8 px-4">
      <div className="max-w-7xl mx-auto">
        {/* Десктоп: форма по центру */}
        <div className="hidden lg:flex items-center justify-center min-h-[calc(100vh-4rem)]">
          {/* Форма логина */}
          <div className="max-w-md w-full">
            <div className="bg-white rounded-2xl shadow-xl p-8">
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-white rounded-xl mb-4 border border-gray-200">
                  {store?.logo_url ? (
                    <img
                      src={optimizeImageUrl(store.logo_url, 200)}
                      alt={store.name}
                      className="w-full h-full object-contain rounded-xl"
                      loading="eager"
                      decoding="async"
                    />
                  ) : (
                    <StoreIcon className="w-8 h-8 text-blue-600" />
                  )}
                </div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">
                  {store?.name || 'B2B Платформа'}
                </h1>
                <p className="text-gray-600">
                  Вход в личный кабинет
                </p>
              </div>

              {error && (
                <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Honeypot: скрытое поле, боты заполняют — запрос отклоняется на бэкенде */}
                <div aria-hidden="true" style={honeypotStyle}>
                  <label htmlFor="website-d">Сайт</label>
                  <input
                    id="website-d"
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-2">
                    Номер телефона
                  </label>
                  <PhoneInput
                    value={phone}
                    onChange={setPhone}
                    required
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                    placeholder="+7 (___) ___-__-__"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                    Пароль
                  </label>
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                    placeholder="••••••••"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] py-3 px-4 bg-blue-600 hover:bg-primary-700 text-white font-medium rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? 'Вход...' : 'Войти'}
                </button>
              </form>

              <div className="mt-6 text-center text-sm text-gray-600">
                <p>
                  Нет аккаунта?{' '}
                  <Link to="/register" className="text-blue-600 hover:text-blue-700 font-medium">
                    Зарегистрироваться
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Мобильная версия: форма по центру, преимущества снизу */}
        <div className="lg:hidden flex flex-col items-center min-h-[calc(100vh-4rem)]">
          {/* Форма логина по центру */}
          <div className="w-full max-w-md mb-8">
            <div className="bg-white rounded-2xl shadow-xl p-8">
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-white rounded-xl mb-4 border border-gray-200">
                  {store?.logo_url ? (
                    <img
                      src={optimizeImageUrl(store.logo_url, 200)}
                      alt={store.name}
                      className="w-full h-full object-contain rounded-xl"
                      loading="eager"
                      decoding="async"
                    />
                  ) : (
                    <StoreIcon className="w-8 h-8 text-blue-600" />
                  )}
                </div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">
                  {store?.name || 'B2B Платформа'}
                </h1>
                <p className="text-gray-600">
                  Вход в личный кабинет
                </p>
              </div>

              {error && (
                <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-6">
                <div aria-hidden="true" style={honeypotStyle}>
                  <label htmlFor="website-m">Сайт</label>
                  <input
                    id="website-m"
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="phone-mobile" className="block text-sm font-medium text-gray-700 mb-2">
                    Номер телефона
                  </label>
                  <PhoneInput
                    value={phone}
                    onChange={setPhone}
                    required
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                    placeholder="+7 (___) ___-__-__"
                  />
                </div>

                <div>
                  <label htmlFor="password-mobile" className="block text-sm font-medium text-gray-700 mb-2">
                    Пароль
                  </label>
                  <input
                    id="password-mobile"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                    placeholder="••••••••"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] py-3 px-4 bg-blue-600 hover:bg-primary-700 text-white font-medium rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? 'Вход...' : 'Войти'}
                </button>
              </form>

              <div className="mt-6 text-center text-sm text-gray-600">
                <p>
                  Нет аккаунта?{' '}
                  <Link to="/register" className="text-blue-600 hover:text-blue-700 font-medium">
                    Зарегистрироваться
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
