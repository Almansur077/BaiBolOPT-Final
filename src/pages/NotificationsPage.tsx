import { useState, useEffect } from 'react';
import { Bell, Save, AlertCircle, CheckCircle2, Bot, ExternalLink } from 'lucide-react';
import Layout from '../components/Layout';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { apiClient } from '../lib/api-client';
import { useToast } from '../components/ToastContainer';

export default function NotificationsPage() {
  const { profile } = useAuth();
  const { store } = useStore();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [storeBotUsername, setStoreBotUsername] = useState<string>('');
  const isPicker = profile?.role === 'picker';

  const [formData, setFormData] = useState({
    telegram_chat_id: '',
    telegram_notifications_enabled: false,
    notify_new_order: true,
    notify_order_status_change: true,
    notify_payment_received: true,
    notify_low_stock: true,
  });

  useEffect(() => {
    if (profile) {
      const isPicker = profile.role === 'picker';
      setFormData({
        telegram_chat_id: profile.telegram_chat_id || '',
        telegram_notifications_enabled: profile.telegram_notifications_enabled || false,
        notify_new_order: profile.notify_new_order ?? (isPicker ? false : true),
        notify_order_status_change: profile.notify_order_status_change ?? true,
        notify_payment_received: profile.notify_payment_received ?? (isPicker ? false : true),
        notify_low_stock: profile.notify_low_stock ?? true,
      });
    }
  }, [profile]);

  useEffect(() => {
    const loadStoreBot = async () => {
      if (!store?.id) {
        console.log('⚠️ Store not loaded yet in NotificationsPage');
        return;
      }

      console.log('🔍 Loading store bot for store:', store.id);

      const result = await apiClient
        .from('telegram_bots')
        .select('bot_username')
        .eq('store_id', store.id)
        .eq('is_store_bot', true)
        .eq('is_active', true)
        .maybeSingle();

      if (result.error) {
        console.error('❌ Error loading store bot:', result.error);
      }

      console.log('📱 Store bot data:', result.data);

      if (result.data?.bot_username) {
        setStoreBotUsername(result.data.bot_username);
        console.log('✅ Store bot username set:', result.data.bot_username);
      } else {
        console.log('⚠️ No store bot found');
      }
    };

    loadStoreBot();
  }, [store]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const result = await apiClient
        .from('profiles')
        .update({
          telegram_chat_id: formData.telegram_chat_id.trim() || null,
          telegram_notifications_enabled: formData.telegram_notifications_enabled,
          notify_new_order: formData.notify_new_order,
          notify_order_status_change: formData.notify_order_status_change,
          notify_payment_received: formData.notify_payment_received,
          notify_low_stock: formData.notify_low_stock,
        })
        .eq('id', profile?.id);

      if (result.error) throw result.error;

      showToast('Настройки сохранены', 'success');
    } catch (error) {
      console.error('Error saving notifications settings:', error);
      showToast('Ошибка при сохранении настроек', 'error');
    } finally {
      setLoading(false);
    }
  };

  const isConfigured = formData.telegram_chat_id && storeBotUsername;

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Уведомления</h1>
          <p className="text-gray-600 mt-2">
            Настройте Telegram уведомления для получения информации о заказах
          </p>
        </div>

        {!isPicker && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex gap-3">
              <Bell className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-medium text-blue-900 mb-1">
                  Уведомления в Telegram
                </h3>
                <p className="text-sm text-blue-700">
                  Получайте уведомления о всех заказах магазина через бот магазина.
                </p>
              </div>
            </div>
          </div>
        )}

        {!storeBotUsername && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
            <div className="flex gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-medium text-amber-900 mb-1">
                  Бот магазина не настроен
                </h3>
                <p className="text-sm text-amber-700">
                  Попросите владельца магазина настроить Telegram бот в разделе Настройки.
                </p>
              </div>
            </div>
          </div>
        )}

        {storeBotUsername && !isConfigured && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Bot className="w-5 h-5 text-primary-600" />
              Как подключить уведомления
            </h2>

            <div className="space-y-4">
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <ol className="space-y-3 text-sm text-gray-700">
                  <li className="flex gap-2">
                    <span className="font-semibold text-primary-600 flex-shrink-0">1.</span>
                    <div className="flex-1">
                      <span>Откройте бот </span>
                      <a
                        href="https://t.me/userinfobot"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-primary-600 hover:text-primary-700 font-medium"
                      >
                        @userinfobot
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <span> и нажмите </span>
                      <code className="bg-white px-2 py-0.5 rounded text-primary-600 font-mono">Start</code>
                    </div>
                  </li>

                  <li className="flex gap-2">
                    <span className="font-semibold text-primary-600 flex-shrink-0">2.</span>
                    <span>Скопируйте ваш Chat ID (цифры из строки "Id:")</span>
                  </li>

                  <li className="flex gap-2">
                    <span className="font-semibold text-primary-600 flex-shrink-0">3.</span>
                    <span>Вставьте Chat ID в поле ниже и нажмите "Сохранить"</span>
                  </li>

                  <li className="flex gap-2">
                    <span className="font-semibold text-primary-600 flex-shrink-0">4.</span>
                    <div className="flex-1">
                      <span>Откройте бот магазина </span>
                      <a
                        href={`https://t.me/${storeBotUsername}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-primary-600 hover:text-primary-700 font-medium"
                      >
                        @{storeBotUsername}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <span> и нажмите </span>
                      <code className="bg-white px-2 py-0.5 rounded text-primary-600 font-mono">Start</code>
                    </div>
                  </li>

                  {!isPicker && (
                    <li className="flex gap-2">
                      <span className="font-semibold text-primary-600 flex-shrink-0">5.</span>
                      <span>Включите уведомления</span>
                    </li>
                  )}
                </ol>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-6">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Bot className="w-5 h-5 text-primary-600" />
            Настройки уведомлений
          </h2>

          {storeBotUsername && !isPicker && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <p className="text-sm text-blue-800">
                Бот магазина: <a href={`https://t.me/${storeBotUsername}`} target="_blank" rel="noopener noreferrer" className="font-medium text-primary-600 hover:text-primary-700">@{storeBotUsername}</a>
              </p>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Telegram Chat ID
            </label>
            <input
              type="text"
              value={formData.telegram_chat_id}
              onChange={(e) =>
                setFormData({ ...formData, telegram_chat_id: e.target.value })
              }
              placeholder="123456789"
              disabled={!storeBotUsername}
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none font-mono text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
            />
            <p className="text-xs text-gray-500 mt-1">
              Ваш Chat ID, который вы получите от бота @userinfobot
            </p>
          </div>

          {isConfigured && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h4 className="font-medium text-green-900 mb-1">
                    Уведомления настроены
                  </h4>
                  <p className="text-sm text-green-700">
                    Вы будете получать уведомления о всех заказах магазина
                  </p>
                </div>
              </div>
            </div>
          )}

          {isConfigured && (
            <>
              <div className="bg-white border border-gray-200 rounded-lg p-4">
                <label className="flex items-center justify-between cursor-pointer">
                  <div className="flex items-center gap-3">
                    <Bell className="w-5 h-5 text-gray-600" />
                    <div>
                      <div className="font-medium text-gray-900">
                        Получать уведомления
                      </div>
                      <div className="text-sm text-gray-500">
                        {formData.telegram_notifications_enabled
                          ? 'Уведомления включены'
                          : 'Уведомления выключены'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFormData({
                        ...formData,
                        telegram_notifications_enabled: !formData.telegram_notifications_enabled,
                      })
                    }
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition ${
                      formData.telegram_notifications_enabled ? 'bg-primary-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                        formData.telegram_notifications_enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </label>
              </div>

              {formData.telegram_notifications_enabled && (
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <h3 className="font-medium text-gray-900 mb-3">Типы уведомлений</h3>
                  <div className="space-y-3">
                    {!isPicker && (
                      <label className="flex items-center justify-between cursor-pointer">
                        <div className="flex items-center gap-3">
                          <div className="text-2xl">🛍</div>
                          <div>
                            <div className="text-sm font-medium text-gray-900">Новые заказы</div>
                            <div className="text-xs text-gray-500">Уведомления о создании новых заказов</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setFormData({
                              ...formData,
                              notify_new_order: !formData.notify_new_order,
                            })
                          }
                          className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition ${
                            formData.notify_new_order ? 'bg-primary-600' : 'bg-gray-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                              formData.notify_new_order ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </label>
                    )}

                    <label className="flex items-center justify-between cursor-pointer">
                      <div className="flex items-center gap-3">
                        <div className="text-2xl">📋</div>
                        <div>
                          <div className="text-sm font-medium text-gray-900">Изменение статуса</div>
                          <div className="text-xs text-gray-500">
                            {isPicker
                              ? 'Уведомления только при изменении статуса на "Сборка"'
                              : 'Уведомления об изменении статуса заказов'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData({
                            ...formData,
                            notify_order_status_change: !formData.notify_order_status_change,
                          })
                        }
                        className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition ${
                          formData.notify_order_status_change ? 'bg-primary-600' : 'bg-gray-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                            formData.notify_order_status_change ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </label>

                    {!isPicker && (
                      <label className="flex items-center justify-between cursor-pointer">
                        <div className="flex items-center gap-3">
                          <div className="text-2xl">💰</div>
                          <div>
                            <div className="text-sm font-medium text-gray-900">Получение оплаты</div>
                            <div className="text-xs text-gray-500">Уведомления о поступлении платежей</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setFormData({
                              ...formData,
                              notify_payment_received: !formData.notify_payment_received,
                            })
                          }
                          className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition ${
                            formData.notify_payment_received ? 'bg-primary-600' : 'bg-gray-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                              formData.notify_payment_received ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </label>
                    )}

                    <label className="flex items-center justify-between cursor-pointer">
                      <div className="flex items-center gap-3">
                        <div className="text-2xl">⚠️</div>
                        <div>
                          <div className="text-sm font-medium text-gray-900">Низкий остаток</div>
                          <div className="text-xs text-gray-500">Уведомления о малом количестве товара</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData({
                            ...formData,
                            notify_low_stock: !formData.notify_low_stock,
                          })
                        }
                        className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition ${
                          formData.notify_low_stock ? 'bg-primary-600' : 'bg-gray-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                            formData.notify_low_stock ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </label>
                  </div>
                </div>
              )}
            </>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
            <button
              type="submit"
              disabled={loading || !storeBotUsername}
              className="px-6 py-2.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50 flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              {loading ? 'Сохранение...' : 'Сохранить'}
            </button>
          </div>
        </form>

      </div>
    </Layout>
  );
}
