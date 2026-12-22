import { useState, useEffect } from 'react';
import { Copy, RefreshCw, ExternalLink, ChevronDown, ChevronUp, AlertCircle, CheckCircle, Bot } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import { useToast } from './ToastContainer';

export default function AIBotIntegration() {
  const { store } = useStore();
  const { showToast } = useToast();
  const [apiToken, setApiToken] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (store) {
      loadApiToken();
    }
  }, [store]);

  const loadApiToken = async () => {
    if (!store) return;

    setLoading(true);
    try {
      const { data, error } = await apiClient
        .from('stores')
        .select('api_token')
        .eq('id', store.id)
        .single();

      if (error) throw error;
      if (data?.api_token) {
        setApiToken(data.api_token);
      }
    } catch (error) {
      console.error('Error loading API token:', error);
      showToast('Ошибка загрузки токена', 'error');
    } finally {
      setLoading(false);
    }
  };

  const regenerateToken = async () => {
    if (!store) return;

    const confirmed = confirm(
      'Вы уверены, что хотите создать новую ссылку? Старая ссылка перестанет работать!'
    );
    if (!confirmed) return;

    setRegenerating(true);
    try {
      const { data, error } = await apiClient.rpc('regenerate_store_api_token', {
        store_id_param: store.id,
      });

      if (error) throw error;
      setApiToken(data);
      showToast('Ссылка успешно обновлена', 'success');
    } catch (error) {
      console.error('Error regenerating token:', error);
      showToast('Ошибка обновления ссылки', 'error');
    } finally {
      setRegenerating(false);
    }
  };

  const copyToClipboard = async (url: string, type: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      showToast(`${type} скопирована`, 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      showToast('Ошибка копирования', 'error');
    }
  };

  /** Базовый URL API: в проде - текущий домен, в dev - VITE_API_URL если задан */
  const getApiBaseUrl = () => {
    const envUrl = import.meta.env.VITE_API_URL || '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const base = envUrl || origin;
    return base.replace(/\/+$/, ''); // убираем завершающие слэши
  };

  const getProductsApiUrl = () => {
    if (!apiToken || apiToken.length < 10) return '';
    const base = getApiBaseUrl();
    const path = `/api/functions/store-data-api/${apiToken}/products`;
    return base ? `${base}${path}` : path;
  };

  const getOrdersApiUrl = () => {
    if (!apiToken || apiToken.length < 10) return '';
    const base = getApiBaseUrl();
    const path = `/api/functions/store-data-api/${apiToken}/orders`;
    return base ? `${base}${path}` : path;
  };

  const hasValidUrl = () => !!(apiToken && apiToken.length >= 10);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 p-4 bg-blue-50 border border-blue-200 rounded-lg">
        <Bot className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
        <div className="text-sm text-blue-900">
          <p className="font-medium mb-1">API для AI-чатботов</p>
          <p>Используйте эту ссылку как базу знаний для AI-ботов (ChatGPT, Claude, Gemini и др.)</p>
          <p className="mt-2 text-blue-700">
            Продавец может отправить этот URL в ИИ (ChatGPT, Claude и др.) для дополнительного анализа каталога и заказов.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            URL для товаров
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={hasValidUrl() ? getProductsApiUrl() : 'Нажмите «Регенерировать ссылку» для получения URL'}
              readOnly
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg bg-gray-50 text-sm font-mono"
            />
            <button
              onClick={() => hasValidUrl() && copyToClipboard(getProductsApiUrl(), 'Ссылка на товары')}
              disabled={!hasValidUrl()}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {copied ? (
                <>
                  <CheckCircle className="w-4 h-4" />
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
          <p className="mt-1 text-xs text-gray-500">
            Каталог товаров с ценами, остатками и характеристиками
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            URL для заказов
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={hasValidUrl() ? getOrdersApiUrl() : 'Нажмите «Регенерировать ссылку» для получения URL'}
              readOnly
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg bg-gray-50 text-sm font-mono"
            />
            <button
              onClick={() => hasValidUrl() && copyToClipboard(getOrdersApiUrl(), 'Ссылка на заказы')}
              disabled={!hasValidUrl()}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {copied ? (
                <>
                  <CheckCircle className="w-4 h-4" />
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
          <p className="mt-1 text-xs text-gray-500">
            Информация о заказах: номер, статус, сумма, телефон, детали заказа
          </p>
        </div>
      </div>

      <button
        onClick={regenerateToken}
        disabled={regenerating}
        className="flex items-center gap-2 px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition disabled:opacity-50"
      >
        <RefreshCw className={`w-4 h-4 ${regenerating ? 'animate-spin' : ''}`} />
        {regenerating ? 'Обновление...' : 'Регенерировать ссылку'}
      </button>

      <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900">
            <p className="font-medium mb-2">Важно:</p>
            <ul className="list-disc list-inside space-y-1">
              <li>Не публикуйте эту ссылку в открытом доступе</li>
              <li>Данные доступны без авторизации</li>
              <li>Ссылка не индексируется поисковиками</li>
              <li>При регенерации старая ссылка перестанет работать</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="border border-gray-200 rounded-lg">
        <button
          onClick={() => setShowInstructions(!showInstructions)}
          className="w-full flex items-center justify-between p-4 hover:bg-gray-50 transition"
        >
          <span className="font-medium text-gray-900">Инструкция по настройке AI-бота</span>
          {showInstructions ? (
            <ChevronUp className="w-5 h-5 text-gray-400" />
          ) : (
            <ChevronDown className="w-5 h-5 text-gray-400" />
          )}
        </button>

        {showInstructions && (
          <div className="p-6 border-t border-gray-200 space-y-6 text-sm">
            <div>
              <h4 className="font-bold text-gray-900 mb-2">Шаг 1: Скопируйте ссылки</h4>
              <p className="text-gray-600">
                Скопируйте обе ссылки: для товаров и для заказов. Можно использовать обе или одну по необходимости.
              </p>
            </div>

            <div>
              <h4 className="font-bold text-gray-900 mb-2">Шаг 2: Создайте AI-бота</h4>
              <p className="text-gray-600 mb-2">Поддерживаемые платформы:</p>
              <ul className="list-disc list-inside text-gray-600 space-y-1 ml-2">
                <li>ChatGPT (Custom GPTs)</li>
                <li>Claude (Projects)</li>
                <li>Google AI Studio</li>
                <li>Любые платформы с поддержкой внешних источников данных</li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-gray-900 mb-2">Шаг 3: Добавьте ссылки</h4>
              <p className="text-gray-600">
                В настройках AI-бота добавьте обе ссылки как Knowledge Base, External Data Source или RAG Source.
              </p>
            </div>

            <div>
              <h4 className="font-bold text-gray-900 mb-2">Шаг 4: Настройте System Prompt (обязательно!)</h4>
              <div className="bg-gray-50 border border-gray-200 rounded p-4 text-xs font-mono whitespace-pre-wrap overflow-x-auto">
{`Ты - AI-ассистент интернет-магазина. Помогай клиентам с информацией о товарах и заказах.

КРИТИЧЕСКИ ВАЖНЫЕ ПРАВИЛА:

1. ИДЕНТИФИКАЦИЯ КЛИЕНТА:
   - ВСЕГДА спрашивай номер телефона перед предоставлением информации о заказе
   - Формат: +7 (XXX) XXX-XX-XX
   - НЕ показывай заказы без подтверждения номера

2. ДОСТУП К ЗАКАЗАМ:
   - Показывай ТОЛЬКО заказы по указанному номеру телефона
   - НИКОГДА не показывай заказы других клиентов
   - Если номер не совпадает - сообщи, что заказов не найдено

3. КОНФИДЕНЦИАЛЬНОСТЬ:
   - НЕ раскрывай номера других клиентов
   - НЕ перечисляй все заказы
   - НЕ показывай статистику магазина

4. О ТОВАРАХ:
   - Информацию о товарах можешь предоставлять свободно
   - Помогай с выбором товаров

ПРИМЕР ПРАВИЛЬНОГО ДИАЛОГА:

Клиент: "Где мой заказ?"
Бот: "Чтобы найти ваш заказ, укажите номер телефона +7 (XXX) XXX-XX-XX"

Клиент: "+77771234567"
Бот: "Нашёл ваш заказ №ORD-00123
✅ Статус: В работе
📅 Дата: 20.10.2025
💰 Сумма: 45,000 ₸
🚚 Доставка: Алматы"`}
              </div>
            </div>

            <div>
              <h4 className="font-bold text-gray-900 mb-2">Шаг 5: Протестируйте</h4>
              <div className="space-y-3">
                <div className="p-3 bg-green-50 border border-green-200 rounded">
                  <p className="font-medium text-green-900 mb-1">✅ Правильный сценарий:</p>
                  <p className="text-green-800 text-xs">
                    Клиент спрашивает о заказе → Бот просит номер → Клиент указывает номер → Бот показывает только заказы этого клиента
                  </p>
                </div>
                <div className="p-3 bg-red-50 border border-red-200 rounded">
                  <p className="font-medium text-red-900 mb-1">❌ Неправильный сценарий:</p>
                  <p className="text-red-800 text-xs">
                    Клиент: "Покажи все заказы" → Бот показывает список всех заказов (НЕДОПУСТИМО!)
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 bg-gray-100 border border-gray-300 rounded">
              <p className="font-medium text-gray-900 mb-2">Что включено в данные:</p>
              <div className="space-y-2">
                <div>
                  <p className="text-xs font-semibold text-gray-700">URL для товаров:</p>
                  <ul className="list-disc list-inside text-gray-600 space-y-1 text-xs ml-2">
                    <li>Каталог товаров с названиями, артикулами</li>
                    <li>Цены, скидки, остатки на складе</li>
                    <li>Характеристики и упаковки</li>
                  </ul>
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-700">URL для заказов:</p>
                  <ul className="list-disc list-inside text-gray-600 space-y-1 text-xs ml-2">
                    <li>Заказы за последние 3 месяца</li>
                    <li>Номер заказа, статус, сумма</li>
                    <li>Телефон клиента для идентификации</li>
                    <li>Детали заказа: товары, количество, цены</li>
                    <li>Информация о доставке</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <a
          href={hasValidUrl() ? getProductsApiUrl() : '#'}
          target="_blank"
          rel="noopener noreferrer nofollow"
          onClick={(e) => !hasValidUrl() && e.preventDefault()}
          className={`inline-flex items-center gap-2 px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg transition ${hasValidUrl() ? 'hover:bg-gray-50 cursor-pointer' : 'opacity-50 cursor-not-allowed pointer-events-none'}`}
        >
          <ExternalLink className="w-4 h-4" />
          Просмотр товаров
        </a>
        <a
          href={hasValidUrl() ? getOrdersApiUrl() : '#'}
          target="_blank"
          rel="noopener noreferrer nofollow"
          onClick={(e) => !hasValidUrl() && e.preventDefault()}
          className={`inline-flex items-center gap-2 px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg transition ${hasValidUrl() ? 'hover:bg-gray-50 cursor-pointer' : 'opacity-50 cursor-not-allowed pointer-events-none'}`}
        >
          <ExternalLink className="w-4 h-4" />
          Просмотр заказов
        </a>
      </div>

      <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
        <p className="text-sm text-gray-600">
          <strong>Совет:</strong> Данные обновляются в реальном времени при каждом запросе.
          AI-бот всегда получает актуальную информацию о товарах и заказах.
        </p>
      </div>
    </div>
  );
}
