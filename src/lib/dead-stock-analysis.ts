import { apiClient } from './api-client';

export interface DeadStockProduct {
  id: string;
  name: string;
  sku: string;
  category: string;
  stockQuantity: number;
  stockValue: number;
  price: number;
  lastSaleDate: string | null;
  daysSinceLastSale: number;
  totalSales: number;
  imageUrl: string | null;
  riskLevel: 'critical' | 'high' | 'medium' | 'low';
  recommendation: string;
}

export interface DeadStockStats {
  totalProducts: number;
  totalValue: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  averageDaysSinceLastSale: number;
}

function getRiskLevel(daysSinceLastSale: number): 'critical' | 'high' | 'medium' | 'low' {
  if (daysSinceLastSale >= 180) return 'critical';
  if (daysSinceLastSale >= 120) return 'high';
  if (daysSinceLastSale >= 90) return 'medium';
  return 'low';
}

function getRecommendation(daysSinceLastSale: number, stockQuantity: number): string {
  if (daysSinceLastSale >= 180) {
    return 'Списать или ликвидировать со скидкой 50%+';
  }
  if (daysSinceLastSale >= 120) {
    return 'Срочно! Акция со скидкой 30-50%';
  }
  if (daysSinceLastSale >= 90) {
    return 'Промо-акция со скидкой 20-30%';
  }
  return 'Мониторить, рассмотреть скидку 10-15%';
}

export async function calculateDeadStockAnalysis(
  storeId: string,
  minDaysWithoutSales: number = 90
): Promise<DeadStockProduct[]> {
  const now = new Date();
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - minDaysWithoutSales);

  const [productsResult, ordersResult, categoriesResult] = await Promise.all([
    apiClient
      .from('products')
      .select('id, name, sku, price, stock_quantity, image_url, category_id')
      .eq('store_id', storeId)
      .eq('is_active', true)
      .gt('stock_quantity', 0)
      .execute(),
    apiClient
      .from('orders')
      .select('id, created_at')
      .eq('store_id', storeId)
      .neq('status', 'cancelled')
      .gte('created_at', cutoffDate.toISOString())
      .execute(),
    apiClient
      .from('categories')
      .select('id, name')
      .eq('store_id', storeId)
      .execute(),
  ]);

  const { data: products, error: productsError } = productsResult;
  const { data: recentOrders, error: ordersError } = ordersResult;
  const { data: categories } = categoriesResult;

  if (productsError || !products || products.length === 0) {
    return [];
  }

  if (ordersError) {
    console.error('Error fetching orders:', ordersError);
    return [];
  }

  const categoryMap = new Map<string, string>();
  (categories || []).forEach((c: { id: string; name: string }) => {
    categoryMap.set(String(c.id), c.name);
  });

  const orderIds = (recentOrders || []).map((order: { id: string }) => order.id);
  let orderItems: any[] = [];
  
  if (orderIds.length > 0) {
    const { data: itemsData, error: itemsError } = await apiClient
      .from('order_items')
      .select('order_id, product_sku, quantity')
      .in('order_id', orderIds)
      .execute();

    if (itemsError) {
      console.error('Error fetching order items:', itemsError);
    } else {
      orderItems = itemsData || [];
    }
  }

  // Группируем items по order_id
  const itemsByOrder = new Map<string, any[]>();
  orderItems.forEach(item => {
    if (!itemsByOrder.has(item.order_id)) {
      itemsByOrder.set(item.order_id, []);
    }
    itemsByOrder.get(item.order_id)!.push(item);
  });

  const ordersWithItems = (recentOrders || []).map((order: { id: string; created_at: string }) => ({
    ...order,
    order_items: itemsByOrder.get(order.id) || [],
  }));

  const productSalesMap = new Map<string, {
    lastSaleDate: Date | null;
    totalSales: number;
  }>();

  products.forEach((product) => {
    productSalesMap.set(product.sku, {
      lastSaleDate: null,
      totalSales: 0,
    });
  });

  if (ordersWithItems) {
    ordersWithItems.forEach((order) => {
      if (order.order_items && order.order_items.length > 0) {
        order.order_items.forEach((item: any) => {
          const salesData = productSalesMap.get(item.product_sku);
          if (salesData) {
            const orderDate = new Date(order.created_at);
            if (!salesData.lastSaleDate || orderDate > salesData.lastSaleDate) {
              salesData.lastSaleDate = orderDate;
            }
            salesData.totalSales += item.quantity;
          }
        });
      }
    });
  }

  const deadStockProducts: DeadStockProduct[] = [];

  products.forEach((product: any) => {
    const salesData = productSalesMap.get(product.sku);
    if (!salesData) return;

    const daysSinceLastSale = salesData.lastSaleDate
      ? Math.floor((now.getTime() - salesData.lastSaleDate.getTime()) / (1000 * 60 * 60 * 24))
      : 365;

    if (daysSinceLastSale >= minDaysWithoutSales) {
      const stockValue = product.stock_quantity * product.price;
      const riskLevel = getRiskLevel(daysSinceLastSale);
      const recommendation = getRecommendation(daysSinceLastSale, product.stock_quantity);

      deadStockProducts.push({
        id: product.id,
        name: product.name,
        sku: product.sku,
        category: categoryMap.get(String(product.category_id)) || 'Без категории',
        stockQuantity: product.stock_quantity,
        stockValue,
        price: product.price,
        lastSaleDate: salesData.lastSaleDate?.toISOString() || null,
        daysSinceLastSale,
        totalSales: salesData.totalSales,
        imageUrl: product.image_url,
        riskLevel,
        recommendation,
      });
    }
  });

  return deadStockProducts.sort((a, b) => b.daysSinceLastSale - a.daysSinceLastSale);
}

export function getDeadStockStats(products: DeadStockProduct[]): DeadStockStats {
  const stats: DeadStockStats = {
    totalProducts: products.length,
    totalValue: 0,
    criticalCount: 0,
    highCount: 0,
    mediumCount: 0,
    lowCount: 0,
    averageDaysSinceLastSale: 0,
  };

  let totalDays = 0;

  products.forEach((product) => {
    stats.totalValue += product.stockValue;
    totalDays += product.daysSinceLastSale;

    switch (product.riskLevel) {
      case 'critical':
        stats.criticalCount++;
        break;
      case 'high':
        stats.highCount++;
        break;
      case 'medium':
        stats.mediumCount++;
        break;
      case 'low':
        stats.lowCount++;
        break;
    }
  });

  stats.averageDaysSinceLastSale = products.length > 0 ? Math.round(totalDays / products.length) : 0;

  return stats;
}

export function getRiskLevelColor(riskLevel: string): string {
  switch (riskLevel) {
    case 'critical':
      return 'bg-red-500 text-white';
    case 'high':
      return 'bg-orange-500 text-white';
    case 'medium':
      return 'bg-yellow-500 text-white';
    case 'low':
      return 'bg-blue-500 text-white';
    default:
      return 'bg-gray-500 text-white';
  }
}

export function getRiskLevelLabel(riskLevel: string): string {
  switch (riskLevel) {
    case 'critical':
      return 'Критично';
    case 'high':
      return 'Высокий';
    case 'medium':
      return 'Средний';
    case 'low':
      return 'Низкий';
    default:
      return 'Неизвестно';
  }
}
