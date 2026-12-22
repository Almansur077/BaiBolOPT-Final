import { useState, useEffect } from 'react';
import { Send, Check, X, Loader } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import {
  getChannelSettings,
  saveChannelSettings,
  testChannelConnection,
} from '../lib/telegramChannel';

export default function TelegramChannelSettings() {
  const { store } = useStore();
  const [botToken, setBotToken] = useState('');
  const [channelId, setChannelId] = useState('');
  const [channelUsername, setChannelUsername] = useState('');
  const [showPackaging, setShowPackaging] = useState(true);
  const [showVariants, setShowVariants] = useState(true);
  const [showMinQuantity, setShowMinQuantity] = useState(true);
  const [showStock, setShowStock] = useState(true);
  const [includeProductLink, setIncludeProductLink] = useState(true);
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (store?.id) {
      loadSettings();
    }
  }, [store]);

  async function loadSettings() {
    if (!store?.id) return;

    const settings = await getChannelSettings(store.id);
    if (settings) {
      setBotToken(settings.bot_token || '');
      setChannelId(settings.channel_id || '');
      setChannelUsername(settings.channel_username || '');

      const template = settings.template_settings as any || {};
      setShowPackaging(template.show_packaging ?? true);
      setShowVariants(template.show_variants ?? true);
      setShowMinQuantity(template.show_min_quantity ?? true);
      setShowStock(template.show_stock ?? true);
      setIncludeProductLink(template.include_product_link ?? true);
    }
  }

  async function handleTestConnection() {
    if (!botToken || !channelId) {
      setMessage({ type: 'error', text: 'Заполните Bot Token и Channel ID' });
      return;
    }

    setTesting(true);
    setMessage(null);

    const result = await testChannelConnection(botToken, channelId);

    setTesting(false);

    if (result.success) {
      const channelName = result.channelInfo?.title || 'канал';
      setMessage({ type: 'success', text: `Соединение установлено успешно! Подключён к: ${channelName}` });

      if (result.channelInfo?.username && !channelUsername) {
        setChannelUsername(result.channelInfo.username);
      }
    } else {
      setMessage({ type: 'error', text: result.error || 'Не удалось подключиться к каналу' });
    }

    setTimeout(() => setMessage(null), 8000);
  }

  async function handleSave() {
    if (!store?.id || !botToken || !channelId) {
      setMessage({ type: 'error', text: 'Заполните все обязательные поля' });
      return;
    }

    setLoading(true);
    setMessage(null);

    const templateSettings = {
      show_packaging: showPackaging,
      show_variants: showVariants,
      show_min_quantity: showMinQuantity,
      show_stock: showStock,
      include_product_link: includeProductLink,
    };

    const result = await saveChannelSettings(
      store.id,
      botToken,
      channelId,
      channelUsername || null,
      templateSettings
    );

    setLoading(false);

    if (result.success) {
      setMessage({ type: 'success', text: 'Настройки сохранены!' });
      setTimeout(() => setMessage(null), 3000);
    } else {
      setMessage({ type: 'error', text: result.error || 'Не удалось сохранить настройки' });
    }
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
          <Send className="w-5 h-5 text-blue-600" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            Публикация товаров в Telegram канал
          </h3>
          <p className="text-sm text-gray-500">
            Настройте бота для публикации товаров в канал
          </p>
        </div>
      </div>

      {message && (
        <div
          className={`mb-4 p-4 rounded-lg flex items-center gap-2 ${
            message.type === 'success'
              ? 'bg-green-50 text-green-800'
              : 'bg-red-50 text-red-800'
          }`}
        >
          {message.type === 'success' ? (
            <Check className="w-5 h-5" />
          ) : (
            <X className="w-5 h-5" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Bot Token <span className="text-red-500">*</span>
          </label>
          <input
            type="password"
            value={botToken}
            onChange={(e) => setBotToken(e.target.value)}
            placeholder="1234567890:ABCdefGHIjklMNOpqrsTUVwxyz"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <p className="mt-1 text-xs text-gray-500">
            Получите токен у @BotFather в Telegram
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Channel ID <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={channelId}
            onChange={(e) => setChannelId(e.target.value)}
            placeholder="@mychannel или -100123456789"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <div className="mt-2 p-3 bg-blue-50 rounded-lg border border-blue-200">
            <p className="text-xs text-blue-900 font-medium mb-1">Как получить Channel ID:</p>
            <ul className="text-xs text-blue-800 space-y-1 list-disc list-inside">
              <li><strong>Публичный канал:</strong> @channelname (с @)</li>
              <li><strong>Приватный канал:</strong> используйте бота @userinfobot - перешлите сообщение из канала в бота, он покажет ID канала в формате -100...</li>
              <li>Бот должен быть добавлен в канал как администратор с правами публикации</li>
            </ul>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Channel Username (для ссылок)
          </label>
          <input
            type="text"
            value={channelUsername}
            onChange={(e) => setChannelUsername(e.target.value)}
            placeholder="mychannel"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <p className="mt-1 text-xs text-gray-500">
            Без символа @, используется для создания ссылок
          </p>
        </div>

        <div className="border-t border-gray-200 pt-4 mt-6">
          <h4 className="text-sm font-medium text-gray-900 mb-3">
            Настройки отображения
          </h4>
          <div className="space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showPackaging}
                onChange={(e) => setShowPackaging(e.target.checked)}
                className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <span className="text-sm text-gray-700">
                Показывать упаковку (коробка/линия)
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showVariants}
                onChange={(e) => setShowVariants(e.target.checked)}
                className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <span className="text-sm text-gray-700">
                Показывать модификации товара
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showMinQuantity}
                onChange={(e) => setShowMinQuantity(e.target.checked)}
                className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <span className="text-sm text-gray-700">
                Показывать минимальное количество
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showStock}
                onChange={(e) => setShowStock(e.target.checked)}
                className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <span className="text-sm text-gray-700">
                Показывать доступное количество
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeProductLink}
                onChange={(e) => setIncludeProductLink(e.target.checked)}
                className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <span className="text-sm text-gray-700">
                Добавлять ссылку на товар
              </span>
            </label>
          </div>
        </div>

        <div className="flex gap-3 pt-4">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing || !botToken || !channelId}
            className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {testing ? (
              <>
                <Loader className="w-4 h-4 animate-spin" />
                Проверка...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Тест соединения
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={loading || !botToken || !channelId}
            className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader className="w-4 h-4 animate-spin" />
                Сохранение...
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                Сохранить настройки
              </>
            )}
          </button>
        </div>
      </div>

      <div className="mt-6 p-4 bg-blue-50 rounded-lg">
        <h4 className="text-sm font-medium text-blue-900 mb-2">
          Инструкция по настройке:
        </h4>
        <ol className="text-sm text-blue-800 space-y-1 list-decimal list-inside">
          <li>Создайте бота через @BotFather в Telegram</li>
          <li>Получите Bot Token</li>
          <li>Добавьте бота в ваш канал как администратора</li>
          <li>Дайте боту права на публикацию сообщений</li>
          <li>Укажите Channel ID (для публичных: @channelname)</li>
          <li>Нажмите "Тест соединения" для проверки</li>
        </ol>
      </div>
    </div>
  );
}
