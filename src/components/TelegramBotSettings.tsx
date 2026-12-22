import { useState, useEffect } from 'react';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { useToast } from './ToastContainer';
import { Send, Bot, Trash2, Plus, Check, X, AlertCircle, Info } from 'lucide-react';

interface TelegramBot {
  id: string;
  bot_token: string;
  chat_id: string;
  bot_username: string | null;
  is_active: boolean;
  is_store_bot: boolean;
  notification_settings: Record<string, boolean>;
}

interface NotificationOption {
  key: string;
  label: string;
  description: string;
}

const sellerNotifications: NotificationOption[] = [
  { key: 'new_order', label: 'Новый заказ', description: 'Уведомление при создании нового заказа' },
  { key: 'order_status_change', label: 'Изменение статуса', description: 'Уведомление при изменении статуса заказа' },
  { key: 'payment_received', label: 'Получена оплата', description: 'Уведомление при получении оплаты' },
  { key: 'low_stock', label: 'Низкий остаток', description: 'Уведомление когда товар заканчивается' },
  { key: 'out_of_stock', label: 'Товар закончился', description: 'Уведомление когда товар закончился' },
];

const customerNotifications: NotificationOption[] = [
  { key: 'order_created', label: 'Заказ создан', description: 'Подтверждение создания заказа' },
  { key: 'order_status_change', label: 'Статус заказа', description: 'Изменение статуса вашего заказа' },
  { key: 'order_completed', label: 'Заказ завершен', description: 'Уведомление о завершении заказа' },
];

/** Приводит notification_settings из API (строка JSON или объект) к объекту. */
function normalizeNotificationSettings(settings: unknown): Record<string, boolean> {
  if (typeof settings === 'string') {
    try {
      const parsed = JSON.parse(settings);
      return typeof parsed === 'object' && parsed !== null ? parsed : {};
    } catch {
      return {};
    }
  }
  if (settings && typeof settings === 'object' && !Array.isArray(settings)) {
    return { ...(settings as Record<string, boolean>) };
  }
  return {};
}

