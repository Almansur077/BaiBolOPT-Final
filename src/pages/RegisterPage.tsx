import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { apiClient } from '../lib/api-client';
import { Store, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import PhoneInput from '../components/PhoneInput';
import CitySelect from '../components/CitySelect';
import { optimizeImageUrl } from '../lib/image-optimization';
import type { Store as StoreType } from '../types';

export default function RegisterPage() {
  const [formData, setFormData] = useState({
    password: '',
    confirmPassword: '',
    fullName: '',
    phone: '',
    city: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [store, setStore] = useState<StoreType | null>(null);
  const { user, profile, signUp } = useAuth();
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

    if (formData.password !== formData.confirmPassword) {
      setError('Пароли не совпадают');
      return;
    }

    if (formData.password.length < 6) {
      setError('Пароль должен содержать минимум 6 символов');
      return;
    }

    setLoading(true);

    try {
      const cleanPhone = formData.phone.replace(/[^0-9+]/g, '');

      // Проверка существующего профиля и получение store_id теперь происходит на backend
      await signUp(
        cleanPhone,
        formData.password,
        formData.fullName,
        'customer',
        undefined, // store_id будет найден автоматически на backend
        formData.city
      );

      await new Promise(resolve => setTimeout(resolve, 500));
      navigate('/', { replace: true });
    } catch (err: any) {
      console.error('Registration error:', err);
      const msg = (err?.message || '').toLowerCase();
      if (msg.includes('already exists') || msg.includes('already registered')) {
        setError('Пользователь с таким номером уже существует');
      } else {
        setError('Ошибка при регистрации. Попробуйте еще раз.');
      }
      setLoading(false);
    }
  }

  // Определяем преимущества для отображения
  const benefits = [
    {
      emoji: '📱',
      title: 'Телеграм уведомления',
      text: 'Получайте уведомления о статусах заказа в Telegram',
      gradient: 'from-blue-50 to-cyan-100',
      border: 'border-blue-200',
      rotation: 3,
    },
    {
      emoji: '📊',
      title: 'Учет всех заказов',
      text: 'Вся история ваших заказов в одном месте',
      gradient: 'from-purple-50 to-pink-100',
      border: 'border-purple-200',
      rotation: -3,
    },
    {
      emoji: '🛍️',
      title: 'Онлайн каталог',
      text: 'Просматривайте и заказывайте товары онлайн',
      gradient: 'from-green-50 to-emerald-100',
      border: 'border-green-200',
      rotation: 2,
    },
    // Программа лояльности показывается только если включена
    ...(store?.loyalty_program_enabled
      ? [
          {
            emoji: '🎁',
            title: 'Программа лояльности',
            text: 'Получайте скидки и бонусы за покупки',
            gradient: 'from-orange-50 to-amber-100',
            border: 'border-orange-200',
            rotation: -2,
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-8 px-4">
      <style>{`
        @keyframes float {
          0%, 100% {
            transform: translateY(0px) rotate(var(--rotation));
          }
          50% {
            transform: translateY(-12px) rotate(var(--rotation));
          }
        }
        .float-animation {
          animation: float 3s ease-in-out infinite;
        }
      `}</style>
      
      <div className="max-w-7xl mx-auto">
        {/* Десктоп: форма по центру, преимущества по бокам */}
        <div className="hidden lg:grid grid-cols-3 items-center gap-8 min-h-[calc(100vh-4rem)]">
          {/* Преимущества слева (1-2) */}
          <div className="max-w-[300px] justify-self-end">
            <div className="space-y-4">
              {benefits.slice(0, 2).map((benefit, index) => (
                <div
                  key={index}
                  className={`bg-gradient-to-br ${benefit.gradient} rounded-xl p-4 shadow-lg border ${benefit.border} float-animation`}
                  style={{
                    '--rotation': `${benefit.rotation}deg`,
                    animationDelay: `${index * 0.5}s`,
                  } as React.CSSProperties}
                >
                  <h3 className="text-sm font-bold text-gray-800 mb-1.5 flex items-center gap-2 whitespace-nowrap">
                    <span className="text-xl">{benefit.emoji}</span>
                    {benefit.title}
                  </h3>
                  <p className="text-xs text-gray-700 leading-relaxed">{benefit.text}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Форма регистрации по центру */}
          <div className="max-w-[800px] mx-auto">
            <div className="bg-white rounded-2xl shadow-xl p-8">
              <Link
                to="/"
                className="inline-flex items-center gap-2 text-gray-600 hover:text-blue-600 mb-6 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                На главную
              </Link>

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
                    <Store className="w-8 h-8 text-blue-600" />
                  )}
                </div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">
                  Регистрация
                </h1>
                <p className="text-gray-600">
                  Создайте личный кабинет покупателя
                </p>
              </div>

              {error && (
                <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-2">
                <div>
                  <label htmlFor="fullName" className="block text-sm font-medium text-gray-700 mb-1">
                    Имя *
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                    placeholder="Almansur Baidildanov"
                  />
                </div>

                <div>
                  <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">
                    Номер телефона *
                  </label>
                  <PhoneInput
                    value={formData.phone}
                    onChange={(value) => setFormData({ ...formData, phone: value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                  />
                </div>

                <div>
                  <CitySelect
                    value={formData.city}
                    onChange={(value) => setFormData({ ...formData, city: value })}
                    countryCode="KZ"
                    label="Город"
                    placeholder="Выберите город"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                    Пароль *
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      required
                      className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                      placeholder="••••••••"
                      minLength={6}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 transition"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">Минимум 6 символов</p>
                </div>

                <div>
                  <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-1">
                    Подтвердите пароль *
                  </label>
                  <div className="relative">
                    <input
                      id="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={formData.confirmPassword}
                      onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                      required
                      className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 transition"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-blue-600 hover:bg-primary-700 text-white font-medium rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? 'Регистрация...' : 'Зарегистрироваться'}
                </button>
              </form>

              <div className="mt-6 text-center text-sm text-gray-600">
                <p>
                  Уже есть аккаунт?{' '}
                  <Link to="/login" className="text-blue-600 hover:text-blue-700 font-medium">
                    Войти
                  </Link>
                </p>
              </div>
            </div>
          </div>

          {/* Преимущества справа (3-4) */}
          <div className="max-w-[300px] justify-self-start">
            <div className="space-y-4">
              {benefits.slice(2).map((benefit, index) => (
                <div
                  key={index + 2}
                  className={`bg-gradient-to-br ${benefit.gradient} rounded-xl p-4 shadow-lg border ${benefit.border} float-animation`}
                  style={{
                    '--rotation': `${benefit.rotation}deg`,
                    animationDelay: `${(index + 2) * 0.5}s`,
                  } as React.CSSProperties}
                >
                  <h3 className="text-sm font-bold text-gray-800 mb-1.5 flex items-center gap-2 whitespace-nowrap">
                    <span className="text-xl">{benefit.emoji}</span>
                    {benefit.title}
                  </h3>
                  <p className="text-xs text-gray-700 leading-relaxed">{benefit.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Мобильная версия: форма по центру, преимущества снизу */}
        <div className="lg:hidden flex flex-col items-center min-h-[calc(100vh-4rem)]">
          {/* Форма регистрации по центру */}
          <div className="w-full max-w-[800px] mb-8">
            <div className="bg-white rounded-2xl shadow-xl p-8">
              <Link
                to="/"
                className="inline-flex items-center gap-2 text-gray-600 hover:text-blue-600 mb-6 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                На главную
              </Link>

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
                    <Store className="w-8 h-8 text-blue-600" />
                  )}
                </div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">
                  Регистрация
                </h1>
                <p className="text-gray-600">
                  Создайте личный кабинет покупателя
                </p>
              </div>

              {error && (
                <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-2">
                <div>
                  <label htmlFor="fullName-mobile" className="block text-sm font-medium text-gray-700 mb-1">
                    Имя *
                  </label>
                  <input
                    id="fullName-mobile"
                    type="text"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                    placeholder="Almansur Baidildanov"
                  />
                </div>

                <div>
                  <label htmlFor="phone-mobile" className="block text-sm font-medium text-gray-700 mb-1">
                    Номер телефона *
                  </label>
                  <PhoneInput
                    value={formData.phone}
                    onChange={(value) => setFormData({ ...formData, phone: value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                  />
                </div>

                <div>
                  <CitySelect
                    value={formData.city}
                    onChange={(value) => setFormData({ ...formData, city: value })}
                    countryCode="KZ"
                    label="Город"
                    placeholder="Выберите город"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="password-mobile" className="block text-sm font-medium text-gray-700 mb-1">
                    Пароль *
                  </label>
                  <div className="relative">
                    <input
                      id="password-mobile"
                      type={showPassword ? 'text' : 'password'}
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      required
                      className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                      placeholder="••••••••"
                      minLength={6}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 transition"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">Минимум 6 символов</p>
                </div>

                <div>
                  <label htmlFor="confirmPassword-mobile" className="block text-sm font-medium text-gray-700 mb-1">
                    Подтвердите пароль *
                  </label>
                  <div className="relative">
                    <input
                      id="confirmPassword-mobile"
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={formData.confirmPassword}
                      onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                      required
                      className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 transition"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-blue-600 hover:bg-primary-700 text-white font-medium rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? 'Регистрация...' : 'Зарегистрироваться'}
                </button>
              </form>

              <div className="mt-6 text-center text-sm text-gray-600">
                <p>
                  Уже есть аккаунт?{' '}
                  <Link to="/login" className="text-blue-600 hover:text-blue-700 font-medium">
                    Войти
                  </Link>
                </p>
              </div>
            </div>
          </div>

          {/* Список преимуществ снизу по центру */}
          <div className="w-full max-w-[800px]">
            <div className="space-y-3">
              {benefits.map((benefit, index) => (
                <div
                  key={index}
                  className={`bg-gradient-to-br ${benefit.gradient} rounded-xl p-4 shadow-lg border ${benefit.border}`}
                >
                  <h3 className="text-sm font-bold text-gray-800 mb-1.5 flex items-center gap-2 whitespace-nowrap">
                    <span className="text-xl">{benefit.emoji}</span>
                    {benefit.title}
                  </h3>
                  <p className="text-xs text-gray-700 leading-relaxed">{benefit.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
