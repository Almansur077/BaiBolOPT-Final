import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { useStore } from '../contexts/StoreContext';
import { apiClient } from '../lib/api-client';
import { analyzeOrders, analyzeProducts, analyzeCustomers, analyzeCustomQuery } from '../lib/gemini';
import { aggregateOrdersData, aggregateProductsData, aggregateCustomersData } from '../lib/analytics';
import { Bot, TrendingUp, Package, Users, Loader, AlertCircle, MessageSquare, FileText, BarChart3 } from 'lucide-react';

type AnalysisType = 'orders' | 'products' | 'customers' | 'custom' | 'inventory';

function formatMarkdown(text: string) {
  return text.split('\n').map((line, index) => {
    const boldRegex = /\*\*(.*?)\*\*/g;
    const parts: (string | JSX.Element)[] = [];
    let lastIndex = 0;
    let match;

    while ((match = boldRegex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        parts.push(line.substring(lastIndex, match.index));
      }
      parts.push(<strong key={`${index}-${match.index}`} className="font-bold">{match[1]}</strong>);
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < line.length) {
      parts.push(line.substring(lastIndex));
    }

    return (
      <span key={index}>
        {parts.length > 0 ? parts : line}
        {index < text.split('\n').length - 1 && <br />}
      </span>
    );
  });
}

