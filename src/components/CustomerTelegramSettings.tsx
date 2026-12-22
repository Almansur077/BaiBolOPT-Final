import { useState, useEffect } from 'react';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { Send, Plus, Check, X, AlertCircle, Info } from 'lucide-react';

interface CustomerChatId {
  id: string;
  chat_id: string;
  is_active: boolean;
  notification_settings: Record<string, boolean>;
}

interface NotificationOption {
  key: string;
  label: string;
  description: string;
}

const customerNotifications: NotificationOption[] = [
  { key: 'order_created', label: 'Заказ создан', description: 'Подтверждение создания заказа' },
  { key: 'order_status_change', label: 'Статус заказа', description: 'Изменение статуса вашего заказа' },
  { key: 'order_completed', label: 'Заказ завершен', description: 'Уведомление о завершении заказа' },
];

function normalizeNotificationSettings(settings: unknown): Record<string, boolean> {
  if (typeof settings === 'string') {
    try {
      const parsed = JSON.parse(settings);
      return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  if (settings && typeof settings === 'object' && !Array.isArray(settings)) {
    return { ...(settings as Record<string, boolean>) };
  }
  return {};
}

interface CustomerTelegramSettingsProps {
  /** store_id для запроса бота: из профиля, контекста магазина или первого заказа */
  storeId?: string | null;
}

export default function CustomerTelegramSettings({ storeId: storeIdProp }: CustomerTelegramSettingsProps = {}) {
  const { profile } = useAuth();
  const { store } = useStore();
  const [chatConfig, setChatConfig] = useState<CustomerChatId | null>(null);
  const [storeBot, setStoreBot] = useState<{ bot_username: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const [formData, setFormData] = useState({
    chat_id: '',
  });

  const effectiveStoreId = storeIdProp ?? profile?.store_id ?? store?.id;

  useEffect(() => {
    loadChatId();
  }, [profile?.id, effectiveStoreId]);

  useEffect(() => {
    if (effectiveStoreId) {
      loadStoreBot(effectiveStoreId);
      return;
    }
    // Резерв: магазин по поддомену (покупатель без заказов / без store_id в профиле)
    let cancelled = false;
    (async () => {
      try {
        const apiUrl = import.meta.env.VITE_API_URL || '';
        const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
        const subdomain = hostname.split('.')[0] || '';
        if (!subdomain || subdomain === 'www') return;
        const res = await fetch(`${apiUrl}/api/stores`);
        if (!res.ok || cancelled) return;
        const list = (await res.json()) as Array<{ id: string; subdomain?: string }>;
        const storeBySubdomain = list?.find((s) => (s.subdomain || '').toLowerCase() === subdomain.toLowerCase());
        if (storeBySubdomain?.id && !cancelled) {
          loadStoreBot(storeBySubdomain.id);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [effectiveStoreId]);

  async function loadStoreBot(storeId: string) {
    try {
      const apiUrl = import.meta.env.VITE_API_URL || '';
      const res = await fetch(`${apiUrl}/api/stores/${encodeURIComponent(storeId)}/telegram-bot-username`);
      if (!res.ok) return;
      const json = (await res.json()) as { bot_username?: string | null };
      if (json.bot_username) {
        setStoreBot({ bot_username: json.bot_username });
      }
    } catch (error) {
      console.error('Error loading store bot:', error);
    }
  }

  async function loadChatId() {
    if (!profile?.id) return;

    setLoading(true);
    try {
      let query = apiClient
        .from('customer_chat_ids')
        .select('*')
        .eq('user_id', profile.id);
      if (effectiveStoreId) {
        query = query.eq('store_id', effectiveStoreId);
      }
      const { data } = await query.maybeSingle().execute();

      if (data) {
        const d = data as CustomerChatId;
        setChatConfig({
          ...d,
          notification_settings: normalizeNotificationSettings(d.notification_settings),
        });
      } else {
        setChatConfig(null);
      }
    } catch (error) {
      console.error('Error loading chat_id:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (!profile?.id || !formData.chat_id) return;

    setSaving(true);
    try {
      const defaultSettings = customerNotifications.reduce((acc, notif) => {
        acc[notif.key] = true;
        return acc;
      }, {} as Record<string, boolean>);

      if (chatConfig) {
        await apiClient
          .from('customer_chat_ids')
          .update({
            chat_id: formData.chat_id,
          })
          .eq('id', chatConfig.id)
          .execute();
      } else {
        await apiClient.from('customer_chat_ids').insert({
          user_id: profile.id,
          store_id: store?.id ?? effectiveStoreId ?? '',
          chat_id: formData.chat_id,
          notification_settings: defaultSettings,
        }).execute();
      }

      setShowForm(false);
      setFormData({ chat_id: '' });
      await loadChatId();
    } catch (error) {
      console.error('Error saving chat_id:', error);
      alert('Ошибка при сохранении настроек');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive() {
    if (!chatConfig) return;

    try {
      await apiClient
        .from('customer_chat_ids')
        .update({ is_active: !chatConfig.is_active })
        .eq('id', chatConfig.id)
        .execute();
      await loadChatId();
    } catch (error) {
      console.error('Error toggling active:', error);
    }
  }

  async function handleNotificationToggle(key: string) {
    if (!chatConfig) return;

    const newSettings = {
      ...chatConfig.notification_settings,
      [key]: !chatConfig.notification_settings[key],
    };

    try {
      await apiClient
        .from('customer_chat_ids')
        .update({ notification_settings: newSettings })
        .eq('id', chatConfig.id)
        .execute();
      await loadChatId();
    } catch (error) {
      console.error('Error updating notification settings:', error);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {storeBot?.bot_username ? (
        <div className="bg-gradient-to-r from-blue-50 to-blue-100 border-2 border-blue-300 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0 w-12 h-12 bg-blue-600 rounded-full flex items-center justify-center">
              <Send className="w-6 h-6 text-white" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-bold text-blue-900 mb-3">
                Подключите Telegram уведомления
              </h3>
              <ol className="space-y-3 text-sm text-blue-900">
                <li className="flex items-start gap-2">
                  <span className="flex-shrink-0 w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold">
                    1
                  </span>
                  <div className="flex-1 pt-0.5">
                    Откройте бота магазина:{' '}
                    <a
                      href={`https://t.me/${storeBot.bot_username}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1 bg-blue-600 text-white rounded-full font-bold hover:bg-blue-700 transition"
                    >
                      @{storeBot.bot_username}
                    </a>
                  </div>
                </li>
                <li className="flex items-start gap-2">
                  <span className="flex-shrink-0 w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold">
                    2
                  </span>
                  <div className="flex-1 pt-0.5">
                    Нажмите кнопку <strong className="bg-green-100 text-green-800 px-2 py-0.5 rounded">START</strong> в боте
                  </div>
                </li>
                <li className="flex items-start gap-2">
                  <span className="flex-shrink-0 w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold">
                    3
                  </span>
                  <div className="flex-1 pt-0.5">
                    Узнайте ваш Chat ID через{' '}
                    <a
                      href="https://t.me/userinfobot"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold underline hover:text-blue-700"
                    >
                      @userinfobot
                    </a>
                  </div>
                </li>
                <li className="flex items-start gap-2">
                  <span className="flex-shrink-0 w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold">
                    4
                  </span>
                  <div className="flex-1 pt-0.5">
                    Введите полученный Chat ID в форму ниже
                  </div>
                </li>
              </ol>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-yellow-50 border-2 border-yellow-300 rounded-xl p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-6 h-6 text-yellow-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-bold text-yellow-900 mb-2">
                Telegram уведомления недоступны
              </h3>
              <p className="text-sm text-yellow-800">
                Владелец магазина должен настроить Telegram бота в разделе Настройки.
                После настройки здесь появится ссылка для подключения.
              </p>
            </div>
          </div>
        </div>
      )}

      {!chatConfig && !showForm && storeBot?.bot_username && (
        <button
          onClick={() => setShowForm(true)}
          className="w-full px-4 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition flex items-center justify-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Подключить Telegram уведомления
        </button>
      )}

      {showForm && (
        <div className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
          <h3 className="text-lg font-semibold text-gray-900">
            {chatConfig ? 'Изменить настройки' : 'Подключить Telegram'}
          </h3>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Chat ID
            </label>
            <input
              type="text"
              value={formData.chat_id}
              onChange={(e) => setFormData({ ...formData, chat_id: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="Ваш Telegram Chat ID"
            />
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleSave}
              disabled={saving || !formData.chat_id}
              className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              {saving ? 'Сохранение...' : 'Сохранить'}
            </button>
            <button
              onClick={() => {
                setShowForm(false);
                setFormData({ chat_id: '' });
              }}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition flex items-center justify-center gap-2"
            >
              <X className="w-4 h-4" />
              Отмена
            </button>
          </div>
        </div>
      )}

      {chatConfig && !showForm && (
        <div className="bg-white border border-gray-200 rounded-lg p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-3 h-3 rounded-full ${chatConfig.is_active ? 'bg-green-500' : 'bg-gray-400'}`} />
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Telegram уведомления</h3>
                <p className="text-sm text-gray-600">Chat ID: {chatConfig.chat_id}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleToggleActive}
                className={`px-4 py-2 rounded-lg transition flex items-center gap-2 ${
                  chatConfig.is_active
                    ? 'bg-yellow-600 text-white hover:bg-yellow-700'
                    : 'bg-green-600 text-white hover:bg-green-700'
                }`}
              >
                {chatConfig.is_active ? (
                  <>
                    <X className="w-4 h-4" />
                    Отключить
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    Включить
                  </>
                )}
              </button>
              <button
                onClick={() => {
                  setFormData({ chat_id: chatConfig.chat_id });
                  setShowForm(true);
                }}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
              >
                Изменить Chat ID
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="font-medium text-gray-900">Типы уведомлений</h4>
            {customerNotifications.map((notif) => (
              <label key={notif.key} className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition">
                <input
                  type="checkbox"
                  checked={chatConfig.notification_settings[notif.key] || false}
                  onChange={() => handleNotificationToggle(notif.key)}
                  className="mt-1 w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                />
                <div className="flex-1">
                  <div className="font-medium text-gray-900">{notif.label}</div>
                  <div className="text-sm text-gray-600">{notif.description}</div>
                </div>
              </label>
            ))}
          </div>
        </div>
      )}

      {testResult && (
        <div
          className={`p-4 rounded-lg flex items-start gap-3 ${
            testResult.success
              ? 'bg-green-50 border border-green-200'
              : 'bg-red-50 border border-red-200'
          }`}
        >
          {testResult.success ? (
            <Check className="w-5 h-5 text-green-600 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
          )}
          <p className={testResult.success ? 'text-green-800' : 'text-red-800'}>
            {testResult.message}
          </p>
        </div>
      )}
    </div>
  );
}