export default function TelegramBotSettings() {
  const { profile } = useAuth();
  const { store } = useStore();
  const { showToast } = useToast();
  const [bot, setBot] = useState<TelegramBot | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testingOrderNotification, setTestingOrderNotification] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const [formData, setFormData] = useState({
    bot_token: '',
    chat_id: '',
    bot_username: '',
  });

  // Локальные настройки уведомлений (сохраняются по кнопке «Сохранить изменения»)
  const [notificationSettings, setNotificationSettings] = useState<Record<string, boolean>>({});
  const [notificationSettingsDirty, setNotificationSettingsDirty] = useState(false);
  const [savingNotifications, setSavingNotifications] = useState(false);

  const isCustomer = profile?.role === 'customer';
  const notifications = isCustomer ? customerNotifications : sellerNotifications;

  useEffect(() => {
    loadBot();
  }, [profile?.id]);

  // Логирование изменений в форме для отладки
  useEffect(() => {
    if (showForm) {
      console.log('📝 Form data changed:', {
        bot_token: formData.bot_token ? formData.bot_token.substring(0, 20) + '...' : 'empty',
        chat_id: formData.chat_id,
        bot_username: formData.bot_username,
      });
    }
  }, [formData, showForm]);

  async function loadBot() {
    if (!profile?.id) return;

    setLoading(true);
    try {
      console.log('🔍 Loading bot for user:', profile.id);
      const { data, error } = await apiClient
        .from('telegram_bots')
        .select('*')
        .eq('user_id', profile.id)
        .maybeSingle();

      if (error) {
        console.error('❌ Error loading bot:', error);
        throw error;
      }

      if (data) {
        console.log('✅ Bot loaded:', {
          id: data.id,
          chat_id: data.chat_id,
          bot_username: data.bot_username,
          is_active: data.is_active,
        });
        const botData = {
          ...data,
          notification_settings: normalizeNotificationSettings((data as any).notification_settings),
        } as TelegramBot;
        setBot(botData);
        setNotificationSettings({ ...botData.notification_settings });
        setNotificationSettingsDirty(false);
      } else {
        console.log('ℹ️ No bot found for user');
        setBot(null);
        setNotificationSettings({});
        setNotificationSettingsDirty(false);
      }
    } catch (error) {
      console.error('❌ Error loading bot:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    // Валидация полей
    const trimmedToken = formData.bot_token?.trim();
    const trimmedChatId = formData.chat_id?.trim();
    const trimmedUsername = formData.bot_username?.trim();

    if (!profile?.id) {
      alert('Ошибка: Пользователь не авторизован');
      return;
    }

    if (!trimmedToken) {
      alert('Заполните поле Bot Token');
      return;
    }

    if (!trimmedChatId) {
      alert('Заполните поле Chat ID');
      return;
    }

    // Проверка формата Bot Token (должен содержать двоеточие)
    if (!trimmedToken.includes(':')) {
      alert('Неверный формат Bot Token. Токен должен быть в формате: 1234567890:ABCdefGHIjklMNOpqrsTUVwxyz');
      return;
    }

    // Проверка формата Chat ID (должен быть числом)
    if (!/^\d+$/.test(trimmedChatId)) {
      alert('Неверный формат Chat ID. Chat ID должен содержать только цифры');
      return;
    }

    // Проверка Bot Username для seller/owner
    if ((profile.role === 'seller' || profile.role === 'owner') && !trimmedUsername) {
      alert('Заполните поле Bot Username');
      return;
    }

    setSaving(true);
    try {
      console.log('💾 Saving bot settings:', {
        bot_id: bot?.id,
        user_id: profile.id,
        chat_id: trimmedChatId,
        bot_token_preview: trimmedToken.substring(0, 20) + '...',
        bot_username: trimmedUsername,
        is_update: !!bot,
      });

      const defaultSettings = notifications.reduce((acc, notif) => {
        acc[notif.key] = true;
        return acc;
      }, {} as Record<string, boolean>);

      let savedData;
      if (bot) {
        // Преобразуем ID в строку для Supabase
        const botId = String(bot.id);
        
        console.log('🔄 Updating existing bot:', {
          bot_id: botId,
          bot_id_type: typeof botId,
          original_bot_id: bot.id,
          original_bot_id_type: typeof bot.id,
          current_chat_id: bot.chat_id,
          new_chat_id: trimmedChatId,
          user_id: profile.id,
        });

        // При обновлении тоже выставляем is_store_bot для owner/manager/seller, чтобы уведомления о заказах приходили
        const isStoreBot = ['owner', 'manager', 'seller'].includes(profile.role ?? '');

        // Обновляем бота через Laravel API
        // Laravel API возвращает обновленные данные автоматически
        const updateResult = await apiClient
          .from('telegram_bots')
          .update({
            bot_token: trimmedToken,
            chat_id: trimmedChatId,
            bot_username: trimmedUsername || null,
            is_store_bot: isStoreBot,
          })
          .eq('id', botId);

        const { data, error } = updateResult;

        console.log('📊 Update result:', {
          data,
          error,
          data_count: Array.isArray(data) ? data.length : (data ? 1 : 0),
          has_error: !!error,
        });

        if (error) {
          console.error('❌ Error updating bot:', {
            message: error.message || error,
            full_error: error,
          });
          throw error;
        }

        // Проверяем, что данные обновлены
        if (!data) {
          console.error('❌ No data returned from update:', {
            bot_id: botId,
            update_result: updateResult,
          });
          throw new Error('Не удалось обновить бота. Запись не найдена или у вас нет прав на её изменение.');
        }

        // Laravel API возвращает объект напрямую
        savedData = data;
        console.log('✅ Bot updated successfully:', {
          id: savedData.id,
          chat_id: savedData.chat_id,
          bot_username: savedData.bot_username,
        });

        // Проверяем, что данные действительно обновились
        if (savedData.chat_id !== trimmedChatId) {
          console.warn('⚠️ Chat ID mismatch after update:', {
            expected: trimmedChatId,
            actual: savedData.chat_id,
          });
        }
      } else {
        // Бот из Настроек магазина — всегда «бот магазина» для owner/manager/seller (уведомления о заказах идут сюда)
        const isStoreBot = ['owner', 'manager', 'seller'].includes(profile.role ?? '');
        console.log('➕ Creating new bot:', {
          user_id: profile.id,
          store_id: store?.id,
          is_store_bot: isStoreBot,
        });

        const { data, error } = await apiClient.from('telegram_bots').insert({
          user_id: profile.id,
          store_id: store?.id || null,
          bot_token: trimmedToken,
          chat_id: trimmedChatId,
          bot_username: trimmedUsername || null,
          is_store_bot: isStoreBot,
          notification_settings: defaultSettings,
        });

        // Laravel API возвращает объект напрямую
        if (data && Array.isArray(data)) {
          savedData = data[0];
        } else {
          savedData = data;
        }

        if (error) {
          console.error('❌ Error creating bot:', {
            message: error.message || error,
            full_error: error,
          });
          throw error;
        }

        // Laravel API возвращает объект напрямую или массив
        savedData = Array.isArray(data) ? data[0] : data;
        console.log('✅ Bot created successfully:', {
          id: savedData.id,
          chat_id: savedData.chat_id,
          bot_username: savedData.bot_username,
        });
      }

      // Показываем успешное сообщение
      if (bot) {
        alert('Настройки бота успешно обновлены!');
      } else {
        alert('Telegram бот успешно подключен!');
      }

      // Закрываем форму и очищаем данные
      setShowForm(false);
      setFormData({ bot_token: '', chat_id: '', bot_username: '' });
      
      // Небольшая задержка перед перезагрузкой, чтобы дать время базе данных обновиться
      await new Promise(resolve => setTimeout(resolve, 300));
      
      // Перезагружаем данные бота
      await loadBot();
      
      // Дополнительная проверка после загрузки
      if (savedData) {
        console.log('🔍 Verifying saved data after reload...');
      }
    } catch (error: any) {
      console.error('❌ Error saving bot:', {
        error,
        message: error?.message,
        details: error?.details,
        hint: error?.hint,
        code: error?.code,
        full_error: JSON.stringify(error, null, 2),
      });

      // Формируем понятное сообщение об ошибке
      let errorMessage = 'Неизвестная ошибка';
      
      if (error?.message) {
        errorMessage = error.message;
      } else if (error instanceof Error) {
        errorMessage = error.message;
      }

      // Добавляем детали, если они есть
      if (error?.details) {
        errorMessage += `\n\nДетали: ${error.details}`;
      }
      
      if (error?.hint) {
        errorMessage += `\n\nПодсказка: ${error.hint}`;
      }

      // Проверяем специфичные ошибки
      if (error?.code === '23505') {
        errorMessage = 'Ошибка: Бот с такими данными уже существует';
      } else if (error?.code === '23503') {
        errorMessage = 'Ошибка: Неверная ссылка на пользователя или магазин';
      } else if (error?.code === '42501') {
        errorMessage = 'Ошибка: Недостаточно прав для сохранения. Проверьте, что вы являетесь владельцем этого бота.';
      } else if (error?.code === 'PGRST116') {
        errorMessage = 'Ошибка: Запись не найдена или у вас нет прав на её изменение';
      }

      alert(`Ошибка при сохранении настроек:\n\n${errorMessage}\n\nПроверьте консоль браузера (F12) для получения дополнительной информации.`);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!bot || !confirm('Удалить Telegram бота?')) return;

    try {
      const { error } = await apiClient.from('telegram_bots').delete().eq('id', bot.id);
      if (error) {
        throw error;
      }
      setBot(null);
    } catch (error) {
      console.error('Error deleting bot:', error);
      alert('Ошибка при удалении бота');
    }
  }

  async function handleToggleActive() {
    if (!bot) return;

    try {
      const { error } = await apiClient
        .from('telegram_bots')
        .update({ is_active: !bot.is_active })
        .eq('id', bot.id);
      if (error) {
        throw error;
      }
      await loadBot();
    } catch (error) {
      console.error('Error toggling bot:', error);
    }
  }

  function handleNotificationToggle(key: string) {
    if (!bot) return;
    const newSettings = {
      ...notificationSettings,
      [key]: !(notificationSettings[key] ?? true),
    };
    setNotificationSettings(newSettings);
    setNotificationSettingsDirty(true);
  }

  async function handleSaveNotificationSettings() {
    if (!bot) return;
    setSavingNotifications(true);
    try {
      const { data, error } = await apiClient
        .from('telegram_bots')
        .update({ notification_settings: notificationSettings })
        .eq('id', bot.id);
      if (error) throw error;
      const savedSettings = data?.notification_settings != null
        ? normalizeNotificationSettings(data.notification_settings)
        : notificationSettings;
      setBot((prev) => prev ? { ...prev, notification_settings: savedSettings } : null);
      setNotificationSettings(savedSettings);
      setNotificationSettingsDirty(false);
      showToast('Настройки уведомлений сохранены', 'success');
    } catch (error) {
      console.error('Error updating notification settings:', error);
      showToast('Не удалось сохранить настройки уведомлений', 'error');
    } finally {
      setSavingNotifications(false);
    }
  }

  async function handleTestOrderNotification() {
    if (!bot || !store?.id) return;

    setTestingOrderNotification(true);
    try {
      const session = localStorage.getItem('session');
      const token = session ? (JSON.parse(session) as { access_token?: string })?.access_token : '';
      const apiUrl = `${import.meta.env.VITE_API_URL || ''}/api/functions/send-test-order-notification`;
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({}),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.success) {
        showToast(data.message ?? 'Тестовое уведомление о заказе отправлено. Проверьте Telegram.', 'success');
      } else {
        showToast(data.error ?? 'Не удалось отправить тестовое уведомление', 'error');
      }
    } catch (e) {
      console.error('Test order notification error:', e);
      showToast('Ошибка при отправке тестового уведомления', 'error');
    } finally {
      setTestingOrderNotification(false);
    }
  }

  async function handleTestBot() {
    if (!bot) return;

    setTesting(true);
    setTestResult(null);

    try {
      const session = localStorage.getItem('session');
      let token = '';
      if (session) {
        try {
          token = JSON.parse(session).access_token || '';
        } catch {
          // ignore
        }
      }

      const apiUrl = `${import.meta.env.VITE_API_URL || ''}/api/functions/test-telegram-bot`;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          bot_token: bot.bot_token,
          chat_id: bot.chat_id,
        }),
      });

      if (response.status === 401) {
        setTestResult({
          success: false,
          message: 'Требуется авторизация. Выйдите и войдите снова, затем повторите тест.',
        });
        return;
      }

      const text = await response.text();
      let result: { success?: boolean; message?: string; error?: string } = {};
      if (text) {
        try {
          result = JSON.parse(text);
        } catch {
          setTestResult({ success: false, message: 'Ответ сервера не в формате JSON' });
          return;
        }
      }

      if (result.success) {
        setTestResult({ success: true, message: result.message || 'Тестовое сообщение отправлено!' });
      } else {
        setTestResult({
          success: false,
          message: result.error || 'Ошибка подключения к боту',
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Ошибка подключения к боту';
      setTestResult({
        success: false,
        message: message.includes('fetch') || message.includes('Failed to fetch') ? 'Не удалось связаться с сервером. Проверьте интернет или попробуйте позже.' : message,
      });
    } finally {
      setTesting(false);
      setTimeout(() => setTestResult(null), 8000);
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
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1 text-sm text-blue-900">
            <p className="font-medium mb-2">Как подключить Telegram бота:</p>
            <ol className="list-decimal ml-4 space-y-1">
              <li>Откройте <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer" className="underline hover:text-blue-700">@BotFather</a> в Telegram</li>
              <li>Создайте нового бота командой <code className="bg-blue-100 px-1 rounded">/newbot</code></li>
              <li>Следуйте инструкциям и получите <strong>Bot Token</strong></li>
              <li>Скопируйте <strong>username</strong> бота (например: my_store_bot)</li>
              <li>Напишите вашему боту команду <code className="bg-blue-100 px-1 rounded">/start</code></li>
              <li>
                Получите ваш Chat ID через{' '}
                <a
                  href="https://t.me/userinfobot"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-blue-700"
                >
                  @userinfobot
                </a>
              </li>
              <li>Введите все полученные данные в форму ниже</li>
            </ol>
            {profile?.role === 'seller' && (
              <div className="mt-3 p-2 bg-green-50 border border-green-200 rounded text-green-800 text-xs">
                💡 Этот бот будет использоваться для отправки уведомлений всем клиентам магазина
              </div>
            )}
          </div>
        </div>
      </div>

      {!bot && !showForm && (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="w-full px-4 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition flex items-center justify-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Подключить Telegram бота
        </button>
      )}

      {showForm && (
        <div className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-gray-900">Настройки Telegram бота</h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setFormData({ bot_token: '', chat_id: '', bot_username: '' });
              }}
              className="p-2 hover:bg-gray-100 rounded-lg transition"
            >
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Bot Token *
            </label>
            <input
              type="text"
              value={formData.bot_token}
              onChange={(e) => setFormData({ ...formData, bot_token: e.target.value })}
              placeholder="1234567890:ABCdefGHIjklMNOpqrsTUVwxyz"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none font-mono text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Chat ID *</label>
            <input
              type="text"
              value={formData.chat_id}
              onChange={(e) => setFormData({ ...formData, chat_id: e.target.value })}
              placeholder="123456789"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none font-mono text-sm"
            />
            <div className="mt-2 p-2 bg-yellow-50 border border-yellow-200 rounded text-yellow-800 text-xs">
              <strong>⚠️ Важно:</strong> Chat ID должен быть вашим личным ID пользователя, а не ID бота. 
              Получите ваш Chat ID через <a href="https://t.me/userinfobot" target="_blank" rel="noopener noreferrer" className="underline hover:text-yellow-900">@userinfobot</a>. 
              Боты не могут отправлять сообщения другим ботам.
            </div>
          </div>

          {(profile?.role === 'seller' || profile?.role === 'owner') && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Bot Username *
              </label>
              <input
                type="text"
                value={formData.bot_username}
                onChange={(e) => setFormData({ ...formData, bot_username: e.target.value })}
                placeholder="my_store_bot"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none font-mono text-sm"
              />
              <p className="text-xs text-gray-500 mt-1">
                Username бота (без @). Клиенты увидят ссылку на бота в своих настройках.
              </p>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={
                !formData.bot_token ||
                !formData.chat_id ||
                (profile?.role === 'seller' && !formData.bot_username) ||
                saving
              }
              className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? 'Сохранение...' : 'Сохранить'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setFormData({ bot_token: '', chat_id: '', bot_username: '' });
              }}
              className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition"
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      {bot && (
        <div className="space-y-4">
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <div className="flex items-start justify-between mb-6">
              <div className="flex items-center gap-3">
                <div
                  className={`p-3 rounded-full ${
                    bot.is_active ? 'bg-green-100' : 'bg-gray-100'
                  }`}
                >
                  <Bot
                    className={`w-6 h-6 ${
                      bot.is_active ? 'text-green-600' : 'text-gray-400'
                    }`}
                  />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">
                    {bot.bot_username || 'Telegram Bot'}
                  </h3>
                  <p className="text-sm text-gray-600">
                    {bot.is_active ? 'Бот активен' : 'Бот отключен'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    console.log('✏️ Opening edit form with bot data:', {
                      bot_id: bot.id,
                      chat_id: bot.chat_id,
                      bot_token_preview: bot.bot_token.substring(0, 20) + '...',
                      bot_username: bot.bot_username,
                    });
                    setFormData({
                      bot_token: bot.bot_token,
                      chat_id: bot.chat_id,
                      bot_username: bot.bot_username || '',
                    });
                    setShowForm(true);
                  }}
                  className="px-3 py-1.5 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
                >
                  Изменить
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                  title="Удалить бота"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div>
                <label className="text-xs font-medium text-gray-500">Bot Token</label>
                <div className="text-sm text-gray-900 font-mono bg-gray-50 px-3 py-2 rounded border border-gray-200">
                  {bot.bot_token.substring(0, 20)}...
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500">Chat ID</label>
                <div className="text-sm text-gray-900 font-mono bg-gray-50 px-3 py-2 rounded border border-gray-200">
                  {bot.chat_id}
                </div>
                <div className="mt-2 p-2 bg-yellow-50 border border-yellow-200 rounded text-yellow-800 text-xs">
                  <strong>⚠️ Важно:</strong> Chat ID должен быть вашим личным ID пользователя, а не ID бота. 
                  Если указан ID бота, тестовое сообщение не будет отправлено.
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleToggleActive}
                className={`flex-1 min-w-[120px] px-4 py-2 rounded-lg transition font-medium ${
                  bot.is_active
                    ? 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                    : 'bg-green-600 text-white hover:bg-green-700'
                }`}
              >
                {bot.is_active ? 'Отключить' : 'Включить'}
              </button>
              <button
                type="button"
                onClick={handleTestBot}
                disabled={!bot.is_active || testing}
                className="flex-1 min-w-[120px] px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" />
                {testing ? 'Отправка...' : 'Тест'}
              </button>
              {!isCustomer && (
                <button
                  type="button"
                  onClick={handleTestOrderNotification}
                  disabled={!bot.is_active || testingOrderNotification}
                  className="flex-1 min-w-[140px] px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  {testingOrderNotification ? 'Отправка...' : 'Тест заказа'}
                </button>
              )}
            </div>

            {testResult && (
              <div
                className={`mt-4 p-3 rounded-lg flex items-center gap-2 ${
                  testResult.success
                    ? 'bg-green-50 text-green-700 border border-green-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
                }`}
              >
                {testResult.success ? (
                  <Check className="w-5 h-5" />
                ) : (
                  <AlertCircle className="w-5 h-5" />
                )}
                <span className="text-sm font-medium">{testResult.message}</span>
              </div>
            )}
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-base font-bold text-gray-900">Настройки уведомлений</h4>
              {notificationSettingsDirty && (
                <button
                  type="button"
                  onClick={handleSaveNotificationSettings}
                  disabled={savingNotifications}
                  className="px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-lg hover:bg-primary-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {savingNotifications ? 'Сохранение...' : 'Сохранить изменения'}
                </button>
              )}
            </div>
            <div className="space-y-3">
              {notifications.map((notif) => {
                const isEnabled = notificationSettings[notif.key] ?? bot.notification_settings[notif.key] ?? true;

                return (
                  <div
                    key={notif.key}
                    className="flex items-start justify-between p-3 border border-gray-200 rounded-lg hover:border-gray-300 transition"
                  >
                    <div className="flex-1">
                      <div className="font-medium text-gray-900 text-sm">{notif.label}</div>
                      <div className="text-xs text-gray-500 mt-0.5">{notif.description}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNotificationToggle(notif.key)}
                      disabled={!bot.is_active}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                        isEnabled ? 'bg-blue-600' : 'bg-gray-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          isEnabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
