export interface PurchaseRecommendation {
  product_id: string;
  sku: string;
  name: string;
  category_id: string | null;
  category_name: string | null;
  brand_id: string | null;
  brand_name: string | null;
  current_stock: number;
  low_stock_threshold: number;
  average_sales_per_day: number;
  trend_percent: number;
  forecast: number;
  recommended_quantity: number;
  priority: 'critical' | 'high' | 'medium' | 'low';
  purchase_amount: number;
  cost_price: number;
}

export function getPriorityColor(priority: string): string {
  switch (priority) {
    case 'critical':
      return 'bg-red-100 text-red-800 border-red-200';
    case 'high':
      return 'bg-orange-100 text-orange-800 border-orange-200';
    case 'medium':
      return 'bg-yellow-100 text-yellow-800 border-yellow-200';
    case 'low':
      return 'bg-gray-100 text-gray-800 border-gray-200';
    default:
      return 'bg-gray-100 text-gray-800 border-gray-200';
  }
}

export function getPriorityLabel(priority: string): string {
  switch (priority) {
    case 'critical':
      return 'Критично';
    case 'high':
      return 'Важно';
    case 'medium':
      return 'Средний';
    case 'low':
      return 'Низкий';
    default:
      return priority;
  }
}

export function formatTrend(trendPercent: number): string {
  if (trendPercent > 0) {
    return `+${Math.round(trendPercent)}%`;
  }
  return `${Math.round(trendPercent)}%`;
}

export function getTrendIcon(trendPercent: number): '↑' | '↓' | '→' {
  if (trendPercent > 5) return '↑';
  if (trendPercent < -5) return '↓';
  return '→';
}

export function groupByCategory(recommendations: PurchaseRecommendation[]): Record<string, PurchaseRecommendation[]> {
  const grouped: Record<string, PurchaseRecommendation[]> = {};
  
  recommendations.forEach((rec) => {
    const categoryName = rec.category_name || 'Без категории';
    if (!grouped[categoryName]) {
      grouped[categoryName] = [];
    }
    grouped[categoryName].push(rec);
  });
  
  return grouped;
}

export function groupByBrand(recommendations: PurchaseRecommendation[]): Record<string, PurchaseRecommendation[]> {
  const grouped: Record<string, PurchaseRecommendation[]> = {};
  
  recommendations.forEach((rec) => {
    const brandName = rec.brand_name || 'Без бренда';
    if (!grouped[brandName]) {
      grouped[brandName] = [];
    }
    grouped[brandName].push(rec);
  });
  
  return grouped;
}

export function sortRecommendations(
  recommendations: PurchaseRecommendation[],
  sortBy: 'priority' | 'amount' | 'name' | 'forecast' = 'priority'
): PurchaseRecommendation[] {
  const sorted = [...recommendations];
  
  switch (sortBy) {
    case 'priority':
      const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      sorted.sort((a, b) => {
        const priorityDiff = (priorityOrder[a.priority] ?? 3) - (priorityOrder[b.priority] ?? 3);
        if (priorityDiff !== 0) return priorityDiff;
        return b.purchase_amount - a.purchase_amount;
      });
      break;
    case 'amount':
      sorted.sort((a, b) => b.purchase_amount - a.purchase_amount);
      break;
    case 'name':
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
      break;
    case 'forecast':
      sorted.sort((a, b) => b.forecast - a.forecast);
      break;
  }
  
  return sorted;
}

export function calculateStatistics(recommendations: PurchaseRecommendation[]) {
  const totalAmount = recommendations.reduce((sum, rec) => sum + rec.purchase_amount, 0);
  const totalQuantity = recommendations.reduce((sum, rec) => sum + rec.recommended_quantity, 0);
  const criticalCount = recommendations.filter((rec) => rec.priority === 'critical').length;
  const highCount = recommendations.filter((rec) => rec.priority === 'high').length;
  const mediumCount = recommendations.filter((rec) => rec.priority === 'medium').length;
  const lowCount = recommendations.filter((rec) => rec.priority === 'low').length;
  
  return {
    totalAmount,
    totalQuantity,
    totalItems: recommendations.length,
    criticalCount,
    highCount,
    mediumCount,
    lowCount,
  };
}

