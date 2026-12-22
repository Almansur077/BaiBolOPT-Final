import { useState } from 'react';
import { X, Send, Loader, AlertCircle } from 'lucide-react';
import { apiClient } from '../lib/api-client';

interface BroadcastMessageModalProps {
  onClose: () => void;
  storeId: string;
}

export default function BroadcastMessageModal({ onClose, storeId }: BroadcastMessageModalProps) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [sentCount, setSentCount] = useState(0);

  const maxTitleLength = 100;
  const maxMessageLength = 1000;

  const handleSend = async () => {
    if (!title.trim() || !message.trim()) {
      setError('Заполните заголовок и текст сообщения');
      return;
    }

    setLoading(true);
    setError('');
    setSentCount(0);

    try {
      const { data: allOrdersData, error: ordersError } = await apiClient
        .from('orders')
        .select('customer_id, customer_phone, status')
        .eq('store_id', storeId)
        .execute();

      if (ordersError) throw ordersError;

      // Фильтруем отмененные заказы на клиенте
      const ordersData = allOrdersData?.filter(order => order.status !== 'cancelled') || [];

      if (!ordersData || ordersData.length === 0) {
        setError('Нет клиентов для отправки сообщений');
        setLoading(false);
        return;
      }

      const uniquePhones = Array.from(new Set(ordersData.map(o => o.customer_phone)));

      const { data: profilesData, error: profilesError } = await apiClient
        .from('profiles')
        .select(`
          id,
          phone,
          full_name,
          customer_chat_ids!inner(chat_id, is_active)
        `)
        .in('phone', uniquePhones)
        .eq('role', 'customer')
        .eq('customer_chat_ids.store_id', storeId)
        .eq('customer_chat_ids.is_active', true)
        .execute();

      if (profilesError) throw profilesError;

      if (!profilesData || profilesData.length === 0) {
        setError('Нет клиентов с подключенным Telegram');
        setLoading(false);
        return;
      }

      const { data: botData, error: botError } = await apiClient
        .from('telegram_bots')
        .select('bot_token')
        .eq('store_id', storeId)
        .eq('is_store_bot', true)
        .eq('is_active', true)
        .maybeSingle()
        .execute();

      if (botError) throw botError;

      if (!botData?.bot_token) {
        setError('Telegram бот не настроен. Настройте бота в разделе Настройки');
        setLoading(false);
        return;
      }

      let successCount = 0;
      const fullMessage = `*${title}*\n\n${message}`;

      for (const profile of profilesData) {
        try {
          const chatId = profile.customer_chat_ids?.[0]?.chat_id;
          if (!chatId) continue;

          const response = await fetch(
            `https://api.telegram.org/bot${botData.bot_token}/sendMessage`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                chat_id: chatId,
                text: fullMessage,
                parse_mode: 'Markdown',
              }),
            }
          );

          if (response.ok) {
            successCount++;
            setSentCount(successCount);
          }

          await new Promise(resolve => setTimeout(resolve, 50));
        } catch (err) {
          console.error(`Error sending to ${profile.phone}:`, err);
        }
      }

      if (successCount > 0) {
        setSuccess(true);
        setTimeout(() => {
          onClose();
        }, 2000);
      } else {
        setError('Не удалось отправить сообщения');
      }
    } catch (err) {
      console.error('Error sending broadcast:', err);
      setError(err instanceof Error ? err.message : 'Ошибка при отправке сообщений');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <Send className="w-6 h-6 text-blue-600" />
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
              Массовая рассылка в Telegram
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-red-900">Ошибка</p>
                <p className="text-sm text-red-700 mt-1">{error}</p>
              </div>
            </div>
          )}

          {success && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-green-900">Успешно отправлено</p>
                <p className="text-sm text-green-700 mt-1">
                  Сообщение доставлено {sentCount} клиентам
                </p>
              </div>
            </div>
          )}

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <p className="text-sm text-blue-900">
              Сообщение будет отправлено всем клиентам с подключенным Telegram и
              зарегистрированным аккаунтом
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Заголовок сообщения
              <span className="text-xs text-gray-500 ml-2">
                ({title.length}/{maxTitleLength})
              </span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value.slice(0, maxTitleLength))}
              placeholder="Новая акция в магазине!"
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              disabled={loading || success}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Текст сообщения
              <span className="text-xs text-gray-500 ml-2">
                ({message.length}/{maxMessageLength})
              </span>
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, maxMessageLength))}
              placeholder="Только сегодня скидка 20% на все товары! Успейте сделать заказ."
              rows={6}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
              disabled={loading || success}
            />
          </div>

          {loading && sentCount > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <p className="text-sm text-blue-900">
                Отправлено сообщений: {sentCount}
              </p>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 p-4 sm:p-6 border-t border-gray-200">
          <button
            onClick={onClose}
            className="px-6 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition font-medium"
            disabled={loading}
          >
            Отмена
          </button>
          <button
            onClick={handleSend}
            disabled={loading || success || !title.trim() || !message.trim()}
            className="px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {loading ? (
              <>
                <Loader className="w-5 h-5 animate-spin" />
                Отправка...
              </>
            ) : (
              <>
                <Send className="w-5 h-5" />
                Отправить
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
