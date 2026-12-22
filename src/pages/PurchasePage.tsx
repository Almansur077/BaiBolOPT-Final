import React, { useEffect, useState } from 'react';
import Layout from '../components/Layout';
import { useStore } from '../contexts/StoreContext';
import { useAuth } from '../contexts/AuthContext';
import { apiClient } from '../lib/api-client';
import { exportToExcel } from '../lib/export';
import { ShoppingBag, Download, Package, AlertCircle } from 'lucide-react';
import {
  PurchaseRecommendation,
  getPriorityColor,
  getPriorityLabel,
  formatTrend,
  groupByCategory,
  sortRecommendations,
  calculateStatistics,
} from '../lib/purchase-calculation';

const FIXED_PARAMS = {
  period_days: 90,
  forecast_days: 90,
  safety_coefficient: 1.5,
  use_trend: true,
  min_sales: 0,
  category_ids: [] as string[],
  brand_ids: [] as string[],
  priority: 'all' as const,
  only_low_stock: false,
};

type FilterMode = 'all' | 'urgent';

function filterByUrgent(items: PurchaseRecommendation[], mode: FilterMode): PurchaseRecommendation[] {
  if (mode === 'all') return items;
  return items.filter((r) => r.priority === 'critical' || r.priority === 'high');
}

export default function PurchasePage() {
  const { store } = useStore();
  const { profile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [recommendations, setRecommendations] = useState<PurchaseRecommendation[]>([]);
  const [filterMode, setFilterMode] = useState<FilterMode>('all');

  async function calculateRecommendations() {
    if (!store?.id) return;
    setLoading(true);
    try {
      const result = await apiClient.rpc('calculate-purchase-recommendations', {
        store_id: store.id,
        ...FIXED_PARAMS,
      });
      if (result.error) {
        console.error('Error calculating recommendations:', result.error);
        setRecommendations([]);
      } else {
        setRecommendations(result.data || []);
      }
    } catch (error) {
      console.error('Error calculating recommendations:', error);
      setRecommendations([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (store?.id) calculateRecommendations();
  }, [store?.id]);

  const filtered = filterByUrgent(recommendations, filterMode);
  const sorted = sortRecommendations(filtered, 'priority');
  const grouped = groupByCategory(sorted);
  const stats = calculateStatistics(filtered);

  async function handleExport() {
    const exportData: any[] = [];
    Object.entries(grouped).forEach(([categoryName, items]) => {
      items.forEach((item) => {
        exportData.push({
          Категория: categoryName,
          Бренд: item.brand_name || '—',
          Артикул: item.sku,
          Наименование: item.name,
          'Текущий остаток': item.current_stock,
          'Средние продажи/день': Math.round(item.average_sales_per_day),
          'Тренд %': formatTrend(item.trend_percent),
          Прогноз: Math.round(item.forecast),
          'Рекомендуемое количество': item.recommended_quantity,
          Приоритет: getPriorityLabel(item.priority),
        });
      });
    });
    await exportToExcel(exportData, `закупки-${new Date().toISOString().split('T')[0]}`);
  }

  if (profile?.role !== 'owner' && profile?.role !== 'manager' && profile?.role !== 'seller') {
    return (
      <Layout>
        <div className="text-center py-12">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900 mb-2">Доступ запрещен</h2>
          <p className="text-gray-600">Эта страница доступна только владельцам и менеджерам.</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <ShoppingBag className="w-7 h-7 text-gray-600" />
              Закупки
            </h1>
            <p className="text-gray-500 mt-1 text-sm">
              Список товаров к закупке по продажам · Прогноз на квартал (90 дней)
            </p>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as FilterMode)}
              className="px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-700 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
            >
              <option value="all">Все</option>
              <option value="urgent">Только срочные</option>
            </select>
            <button
              onClick={handleExport}
              disabled={filtered.length === 0}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 text-sm font-medium"
            >
              <Download className="w-4 h-4" />
              Скачать Excel
            </button>
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100">
              <div className="h-4 w-32 bg-gray-200 rounded animate-pulse" />
            </div>
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <div key={i} className="flex items-center gap-4">
                  <div className="h-4 flex-1 bg-gray-100 rounded animate-pulse" />
                  <div className="h-4 w-12 bg-gray-100 rounded animate-pulse" />
                  <div className="h-4 w-14 bg-gray-100 rounded animate-pulse" />
                  <div className="h-4 w-20 bg-gray-100 rounded animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        ) : filtered.length > 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 text-sm text-gray-600">
              {stats.totalItems} позиций · {stats.totalQuantity} шт
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-600">Товар</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-gray-600 w-24">Остаток</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-gray-600 w-28">К закупке</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-gray-600 w-28">Приоритет</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {Object.entries(grouped).map(([categoryName, items]) => (
                    <React.Fragment key={categoryName}>
                      <tr className="bg-gray-50">
                        <td colSpan={4} className="px-4 py-2 text-sm font-medium text-gray-700">
                          {categoryName} ({items.length})
                        </td>
                      </tr>
                      {items.map((item) => (
                        <TableRow key={item.product_id} item={item} />
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-gray-200 text-center py-16">
            <Package className="w-14 h-14 text-gray-300 mx-auto mb-3" />
            <h3 className="text-base font-medium text-gray-900 mb-1">Нет рекомендаций</h3>
            <p className="text-gray-500 text-sm">
              Недостаточно данных за период
            </p>
          </div>
        )}
      </div>
    </Layout>
  );
}

function TableRow({ item }: { item: PurchaseRecommendation }) {
  return (
    <tr className="hover:bg-gray-50/50">
      <td className="px-4 py-3">
        <div className="font-medium text-gray-900">{item.name}</div>
        <div className="text-xs text-gray-500">{item.sku}</div>
      </td>
      <td className="px-4 py-3 text-center text-sm text-gray-700">{item.current_stock}</td>
      <td className="px-4 py-3 text-center">
        <span className="font-semibold text-green-700">{item.recommended_quantity}</span>
        <span className="text-gray-500 text-sm ml-1">шт</span>
      </td>
      <td className="px-4 py-3 text-center">
        <span
          className={`inline-block px-2 py-1 text-xs font-medium rounded border ${getPriorityColor(item.priority)}`}
        >
          {getPriorityLabel(item.priority)}
        </span>
      </td>
    </tr>
  );
}
