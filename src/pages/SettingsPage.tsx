import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { useStore } from '../contexts/StoreContext';
import { useCurrency } from '../hooks/useCurrency';
import { useToast } from '../components/ToastContainer';
import { Save, Store, Phone, MapPin, DollarSign, Bot, Award, TrendingUp, Package, Send, ShoppingCart, Building2, Palette, Info, Radio } from 'lucide-react';
import TelegramBotSettings from '../components/TelegramBotSettings';
import TelegramChannelSettings from '../components/TelegramChannelSettings';
import FinancialSettings from '../components/FinancialSettings';
import CurrencyCountrySettings from '../components/CurrencyCountrySettings';
import QRBannerPrint from '../components/QRBannerPrint';
import PhoneInput from '../components/PhoneInput';
import { CurrencyCode, CountryCode } from '../lib/localization';
import { useAuth } from '../contexts/AuthContext';
import { Navigate } from 'react-router-dom';

type TabType = 'general' | 'contact' | 'financial' | 'loyalty' | 'wholesale' | 'inventory' | 'integrations';
type IntegrationSubTabType = 'telegram-notifications' | 'telegram-publish' | 'ai-analytics';

export default function SettingsPage() {
  const { store, updateStore } = useStore();
  const currency = useCurrency();
  const { showToast } = useToast();
  const { profile } = useAuth();

  if (profile?.role !== 'seller' && profile?.role !== 'owner') {
    return <Navigate to="/notifications" replace />;
  }

  const [activeTab, setActiveTab] = useState<TabType>('general');
  const [activeIntegrationSubTab, setActiveIntegrationSubTab] = useState<IntegrationSubTabType>('telegram-notifications');
  const [formData, setFormData] = useState({
    name: '',
    logo_url: '',
    primary_color: '#3B82F6',
    phone: '',
    whatsapp: '',
    telegram: '',
    instagram: '',
    tiktok: '',
    address: '',
    city: '',
    currency: 'KZT' as CurrencyCode,
    country: 'KZ' as CountryCode,
    show_kaspi_payment: true,
    min_order_amount: 0,
    kaspi_commission: 0.95,
    additional_expenses: 0,
    groq_api_key: '',
    gemini_model: 'gemini-2.0-flash-lite',
    standard_discount: 0,
    standard_threshold: 0,
    silver_discount: 5,
    gold_discount: 10,
    silver_threshold: 100000,
    gold_threshold: 500000,
    auto_deduct_inventory: true,
    low_stock_threshold: 5,
    loyalty_program_enabled: true,
    wholesale_enabled: true,
    restricted_price_access_enabled: false,
    wholesale_mid_min_qty: 10,
    wholesale_mid_discount: 5,
    wholesale_large_min_qty: 50,
    wholesale_large_discount: 10,
    bin: '',
    bank_name: '',
    bank_account: '',
    director_name: '',
    accountant_name: '',
  });
  const [loading, setLoading] = useState(false);
  const [lowStockThresholdInput, setLowStockThresholdInput] = useState('');

  useEffect(() => {
    if (store) {
      const threshold = store.low_stock_threshold ?? 5;
      setLowStockThresholdInput(String(threshold));
      setFormData({
        name: store.name || '',
        logo_url: store.logo_url || '',
        primary_color: store.primary_color || '#3B82F6',
        phone: store.phone || '',
        whatsapp: store.whatsapp || '',
        telegram: store.telegram || '',
        instagram: store.instagram || '',
        tiktok: store.tiktok || '',
        address: store.address || '',
        city: store.city || '',
        currency: (store.currency as CurrencyCode) || 'KZT',
        country: (store.country as CountryCode) || 'KZ',
        show_kaspi_payment: Boolean(store.show_kaspi_payment),
        min_order_amount: Math.round(Number(store.min_order_amount) || 0),
        kaspi_commission: typeof store.kaspi_commission === 'number' 
          ? store.kaspi_commission 
          : parseFloat(String(store.kaspi_commission || 0.95)) || 0.95,
        additional_expenses: store.additional_expenses || 0,
        groq_api_key: store.groq_api_key || '',
        gemini_model: (store as any).gemini_model || 'gemini-2.0-flash-lite',
        standard_discount: Math.round(Number(store.standard_discount) || 0),
        standard_threshold: Math.round(Number(store.standard_threshold) || 0),
        silver_discount: Math.round(Number(store.silver_discount) || 5),
        gold_discount: Math.round(Number(store.gold_discount) || 10),
        silver_threshold: Math.round(Number(store.silver_threshold) || 100000),
        gold_threshold: Math.round(Number(store.gold_threshold) || 500000),
        auto_deduct_inventory: Boolean(store.auto_deduct_inventory),
        low_stock_threshold: threshold,
        loyalty_program_enabled: Boolean(store.loyalty_program_enabled),
        wholesale_enabled: Boolean(store.wholesale_enabled),
        restricted_price_access_enabled: Boolean(store.restricted_price_access_enabled),
        wholesale_mid_min_qty: store.wholesale_mid_min_qty || 10,
        wholesale_mid_discount: Math.round(Number(store.wholesale_mid_discount) || 5),
        wholesale_large_min_qty: store.wholesale_large_min_qty || 50,
        wholesale_large_discount: Math.round(Number(store.wholesale_large_discount) || 10),
        bin: store.bin || '',
        bank_name: store.bank_name || '',
        bank_account: store.bank_account || '',
        director_name: store.director_name || '',
        accountant_name: store.accountant_name || '',
      });
    }
  }, [store]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (formData.loyalty_program_enabled) {
      const num = (v: number) => typeof v === 'number' && !Number.isNaN(v);
      const loyaltyFields = [
        { val: formData.standard_discount, label: 'STANDARD: Скидка' },
        { val: formData.standard_threshold, label: 'STANDARD: Порог' },
        { val: formData.silver_discount, label: 'SILVER: Скидка' },
        { val: formData.silver_threshold, label: 'SILVER: Порог' },
        { val: formData.gold_discount, label: 'GOLD: Скидка' },
        { val: formData.gold_threshold, label: 'GOLD: Порог' },
      ];
      const invalid = loyaltyFields.find((f) => !num(f.val as number));
      if (invalid) {
        showToast(`Заполните поле: ${invalid.label}`, 'error');
        return;
      }
    }
    setLoading(true);
    try {
      await updateStore(formData);
      showToast('Настройки успешно сохранены', 'success');
    } catch (error) {
      console.error('Error updating store:', error);
      showToast('Ошибка при сохранении настроек', 'error');
    } finally {
      setLoading(false);
    }
  }

  const tabs = [
    { id: 'general' as TabType, label: 'Основное', icon: Store },
    { id: 'contact' as TabType, label: 'Контакты', icon: Phone },
    { id: 'financial' as TabType, label: 'Финансы', icon: DollarSign },
    { id: 'loyalty' as TabType, label: 'Лояльность', icon: Award },
    { id: 'wholesale' as TabType, label: 'Опт', icon: ShoppingCart },
    { id: 'inventory' as TabType, label: 'Склад', icon: Package },
    { id: 'integrations' as TabType, label: 'Интеграции', icon: Send },
  ];

  return (
    <Layout>
      <div className="max-w-6xl mx-auto px-3 sm:px-0">
        <div className="mb-4 sm:mb-6 lg:mb-8">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900">Настройки</h1>
          <p className="text-xs sm:text-sm lg:text-base text-gray-600 mt-1 sm:mt-2">Управление параметрами вашего магазина</p>
        </div>

        <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="border-b border-gray-200 bg-gray-50">
            <div className="flex overflow-x-auto scrollbar-hide">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 lg:px-6 py-3 sm:py-4 font-medium text-xs sm:text-sm whitespace-nowrap transition border-b-2 ${
                      activeTab === tab.id
                        ? 'border-primary-600 text-primary-600 bg-white'
                        : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="p-4 sm:p-6">
              {activeTab === 'general' && (
                <div className="space-y-4 sm:space-y-6">
                  <div>
                    <h2 className="text-base sm:text-lg font-semibold text-gray-900 mb-3 sm:mb-4 flex items-center gap-2">
                      <Building2 className="w-4 h-4 sm:w-5 sm:h-5 text-primary-600" />
                      Основная информация
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                      <div>
                        <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1.5 sm:mb-2">
                          Название магазина *
                        </label>
                        <input
                          type="text"
                          required
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                          placeholder="Мой магазин"
                        />
                      </div>
                      <div>
                        <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1.5 sm:mb-2">
                          URL логотипа
                        </label>
                        <input
                          type="url"
                          value={formData.logo_url}
                          onChange={(e) => setFormData({ ...formData, logo_url: e.target.value })}
                          className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                          placeholder="https://example.com/logo.png"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Минимальная сумма заказа ({currency.symbol})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={formData.min_order_amount === 0 ? '' : formData.min_order_amount}
                          onChange={(e) =>
                            setFormData({ ...formData, min_order_amount: parseInt(e.target.value) || 0 })
                          }
                          className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                          placeholder="0"
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          Минимальная сумма для оформления заказа. Оставьте 0, если не требуется.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="pt-6 border-t border-gray-200">
                    <h2 className="text-base sm:text-lg font-semibold text-gray-900 mb-3 sm:mb-4 flex items-center gap-2">
                      <Radio className="w-4 h-4 sm:w-5 sm:h-5 text-primary-600" />
                      Доступ к ценам
                    </h2>
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                      <div className="flex items-start gap-3">
                        <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <p className="text-sm text-blue-900">
                            При включении этой функции товары будут видны всем пользователям, но цены будут отображаться только проверенным оптовым клиентам. Доступ к ценам можно предоставлять через раздел "База клиентов".
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                      <div className="flex-1">
                        <label htmlFor="restricted_price_access" className="block text-sm font-medium text-gray-900 mb-1">
                          Ограниченный доступ к ценам
                        </label>
                        <p className="text-xs text-gray-600">
                          Товары видны всем, цены только проверенным оптовым клиентам
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          id="restricted_price_access"
                          checked={formData.restricted_price_access_enabled}
                          onChange={(e) => setFormData({ ...formData, restricted_price_access_enabled: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
                      </label>
                    </div>
                  </div>

                  <div className="pt-6 border-t border-gray-200">
                    <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                      <Palette className="w-5 h-5 text-primary-600" />
                      Оформление
                    </h2>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-3">
                        Основной цвет магазина
                      </label>
                      <div className="flex flex-wrap gap-3 mb-4">
                        {[
                          { color: '#3B82F6', name: 'Синий' },
                          { color: '#10B981', name: 'Зелёный' },
                          { color: '#F59E0B', name: 'Оранжевый' },
                          { color: '#EF4444', name: 'Красный' },
                          { color: '#8B5CF6', name: 'Фиолетовый' },
                          { color: '#EC4899', name: 'Розовый' },
                          { color: '#06B6D4', name: 'Голубой' },
                          { color: '#14B8A6', name: 'Бирюзовый' },
                        ].map((preset) => (
                          <button
                            key={preset.color}
                            type="button"
                            onClick={() => setFormData({ ...formData, primary_color: preset.color })}
                            className={`group relative w-20 h-20 rounded-lg transition-all ${
                              formData.primary_color === preset.color
                                ? 'ring-4 ring-offset-2 ring-gray-400 scale-105'
                                : 'hover:scale-105 hover:ring-2 ring-gray-300'
                            }`}
                            style={{ backgroundColor: preset.color }}
                          >
                            <span className="absolute inset-0 flex items-center justify-center text-white font-medium text-xs opacity-0 group-hover:opacity-100 transition bg-black bg-opacity-30 rounded-lg">
                              {preset.name}
                            </span>
                            {formData.primary_color === preset.color && (
                              <div className="absolute inset-0 flex items-center justify-center">
                                <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center shadow-lg">
                                  <svg className="w-5 h-5 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                  </svg>
                                </div>
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex-1">
                          <label className="block text-sm text-gray-600 mb-2">
                            Или введите свой цвет (HEX)
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="color"
                              value={formData.primary_color}
                              onChange={(e) => setFormData({ ...formData, primary_color: e.target.value })}
                              className="w-16 h-12 border-2 border-gray-300 rounded-lg cursor-pointer"
                            />
                            <input
                              type="text"
                              value={formData.primary_color}
                              onChange={(e) => {
                                const value = e.target.value;
                                if (/^#[0-9A-Fa-f]{0,6}$/.test(value)) {
                                  setFormData({ ...formData, primary_color: value });
                                }
                              }}
                              className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition font-mono"
                              placeholder="#3B82F6"
                              maxLength={7}
                            />
                          </div>
                        </div>
                        <div
                          className="w-24 h-12 rounded-lg border-2 border-gray-300 shadow-sm"
                          style={{ backgroundColor: formData.primary_color }}
                        />
                      </div>
                      <p className="text-sm text-gray-500 mt-3">
                        Этот цвет будет использоваться для кнопок, ссылок и других активных элементов интерфейса
                      </p>
                    </div>
                  </div>

                  {store && (
                    <div className="pt-6 border-t border-gray-200">
                      <QRBannerPrint store={store} />
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'contact' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                      <MapPin className="w-5 h-5 text-primary-600" />
                      Контактная информация
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Телефон
                        </label>
                        <PhoneInput
                          value={formData.phone}
                          onChange={(value) => setFormData({ ...formData, phone: value })}
                          placeholder="+7 (___) ___-__-__"
                          className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Город
                        </label>
                        <input
                          type="text"
                          value={formData.city}
                          onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                          className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                          placeholder="Алматы"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Адрес
                        </label>
                        <textarea
                          value={formData.address}
                          onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                          rows={2}
                          className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                          placeholder="ул. Абая 150"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 mb-4">Социальные сети</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          WhatsApp
                        </label>
                        <PhoneInput
                          value={formData.whatsapp}
                          onChange={(value) => setFormData({ ...formData, whatsapp: value })}
                          placeholder="+7 (___) ___-__-__"
                          className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                        />
                        <div className="mt-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                          <div className="flex items-start gap-2">
                            <Info className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                            <p className="text-xs text-blue-900">
                              <span className="font-medium">Внимание:</span> Клиенты будут перенаправлены на этот номер после оформления заказа с предзаполненным сообщением
                            </p>
                          </div>
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Telegram
                        </label>
                        <input
                          type="text"
                          value={formData.telegram}
                          onChange={(e) => setFormData({ ...formData, telegram: e.target.value })}
                          className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                          placeholder="@username"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Instagram
                        </label>
                        <input
                          type="url"
                          value={formData.instagram}
                          onChange={(e) => setFormData({ ...formData, instagram: e.target.value })}
                          className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                          placeholder="https://instagram.com/yourshop"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          TikTok
                        </label>
                        <input
                          type="text"
                          value={formData.tiktok}
                          onChange={(e) => setFormData({ ...formData, tiktok: e.target.value })}
                          className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                          placeholder="@username"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'financial' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-base sm:text-lg font-semibold text-gray-900 mb-3 sm:mb-4 flex items-center gap-2">
                      <DollarSign className="w-4 h-4 sm:w-5 sm:h-5 text-primary-600" />
                      Валюта и оплата
                    </h2>
                    <CurrencyCountrySettings
                      currency={formData.currency}
                      showKaspiPayment={formData.show_kaspi_payment}
                      onCurrencyChange={(currency) => setFormData({ ...formData, currency })}
                      onKaspiToggle={(show_kaspi_payment) => setFormData({ ...formData, show_kaspi_payment })}
                    />
                  </div>

                  <div className="pt-4 sm:pt-6 border-t border-gray-200">
                    <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                      <DollarSign className="w-5 h-5 text-primary-600" />
                      Финансовые настройки
                    </h2>
                    <FinancialSettings />
                  </div>
                </div>
              )}

              {activeTab === 'loyalty' && (
                <div className="space-y-6">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                        <Award className="w-5 h-5 text-primary-600" />
                        Программа лояльности
                      </h2>
                      <label className="flex items-center gap-3 cursor-pointer">
                        <span className="text-sm font-medium text-gray-700">Включить программу</span>
                        <div className="relative">
                          <input
                            type="checkbox"
                            checked={formData.loyalty_program_enabled}
                            onChange={(e) => setFormData({ ...formData, loyalty_program_enabled: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
                        </div>
                      </label>
                    </div>
                    <div className="p-4 bg-blue-50 rounded-lg border border-blue-200 mb-6">
                      <div className="flex items-start gap-3">
                        <TrendingUp className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                        <p className="text-sm text-blue-900">
                          Статус клиента обновляется автоматически при достижении порога общей суммы покупок. Скидка применяется ко всем будущим заказам.
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="p-6 bg-gray-50 rounded-xl border-2 border-gray-200 hover:border-gray-300 transition">
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-12 h-12 rounded-full bg-gray-300 flex items-center justify-center text-white font-bold text-lg">
                            S
                          </div>
                          <div>
                            <h3 className="font-bold text-gray-900">STANDARD</h3>
                            <p className="text-xs text-gray-500">Базовый уровень</p>
                          </div>
                        </div>
                        <div className="space-y-3">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Скидка (%) *
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="1"
                              required={formData.loyalty_program_enabled}
                              value={formData.standard_discount === 0 ? '' : formData.standard_discount}
                              onChange={(e) =>
                                setFormData({ ...formData, standard_discount: parseInt(e.target.value) || 0 })
                              }
                              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500 focus:border-transparent outline-none transition"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Порог ({currency.symbol}) *
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              required={formData.loyalty_program_enabled}
                              value={formData.standard_threshold === 0 ? '' : formData.standard_threshold}
                              onChange={(e) =>
                                setFormData({ ...formData, standard_threshold: parseInt(e.target.value) || 0 })
                              }
                              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500 focus:border-transparent outline-none transition"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="p-6 bg-blue-50 rounded-xl border-2 border-blue-300 hover:border-blue-400 transition">
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-12 h-12 rounded-full bg-blue-500 flex items-center justify-center text-white font-bold text-lg shadow-md">
                            S
                          </div>
                          <div>
                            <h3 className="font-bold text-blue-900">SILVER</h3>
                            <p className="text-xs text-blue-600">Серебряный уровень</p>
                          </div>
                        </div>
                        <div className="space-y-3">
                          <div>
                            <label className="block text-sm font-medium text-blue-700 mb-2">
                              Скидка (%) *
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="1"
                              required={formData.loyalty_program_enabled}
                              value={formData.silver_discount === 0 ? '' : formData.silver_discount}
                              onChange={(e) =>
                                setFormData({ ...formData, silver_discount: parseInt(e.target.value) || 0 })
                              }
                              className="w-full px-4 py-2.5 border border-blue-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-blue-700 mb-2">
                              Порог ({currency.symbol}) *
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              required={formData.loyalty_program_enabled}
                              value={formData.silver_threshold === 0 ? '' : formData.silver_threshold}
                              onChange={(e) =>
                                setFormData({ ...formData, silver_threshold: parseInt(e.target.value) || 0 })
                              }
                              className="w-full px-4 py-2.5 border border-blue-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition bg-white"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="p-6 bg-yellow-50 rounded-xl border-2 border-yellow-400 hover:border-yellow-500 transition">
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-12 h-12 rounded-full bg-yellow-500 flex items-center justify-center text-white font-bold text-lg shadow-md">
                            G
                          </div>
                          <div>
                            <h3 className="font-bold text-yellow-900">GOLD</h3>
                            <p className="text-xs text-yellow-700">Золотой уровень</p>
                          </div>
                        </div>
                        <div className="space-y-3">
                          <div>
                            <label className="block text-sm font-medium text-yellow-700 mb-2">
                              Скидка (%) *
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="1"
                              required={formData.loyalty_program_enabled}
                              value={formData.gold_discount === 0 ? '' : formData.gold_discount}
                              onChange={(e) =>
                                setFormData({ ...formData, gold_discount: parseInt(e.target.value) || 0 })
                              }
                              className="w-full px-4 py-2.5 border border-yellow-300 rounded-lg focus:ring-2 focus:ring-yellow-500 focus:border-transparent outline-none transition bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-yellow-700 mb-2">
                              Порог ({currency.symbol}) *
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              required={formData.loyalty_program_enabled}
                              value={formData.gold_threshold === 0 ? '' : formData.gold_threshold}
                              onChange={(e) =>
                                setFormData({ ...formData, gold_threshold: parseInt(e.target.value) || 0 })
                              }
                              className="w-full px-4 py-2.5 border border-yellow-300 rounded-lg focus:ring-2 focus:ring-yellow-500 focus:border-transparent outline-none transition bg-white"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'wholesale' && (
                <div className="space-y-6">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                        <ShoppingCart className="w-5 h-5 text-primary-600" />
                        Оптовые цены
                      </h2>
                      <label className="flex items-center gap-3 cursor-pointer">
                        <span className="text-sm font-medium text-gray-700">Включить оптовые цены</span>
                        <div className="relative">
                          <input
                            type="checkbox"
                            checked={formData.wholesale_enabled}
                            onChange={(e) => setFormData({ ...formData, wholesale_enabled: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
                        </div>
                      </label>
                    </div>
                    <div className="p-4 bg-blue-50 rounded-lg border border-blue-200 mb-6">
                      <p className="text-sm text-blue-900">
                        Настройте автоматические скидки при заказе большого количества товара. Скидки применяются к цене каждой единицы товара.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="p-6 bg-green-50 rounded-xl border-2 border-green-200 hover:border-green-300 transition">
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-12 h-12 rounded-full bg-green-500 flex items-center justify-center text-white font-bold shadow-md">
                            СО
                          </div>
                          <div>
                            <h3 className="font-bold text-green-900">Мелко-оптовая</h3>
                            <p className="text-xs text-green-600">Малые партии</p>
                          </div>
                        </div>
                        <div className="space-y-3">
                          <div>
                            <label className="block text-sm font-medium text-green-700 mb-2">
                              Мин. количество (шт)
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={formData.wholesale_mid_min_qty === 0 ? '' : formData.wholesale_mid_min_qty}
                              onChange={(e) =>
                                setFormData({ ...formData, wholesale_mid_min_qty: parseInt(e.target.value) || 0 })
                              }
                              disabled={!formData.wholesale_enabled}
                              className="w-full px-4 py-2.5 border border-green-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition bg-white disabled:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-green-700 mb-2">
                              Скидка (%)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="1"
                              value={formData.wholesale_mid_discount === 0 ? '' : formData.wholesale_mid_discount}
                              onChange={(e) =>
                                setFormData({ ...formData, wholesale_mid_discount: parseInt(e.target.value) || 0 })
                              }
                              disabled={!formData.wholesale_enabled}
                              className="w-full px-4 py-2.5 border border-green-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition bg-white disabled:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="p-6 bg-orange-50 rounded-xl border-2 border-orange-200 hover:border-orange-300 transition">
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-12 h-12 rounded-full bg-orange-500 flex items-center justify-center text-white font-bold shadow-md">
                            КО
                          </div>
                          <div>
                            <h3 className="font-bold text-orange-900">Крупный опт</h3>
                            <p className="text-xs text-orange-600">Большие партии</p>
                          </div>
                        </div>
                        <div className="space-y-3">
                          <div>
                            <label className="block text-sm font-medium text-orange-700 mb-2">
                              Мин. количество (шт)
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={formData.wholesale_large_min_qty === 0 ? '' : formData.wholesale_large_min_qty}
                              onChange={(e) =>
                                setFormData({ ...formData, wholesale_large_min_qty: parseInt(e.target.value) || 0 })
                              }
                              disabled={!formData.wholesale_enabled}
                              className="w-full px-4 py-2.5 border border-orange-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none transition bg-white disabled:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-orange-700 mb-2">
                              Скидка (%)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="1"
                              value={formData.wholesale_large_discount === 0 ? '' : formData.wholesale_large_discount}
                              onChange={(e) =>
                                setFormData({ ...formData, wholesale_large_discount: parseInt(e.target.value) || 0 })
                              }
                              disabled={!formData.wholesale_enabled}
                              className="w-full px-4 py-2.5 border border-orange-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none transition bg-white disabled:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 bg-amber-50 rounded-lg border border-amber-200 mt-6">
                      <p className="text-sm text-amber-800">
                        <strong>Пример:</strong> Если товар стоит 1000{currency.symbol}, при заказе 10 шт со скидкой 5%, цена станет 950{currency.symbol} за шт, итого 9500{currency.symbol}.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'inventory' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                      <Package className="w-5 h-5 text-primary-600" />
                      Управление складом
                    </h2>
                    <div className="space-y-6">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Порог низкого остатка (штук)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={(lowStockThresholdInput === 0 || lowStockThresholdInput === '0') ? '' : lowStockThresholdInput}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setLowStockThresholdInput(raw);
                            const num = raw === '' ? 0 : parseInt(raw, 10);
                            setFormData((prev) => ({
                              ...prev,
                              low_stock_threshold: raw === '' ? 0 : (Number.isNaN(num) ? prev.low_stock_threshold : num),
                            }));
                          }}
                          className="w-full max-w-xs px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                          placeholder="5"
                        />
                        <p className="text-sm text-gray-500 mt-2">
                          Товары с остатком меньше или равным этому значению будут отображаться как "Низкий остаток"
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'integrations' && (
                <div className="space-y-6">
                  {/* Подвкладки для интеграций */}
                  <div className="border-b border-gray-200">
                    <div className="flex overflow-x-auto scrollbar-hide">
                      <button
                        type="button"
                        onClick={() => setActiveIntegrationSubTab('telegram-notifications')}
                        className={`flex items-center gap-2 px-4 py-3 font-medium text-sm whitespace-nowrap transition border-b-2 ${
                          activeIntegrationSubTab === 'telegram-notifications'
                            ? 'border-primary-600 text-primary-600'
                            : 'border-transparent text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        <Send className="w-4 h-4" />
                        <span>Telegram уведомления</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveIntegrationSubTab('telegram-publish')}
                        className={`flex items-center gap-2 px-4 py-3 font-medium text-sm whitespace-nowrap transition border-b-2 ${
                          activeIntegrationSubTab === 'telegram-publish'
                            ? 'border-primary-600 text-primary-600'
                            : 'border-transparent text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        <Radio className="w-4 h-4" />
                        <span>Публикация товаров в Telegram канал</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveIntegrationSubTab('ai-analytics')}
                        className={`flex items-center gap-2 px-4 py-3 font-medium text-sm whitespace-nowrap transition border-b-2 ${
                          activeIntegrationSubTab === 'ai-analytics'
                            ? 'border-primary-600 text-primary-600'
                            : 'border-transparent text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        <Bot className="w-4 h-4" />
                        <span>AI Аналитика (Gemini AI)</span>
                      </button>
                    </div>
                  </div>

                  {/* Контент подвкладок */}
                  <div className="pt-4">
                    {activeIntegrationSubTab === 'telegram-notifications' && (
                      <div>
                        <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                          <Send className="w-5 h-5 text-primary-600" />
                          Telegram уведомления
                        </h2>
                        <TelegramBotSettings />
                      </div>
                    )}

                    {activeIntegrationSubTab === 'telegram-publish' && (
                      <div>
                        <TelegramChannelSettings />
                      </div>
                    )}

                    {activeIntegrationSubTab === 'ai-analytics' && (
                      <div>
                        <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                          <Bot className="w-5 h-5 text-primary-600" />
                          AI Аналитика (Gemini AI)
                        </h2>
                        <div className="space-y-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Gemini API Key
                            </label>
                            <input
                              type="password"
                              value={formData.groq_api_key}
                              onChange={(e) => setFormData({ ...formData, groq_api_key: e.target.value })}
                              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                              placeholder="AIzaSy..."
                            />
                            <p className="text-sm text-gray-500 mt-2">
                              Получите ключ API на{' '}
                              <a
                                href="https://aistudio.google.com/apikey"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 hover:text-blue-700 font-medium hover:underline"
                              >
                                Google AI Studio
                              </a>
                            </p>
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Модель Gemini
                            </label>
                            <select
                              value={formData.gemini_model}
                              onChange={(e) => setFormData({ ...formData, gemini_model: e.target.value })}
                              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                            >
                              <option value="gemini-2.0-flash-lite">gemini-2.0-flash-lite (Рекомендуется)</option>
                              <option value="gemini-3-flash-preview">gemini-3-flash-preview</option>
                              <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                              <option value="gemini-2.0-flash-exp">gemini-2.0-flash-exp</option>
                              <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                            </select>
                            <p className="text-sm text-gray-500 mt-2">
                              Модель для AI-аналитики. По умолчанию gemini-2.0-flash-lite (без Thought blocks, стабильно).
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-gray-200 p-6 bg-gray-50 flex items-center justify-between">
              <p className="text-sm text-gray-600">
                Изменения будут сохранены для всего магазина
              </p>
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-3 text-white rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 font-medium shadow-sm hover:shadow-md"
                style={{
                  backgroundColor: formData.primary_color,
                  filter: loading ? 'brightness(0.7)' : 'brightness(1)',
                }}
                onMouseEnter={(e) => !loading && (e.currentTarget.style.filter = 'brightness(0.9)')}
                onMouseLeave={(e) => !loading && (e.currentTarget.style.filter = 'brightness(1)')}
              >
                <Save className="w-5 h-5" />
                {loading ? 'Сохранение...' : 'Сохранить изменения'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Layout>
  );
}