export default function AIAnalyticsPage() {
  const { store } = useStore();
  const [analysisType, setAnalysisType] = useState<AnalysisType>('orders');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [customQuery, setCustomQuery] = useState<string>('');

  async function runAnalysis() {
    if (!store?.groq_api_key) {
      setError('Настройте API ключ Gemini AI в настройках магазина');
      return;
    }

    setLoading(true);
    setError('');
    setResult('');

    try {
      let data: any[] = [];
      let analysisResult = '';
      const currency = store.currency_symbol || '₸';

      switch (analysisType) {
        case 'orders': {
          const ordersResult = await apiClient
            .from('orders')
            .select('*')
            .eq('store_id', store.id)
            .order('created_at', { ascending: false })
            .limit(500);

          const orders = ordersResult.data || [];
          if (orders.length > 0) {
            const orderIds = orders.map((o: { id: string | number }) => String(o.id));
            const itemsResult = await apiClient
              .from('order_items')
              .select('*')
              .in('order_id', orderIds);
            const items = itemsResult.data || [];
            const itemsByOrderId: Record<string, typeof items> = {};
            items.forEach((item: { order_id: string | number }) => {
              const oid = String(item.order_id);
              if (!itemsByOrderId[oid]) itemsByOrderId[oid] = [];
              itemsByOrderId[oid].push(item);
            });
            orders.forEach((order: { id: string | number }) => {
              (order as any).order_items = itemsByOrderId[String(order.id)] || [];
            });
          }
          data = orders;
          const analytics = aggregateOrdersData(data);
          const model = (store as any).gemini_model || 'gemini-2.0-flash-lite';
          analysisResult = await analyzeOrders(store.groq_api_key, analytics, currency, model);
          break;
        }

        case 'products': {
          const [productsResult, categoriesResult] = await Promise.all([
            apiClient.from('products').select('*').eq('store_id', store.id),
            apiClient.from('categories').select('id,name').eq('store_id', store.id),
          ]);
          const products = productsResult.data || [];
          const categories = categoriesResult.data || [];
          const categoryMap: Record<string, string> = {};
          categories.forEach((c: { id: string; name: string }) => {
            categoryMap[c.id] = c.name;
          });
          data = products;
          const analytics = aggregateProductsData(products, categoryMap);
          const model = (store as any).gemini_model || 'gemini-2.0-flash-lite';
          analysisResult = await analyzeProducts(store.groq_api_key, analytics, currency, model);
          break;
        }

        case 'customers': {
          const ordersResult = await apiClient
            .from('orders')
            .select('*')
            .eq('store_id', store.id)
            .order('created_at', { ascending: false })
            .limit(1000);

          data = ordersResult.data || [];
          const analytics = aggregateCustomersData(data);
          const model = (store as any).gemini_model || 'gemini-2.0-flash-lite';
          analysisResult = await analyzeCustomers(store.groq_api_key, analytics, currency, model);
          break;
        }

        case 'inventory': {
          const [productsResult, documentsResult, categoriesResult] = await Promise.all([
            apiClient.from('products').select('*').eq('store_id', store.id),
            apiClient.from('inventory_documents').select('*').eq('store_id', store.id).order('created_at', { ascending: false }).limit(50),
            apiClient.from('categories').select('id,name').eq('store_id', store.id),
          ]);
          const products = productsResult.data || [];
          const documents = documentsResult.data || [];
          const categories = categoriesResult.data || [];
          const categoryMap: Record<string, string> = {};
          categories.forEach((c: { id: string; name: string }) => {
            categoryMap[c.id] = c.name;
          });

          const productsAnalytics = aggregateProductsData(products, categoryMap);

          const inventoryData = {
            products: productsAnalytics,
            totalDocuments: documents.length || 0,
            receipts: documents.filter(d => d.document_type === 'receipt').length || 0,
            inventories: documents.filter(d => d.document_type === 'inventory').length || 0,
            adjustments: documents.filter(d => d.document_type === 'adjustment').length || 0,
          };

          const model = (store as any).gemini_model || 'gemini-2.0-flash-lite';
          analysisResult = await analyzeCustomQuery(
            store.groq_api_key,
            'Проанализируй состояние склада: остатки, низкий запас, резервы, документы движения. Дай рекомендации по управлению складом.',
            { inventory: inventoryData },
            currency,
            model
          );
          break;
        }

        case 'custom': {
          if (!customQuery.trim()) {
            setError('Введите ваш вопрос');
            setLoading(false);
            return;
          }

          const [ordersResult, productsResult, categoriesResult] = await Promise.all([
            apiClient.from('orders').select('*').eq('store_id', store.id).order('created_at', { ascending: false }).limit(500),
            apiClient.from('products').select('*').eq('store_id', store.id),
            apiClient.from('categories').select('id,name').eq('store_id', store.id),
          ]);

          const orders = ordersResult.data || [];
          const products = productsResult.data || [];
          const categories = categoriesResult.data || [];

          if (orders.length > 0) {
            const orderIds = orders.map((o: { id: string | number }) => String(o.id));
            const itemsResult = await apiClient
              .from('order_items')
              .select('*')
              .in('order_id', orderIds);
            const items = itemsResult.data || [];
            const itemsByOrderId: Record<string, typeof items> = {};
            items.forEach((item: { order_id: string | number }) => {
              const oid = String(item.order_id);
              if (!itemsByOrderId[oid]) itemsByOrderId[oid] = [];
              itemsByOrderId[oid].push(item);
            });
            orders.forEach((order: { id: string | number }) => {
              (order as any).order_items = itemsByOrderId[String(order.id)] || [];
            });
          }

          const categoryMap: Record<string, string> = {};
          categories.forEach((c: { id: string; name: string }) => {
            categoryMap[c.id] = c.name;
          });

          const ordersAnalytics = aggregateOrdersData(orders);
          const productsAnalytics = aggregateProductsData(products, categoryMap);
          const customersAnalytics = aggregateCustomersData(orders);

          const combinedAnalytics = {
            orders: ordersAnalytics,
            products: productsAnalytics,
            customers: customersAnalytics,
          };

          const model = (store as any).gemini_model || 'gemini-2.0-flash-lite';
          analysisResult = await analyzeCustomQuery(store.groq_api_key, customQuery, combinedAnalytics, currency, model);
          break;
        }
      }

      setResult(analysisResult);
    } catch (err) {
      console.error('Error running analysis:', err);
      setError(
        err instanceof Error ? err.message : 'Ошибка при выполнении анализа'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Layout>
      <div className="max-w-5xl mx-auto space-y-4 sm:space-y-6 px-4 sm:px-0">
        <div className="flex items-center gap-2 sm:gap-3">
          <Bot className="w-8 h-8 sm:w-10 sm:h-10 text-blue-600 flex-shrink-0" />
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">AI Аналитика</h1>
            <p className="text-sm sm:text-base text-gray-600 mt-0.5 sm:mt-1">
              Умные рекомендации на основе данных вашего магазина
            </p>
          </div>
        </div>

        {!store?.groq_api_key && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 sm:p-4 flex items-start gap-2 sm:gap-3">
            <AlertCircle className="w-5 h-5 text-yellow-600 mt-0.5 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-medium text-yellow-900">API ключ не настроен</p>
              <p className="text-xs sm:text-sm text-yellow-700 mt-1">
                Перейдите в настройки и добавьте ваш Gemini AI API ключ для использования AI аналитики
              </p>
            </div>
          </div>
        )}

        <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-3 sm:mb-4">Выберите тип анализа</h2>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4 sm:mb-6">
            <button
              onClick={() => setAnalysisType('orders')}
              className={`p-3 sm:p-4 border-2 rounded-lg transition active:scale-95 ${
                analysisType === 'orders'
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 hover:border-gray-300 active:border-blue-300'
              }`}
            >
              <TrendingUp
                className={`w-6 h-6 sm:w-7 sm:h-7 mx-auto mb-2 ${
                  analysisType === 'orders' ? 'text-blue-600' : 'text-gray-400'
                }`}
              />
              <div className="text-xs sm:text-sm font-semibold text-gray-900">Продажи</div>
            </button>

            <button
              onClick={() => setAnalysisType('products')}
              className={`p-3 sm:p-4 border-2 rounded-lg transition active:scale-95 ${
                analysisType === 'products'
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 hover:border-gray-300 active:border-blue-300'
              }`}
            >
              <Package
                className={`w-6 h-6 sm:w-7 sm:h-7 mx-auto mb-2 ${
                  analysisType === 'products' ? 'text-blue-600' : 'text-gray-400'
                }`}
              />
              <div className="text-xs sm:text-sm font-semibold text-gray-900">Товары</div>
            </button>

            <button
              onClick={() => setAnalysisType('customers')}
              className={`p-3 sm:p-4 border-2 rounded-lg transition active:scale-95 ${
                analysisType === 'customers'
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 hover:border-gray-300 active:border-blue-300'
              }`}
            >
              <Users
                className={`w-6 h-6 sm:w-7 sm:h-7 mx-auto mb-2 ${
                  analysisType === 'customers' ? 'text-blue-600' : 'text-gray-400'
                }`}
              />
              <div className="text-xs sm:text-sm font-semibold text-gray-900">Клиенты</div>
            </button>

            <button
              onClick={() => setAnalysisType('inventory')}
              className={`p-3 sm:p-4 border-2 rounded-lg transition active:scale-95 ${
                analysisType === 'inventory'
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 hover:border-gray-300 active:border-blue-300'
              }`}
            >
              <BarChart3
                className={`w-6 h-6 sm:w-7 sm:h-7 mx-auto mb-2 ${
                  analysisType === 'inventory' ? 'text-blue-600' : 'text-gray-400'
                }`}
              />
              <div className="text-xs sm:text-sm font-semibold text-gray-900">Склад</div>
            </button>

            <button
              onClick={() => setAnalysisType('custom')}
              className={`p-3 sm:p-4 border-2 rounded-lg transition active:scale-95 col-span-2 lg:col-span-1 ${
                analysisType === 'custom'
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 hover:border-gray-300 active:border-blue-300'
              }`}
            >
              <MessageSquare
                className={`w-6 h-6 sm:w-7 sm:h-7 mx-auto mb-2 ${
                  analysisType === 'custom' ? 'text-blue-600' : 'text-gray-400'
                }`}
              />
              <div className="text-xs sm:text-sm font-semibold text-gray-900">Свой вопрос</div>
            </button>
          </div>

          {analysisType === 'custom' && (
            <div className="mb-4 sm:mb-6">
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                Ваш вопрос
              </label>
              <textarea
                value={customQuery}
                onChange={(e) => setCustomQuery(e.target.value)}
                placeholder="Например: Какие товары приносят больше всего прибыли?"
                className="w-full px-3 sm:px-4 py-2 sm:py-3 text-xs sm:text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                rows={3}
              />
            </div>
          )}

          <button
            onClick={runAnalysis}
            disabled={loading || !store?.groq_api_key}
            className="w-full py-3 sm:py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 active:bg-blue-800 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 font-semibold text-sm sm:text-base min-h-[44px]"
          >
            {loading ? (
              <>
                <Loader className="w-5 h-5 animate-spin" />
                Анализ выполняется...
              </>
            ) : (
              <>
                <Bot className="w-5 h-5" />
                Запустить анализ
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 sm:p-4 flex items-start gap-2 sm:gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-medium text-red-900">Ошибка</p>
              <p className="text-xs sm:text-sm text-red-700 mt-1 break-words">{error}</p>
            </div>
          </div>
        )}

        {result && (
          <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
            <h2 className="text-lg sm:text-xl font-bold text-gray-900 flex items-center gap-2 mb-3 sm:mb-4">
              <Bot className="w-5 h-5 sm:w-6 sm:h-6 text-blue-600 flex-shrink-0" />
              <span className="min-w-0">Результаты анализа</span>
            </h2>

            <div className="text-gray-700 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words">
              {formatMarkdown(result)}
            </div>
          </div>
        )}

        {!result && !loading && !error && (
          <div className="bg-gray-50 rounded-lg sm:rounded-xl border-2 border-dashed border-gray-300 p-8 sm:p-12 text-center">
            <Bot className="w-12 h-12 sm:w-16 sm:h-16 text-gray-300 mx-auto mb-3 sm:mb-4" />
            <p className="text-sm sm:text-base text-gray-600">
              Выберите тип анализа и нажмите кнопку для получения рекомендаций AI
            </p>
          </div>
        )}
      </div>
    </Layout>
  );
}
