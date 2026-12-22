import { useState, useEffect } from 'react';
import { Bell, Copy, CheckCircle2, AlertCircle, ExternalLink, Send } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { useToast } from './ToastContainer';

export default function EmployeeTelegramSettings() {
  const { user } = useAuth();
  const { store } = useStore();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [profile, setProfile] = useState<any>(null);
  const [telegramChatId, setTelegramChatId] = useState('');
  const [storeBotToken, setStoreBotToken] = useState('');
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadProfile();
  }, [user]);

  const loadProfile = async () => {
    if (!user || !store) return;

    try {
      const { data, error } = await apiClient
        .from('profiles')
        .select('telegram_chat_id, telegram_notifications_enabled')
        .eq('id', user.id)
        .maybeSingle()
        .execute();

      if (error) throw error;

      const { data: storeBot } = await apiClient
        .from('telegram_bots')
        .select('bot_token')
        .eq('store_id', store.id)
        .eq('is_store_bot', true)
        .eq('is_active', true)
        .maybeSingle()
        .execute();

      if (data) {
        setProfile(data);
        setTelegramChatId(data.telegram_chat_id || '');
        setStoreBotToken(storeBot?.bot_token || '');
        setNotificationsEnabled(data.telegram_notifications_enabled || false);
        setIsConnected(!!data.telegram_chat_id && !!storeBot?.bot_token);
      }
    } catch (error) {
      console.error('Error loading profile:', error);
    }
  };

  const handleCopyUserId = () => {
    if (user) {
      navigator.clipboard.writeText(user.id);
      setCopied(true);
      showToast('ID скопирован в буфер обмена', 'success');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleCheckConnection = async () => {
    setChecking(true);
    try {
      await loadProfile();

      if (profile?.telegram_chat_id) {
        setIsConnected(true);
        showToast('Telegram успешно подключен!', 'success');
      } else {
        showToast('Telegram еще не подключен. Отправьте сообщение боту.', 'info');
      }
    } catch (error) {
      console.error('Error checking connection:', error);
      showToast('Ошибка при проверке подключения', 'error');
    } finally {
      setChecking(false);
    }
  };

  const handleToggleNotifications = async () => {
    if (!isConnected) {
      showToast('Сначала подключите Telegram', 'error');
      return;
    }

    setLoading(true);
    try {
      const newValue = !notificationsEnabled;

      const { error } = await apiClient
        .from('profiles')
        .update({ telegram_notifications_enabled: newValue })
        .eq('id', user?.id)
        .execute();

      if (error) throw error;

      setNotificationsEnabled(newValue);
      showToast(
        newValue ? 'Уведомления включены' : 'Уведомления выключены',
        'success'
      );
    } catch (error) {
      console.error('Error toggling notifications:', error);
      showToast('Ошибка при изменении настроек', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSendTestMessage = async () => {
    if (!isConnected || !telegramChatId || !storeBotToken) {
      showToast('Сначала подключите Telegram', 'error');
      return;
    }

    setSendingTest(true);
    try {
      console.log('📤 Sending test message to chat_id:', telegramChatId);

      // Валидация: проверяем, что Chat ID не является ID бота
      const getMeResponse = await fetch(
        `https://api.telegram.org/bot${storeBotToken}/getMe`
      );
      const botInfo = await getMeResponse.json();

      if (botInfo.ok && botInfo.result) {
        const botId = botInfo.result.id.toString();
        if (telegramChatId === botId) {
          showToast(
            'Ошибка: Chat ID не может быть ID бота. Боты не могут отправлять сообщения другим ботам. Укажите ваш личный Chat ID (ID пользователя), полученный через @userinfobot',
            'error'
          );
          setSendingTest(false);
          return;
        }
      }

      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/functions/send-telegram-notification`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            bot_token: storeBotToken,
            chat_id: telegramChatId,
            message: '✅ <b>Тестовое сообщение</b>\n\nВаши уведомления настроены правильно!\n\nВы будете получать уведомления о:\n• Изменении статуса всех заказов\n• Новых заказах\n• Поступлении оплаты\n• Других важных событиях\n\n📱 Уведомления отправляются через общий бот магазина.',
          }),
        }
      );

      const result = await response.json();
      console.log('📥 Test message result:', result);

      if (!response.ok) {
        let errorMessage = result.error || 'Не удалось отправить тестовое сообщение';
        
        // Улучшенная обработка ошибок
        if (errorMessage.includes("bots can't send messages to bots") || 
            errorMessage.includes("Forbidden: bots can't send messages to bots")) {
          errorMessage = 'Ошибка: Chat ID не может быть ID бота. Боты не могут отправлять сообщения другим ботам. Укажите ваш личный Chat ID (ID пользователя), полученный через @userinfobot';
        } else if (errorMessage.includes('chat not found')) {
          errorMessage = 'Чат не найден. Проверьте правильность Chat ID. Убедитесь, что вы написали боту команду /start';
        } else if (errorMessage.includes('Unauthorized')) {
          errorMessage = 'Неверный Bot Token. Проверьте правильность токена';
        }
        
        throw new Error(errorMessage);
      }

      showToast('Тестовое сообщение отправлено успешно!', 'success');
    } catch (error) {
      console.error('Error sending test message:', error);
      showToast(
        error instanceof Error ? error.message : 'Ошибка при отправке тестового сообщения',
        'error'
      );
    } finally {
      setSendingTest(false);
    }
  };

  const handleDisconnect = async () => {
    if (!confirm('Вы уверены, что хотите отключить Telegram уведомления?')) {
      return;
    }

    setLoading(true);
    try {
      const { error } = await apiClient
        .from('profiles')
        .update({
          telegram_chat_id: null,
          telegram_notifications_enabled: false,
        })
        .eq('id', user?.id)
        .execute();

      if (error) throw error;

      setTelegramChatId('');
      setNotificationsEnabled(false);
      setIsConnected(false);
      showToast('Telegram отключен', 'success');
    } catch (error) {
      console.error('Error disconnecting:', error);
      showToast('Ошибка при отключении', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div className="flex gap-3">
          <Bell className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="font-medium text-blue-900 mb-1">
              Личные уведомления в Telegram
            </h3>
            <p className="text-sm text-blue-700">
              Получайте уведомления о всех заказах и важных событиях магазина прямо в Telegram через общий бот магазина.
            </p>
          </div>
        </div>
      </div>

      {!isConnected ? (
        <div className="space-y-4">
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
            <h4 className="font-medium text-gray-900 mb-3">Как подключить уведомления:</h4>
            {!storeBotToken ? (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-3">
                <div className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0" />
                  <div className="text-sm text-yellow-800">
                    <strong>Бот магазина не настроен.</strong>
                    <br />
                    Попросите владельца настроить Telegram бот в разделе Настройки.
                  </div>
                </div>
              </div>
            ) : (
              <ol className="space-y-3 text-sm text-gray-700">
                <li className="flex gap-2">
                  <span className="font-semibold text-primary-600 flex-shrink-0">1.</span>
                  <div className="flex-1">
                    <span>Перейдите в бот магазина</span>
                    {store?.telegram_bot_username && (
                      <a
                        href={`https://t.me/${store.telegram_bot_username}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-2 inline-flex items-center gap-1 text-primary-600 hover:text-primary-700 font-medium"
                      >
                        @{store.telegram_bot_username}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </li>

                <li className="flex gap-2">
                  <span className="font-semibold text-primary-600 flex-shrink-0">2.</span>
                  <span>Скопируйте ваш ID сотрудника:</span>
                </li>
                <li className="ml-5">
                  <div className="flex items-center gap-2">
                    <code className="bg-white px-3 py-2 rounded border border-gray-300 text-xs font-mono flex-1 overflow-x-auto">
                      {user?.id}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyUserId}
                      className="px-3 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition flex items-center gap-2 whitespace-nowrap"
                    >
                      {copied ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span className="hidden sm:inline">Скопировано</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span className="hidden sm:inline">Копировать</span>
                        </>
                      )}
                    </button>
                  </div>
                </li>

                <li className="flex gap-2">
                  <span className="font-semibold text-primary-600 flex-shrink-0">3.</span>
                  <span>Отправьте боту команду: <code className="bg-white px-2 py-0.5 rounded text-primary-600 font-mono">/connect ваш_ID</code></span>
                </li>

                <li className="flex gap-2">
                  <span className="font-semibold text-primary-600 flex-shrink-0">4.</span>
                  <span>Нажмите кнопку "Проверить подключение" ниже</span>
                </li>
              </ol>
            )}
          </div>

          <button
            type="button"
            onClick={handleCheckConnection}
            disabled={checking || !storeBotToken}
            className="w-full px-4 py-2.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
          >
            {checking ? (
              <>
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Проверка...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                Проверить подключение
              </>
            )}
          </button>
          {!storeBotToken && (
            <p className="text-sm text-gray-500 text-center">
              Кнопка будет доступна после настройки бота магазина
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h4 className="font-medium text-green-900 mb-1">
                  Уведомления настроены
                </h4>
                <p className="text-sm text-green-700">
                  Вы будете получать уведомления о всех заказах магазина через бот @{store?.telegram_bot_username || 'магазина'}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <label className="flex items-center justify-between cursor-pointer">
              <div className="flex items-center gap-3">
                <Bell className="w-5 h-5 text-gray-600" />
                <div>
                  <div className="font-medium text-gray-900">
                    Получать уведомления
                  </div>
                  <div className="text-sm text-gray-500">
                    {notificationsEnabled
                      ? 'Уведомления включены'
                      : 'Уведомления выключены'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleNotifications}
                disabled={loading}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                  notificationsEnabled ? 'bg-primary-600' : 'bg-gray-300'
                } ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                    notificationsEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </label>
          </div>

          <button
            type="button"
            onClick={handleSendTestMessage}
            disabled={sendingTest || !notificationsEnabled}
            className="w-full px-4 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
          >
            {sendingTest ? (
              <>
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Отправка...
              </>
            ) : (
              <>
                <Send className="w-5 h-5" />
                Отправить тестовое сообщение
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDisconnect}
            disabled={loading}
            className="w-full px-4 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
          >
            <AlertCircle className="w-5 h-5" />
            Отключить Telegram
          </button>
        </div>
      )}
    </div>
  );
}
