import { Database } from './database.types';

type Order = Database['public']['Tables']['orders']['Row'] & {
  order_items?: Database['public']['Tables']['order_items']['Row'][];
};

type Product = Database['public']['Tables']['products']['Row'];

export interface OrdersAnalytics {
  totalOrders: number;
  totalRevenue: number;
  avgOrderValue: number;
  completedOrders: number;
  pendingOrders: number;
  cancelledOrders: number;
  returnedOrders: number;
  totalCost?: number;
  totalProfit?: number;
  avgProfitMargin?: number;
  deliveryCosts?: number;
  extraExpenses?: number;
  loyaltyDiscounts?: number;
  wholesaleDiscounts?: number;
  topProducts: Array<{
    name: string;
    sales: number;
    revenue: number;
    cost?: number;
    profit?: number;
    marginPercent?: number;
  }>;
  revenueByDay: Array<{
    date: string;
    revenue: number;
    orders: number;
  }>;
  statusDistribution: {
    new: number;
    in_progress: number;
    picking: number;
    completed: number;
    cancelled: number;
    returned: number;
  };
  paymentMethodStats: Record<string, { count: number; total: number }>;
  avgDeliveryTime?: number;
  revenueGrowth?: string;
}

export interface ProductsAnalytics {
  totalProducts: number;
  activeProducts: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  reservedStock: number;
  totalInventoryValue: number;
  avgPrice: number;
  topCategories: Array<{
    category: string;
    products: number;
    totalValue: number;
    totalCostValue?: number;
  }>;
  avgCostPrice?: number;
  totalCostValue?: number;
  productsWithCostCount?: number;
  priceRanges: {
    under1000: number;
    from1000to5000: number;
    from5000to10000: number;
    over10000: number;
  };
  avgStockLevel: number;
  productsWithVariants: number;
}

export interface CustomersAnalytics {
  totalCustomers: number;
  newCustomersThisMonth: number;
  avgOrdersPerCustomer: number;
  avgCustomerValue: number;
  topCustomers: Array<{
    name: string;
    phone: string;
    orders: number;
    totalSpent: number;
    loyaltyTier?: string;
  }>;
  customerSegments: {
    vip: number;
    regular: number;
    occasional: number;
    oneTime: number;
  };
  loyaltyTiers: {
    bronze: number;
    silver: number;
    gold: number;
    platinum: number;
  };
  repeatRate: number;
  avgDaysBetweenOrders?: number;
  blockedCustomers?: number;
}

export function aggregateOrdersData(orders: Order[]): OrdersAnalytics {
  const totalOrders = orders.length;
  const totalRevenue = orders.reduce((sum, order) => sum + (order.total_amount || 0), 0);
  const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

  const statusDistribution = {
    new: 0,
    in_progress: 0,
    picking: 0,
    completed: 0,
    cancelled: 0,
    returned: 0,
  };

  orders.forEach(order => {
    if (order.status in statusDistribution) {
      statusDistribution[order.status as keyof typeof statusDistribution]++;
    }
  });

  const completedOrders = statusDistribution.completed;
  const pendingOrders = statusDistribution.new + statusDistribution.in_progress + statusDistribution.picking;
  const cancelledOrders = statusDistribution.cancelled;
  const returnedOrders = statusDistribution.returned;

  let deliveryCosts = 0;
  let extraExpenses = 0;
  let loyaltyDiscounts = 0;
  let wholesaleDiscounts = 0;

  orders.forEach(order => {
    deliveryCosts += order.delivery_cost || 0;
    extraExpenses += order.extra_expenses || 0;
    loyaltyDiscounts += order.loyalty_discount || 0;
    wholesaleDiscounts += order.wholesale_discount || 0;
  });

  const paymentMethodStats: Record<string, { count: number; total: number }> = {};
  orders.forEach(order => {
    const method = order.payment_method || 'unknown';
    if (!paymentMethodStats[method]) {
      paymentMethodStats[method] = { count: 0, total: 0 };
    }
    paymentMethodStats[method].count++;
    paymentMethodStats[method].total += order.total_amount || 0;
  });

  const productSales: Record<string, { name: string; sales: number; revenue: number; cost: number }> = {};
  orders.forEach(order => {
    if (order.order_items) {
      order.order_items.forEach(item => {
        const productName = item.product_name || 'Неизвестный товар';
        if (!productSales[productName]) {
          productSales[productName] = { name: productName, sales: 0, revenue: 0, cost: 0 };
        }
        productSales[productName].sales += item.quantity;
        productSales[productName].revenue += item.price * item.quantity;
        const itemCost = (item.cost_price ?? 0) * item.quantity;
        productSales[productName].cost += itemCost;
      });
    }
  });

  let totalCostFromItems = 0;
  orders.forEach(order => {
    if (order.order_items) {
      order.order_items.forEach(item => {
        totalCostFromItems += (item.cost_price ?? 0) * item.quantity;
      });
    }
  });
  const hasCostData = totalCostFromItems > 0;

  const topProducts = Object.values(productSales)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10)
    .map(p => {
      const item: { name: string; sales: number; revenue: number; cost?: number; profit?: number; marginPercent?: number } = {
        name: p.name,
        sales: p.sales,
        revenue: p.revenue,
      };
      if (p.cost > 0) {
        item.cost = p.cost;
        item.profit = p.revenue - p.cost;
        item.marginPercent = p.revenue > 0 ? Math.round(((p.revenue - p.cost) / p.revenue) * 100) : 0;
      }
      return item;
    });

  const revenueByDayMap: Record<string, { revenue: number; orders: number }> = {};
  orders.forEach(order => {
    const date = new Date(order.created_at).toLocaleDateString('ru-RU');
    if (!revenueByDayMap[date]) {
      revenueByDayMap[date] = { revenue: 0, orders: 0 };
    }
    revenueByDayMap[date].revenue += order.total_amount || 0;
    revenueByDayMap[date].orders++;
  });

  const revenueByDay = Object.entries(revenueByDayMap)
    .map(([date, data]) => ({
      date,
      revenue: data.revenue,
      orders: data.orders,
    }))
    .sort((a, b) => new Date(a.date.split('.').reverse().join('-')).getTime() - new Date(b.date.split('.').reverse().join('-')).getTime());

  const deliveredOrders = orders.filter(order => order.status === 'delivered' && order.created_at && order.updated_at);
  const avgDeliveryTime = deliveredOrders.length > 0
    ? deliveredOrders.reduce((sum, order) => {
        const created = new Date(order.created_at).getTime();
        const updated = new Date(order.updated_at).getTime();
        return sum + (updated - created) / (1000 * 60 * 60 * 24);
      }, 0) / deliveredOrders.length
    : undefined;

  let revenueGrowth: string | undefined;
  if (orders.length >= 10) {
    const mid = Math.floor(orders.length / 2);
    const firstHalf = orders.slice(mid).reduce((sum, o) => sum + (o.total_amount || 0), 0);
    const secondHalf = orders.slice(0, mid).reduce((sum, o) => sum + (o.total_amount || 0), 0);
    if (firstHalf > 0) {
      const growth = ((secondHalf - firstHalf) / firstHalf) * 100;
      revenueGrowth = growth > 0 ? `+${Math.round(growth)}%` : `${Math.round(growth)}%`;
    }
  }

  const result: OrdersAnalytics = {
    totalOrders,
    totalRevenue,
    avgOrderValue,
    completedOrders,
    pendingOrders,
    cancelledOrders,
    returnedOrders,
    deliveryCosts,
    extraExpenses,
    loyaltyDiscounts,
    wholesaleDiscounts,
    topProducts,
    revenueByDay: revenueByDay.slice(-30),
    statusDistribution,
    paymentMethodStats,
    avgDeliveryTime,
    revenueGrowth,
  };

  if (hasCostData) {
    result.totalCost = totalCostFromItems;
    result.totalProfit = totalRevenue - totalCostFromItems;
    result.avgProfitMargin = totalRevenue > 0
      ? Math.round(((totalRevenue - totalCostFromItems) / totalRevenue) * 100)
      : 0;
  }

  return result;
}

export function aggregateProductsData(
  products: Product[],
  categoryMap: Record<string, string> = {}
): ProductsAnalytics {
  const totalProducts = products.length;
  const activeProducts = products.filter(p => p.is_active).length;
  const lowStockProducts = products.filter(p => p.is_active && p.stock_quantity <= (p.low_stock_threshold || 10)).length;
  const outOfStockProducts = products.filter(p => p.is_active && p.stock_quantity === 0).length;
  const reservedStock = products.reduce((sum, p) => sum + (p.reserved_quantity || 0), 0);
  const productsWithVariants = products.filter(p => p.has_variants).length;

  const productsWithCost = products.filter(p => (p.cost_price ?? 0) > 0);
  const hasCostData = productsWithCost.length > 0;

  const totalInventoryValue = products.reduce(
    (sum, p) => sum + (p.price * p.stock_quantity),
    0
  );

  const avgPrice = totalProducts > 0
    ? products.reduce((sum, p) => sum + p.price, 0) / totalProducts
    : 0;

  const categoryStats: Record<string, { products: number; totalValue: number; totalCostValue: number }> = {};
  products.forEach(product => {
    const category = categoryMap[product.category_id ?? ''] || 'Без категории';
    if (!categoryStats[category]) {
      categoryStats[category] = { products: 0, totalValue: 0, totalCostValue: 0 };
    }
    categoryStats[category].products++;
    categoryStats[category].totalValue += product.price * product.stock_quantity;
    if (hasCostData && (product.cost_price ?? 0) > 0) {
      categoryStats[category].totalCostValue += product.cost_price! * product.stock_quantity;
    }
  });

  const topCategories = Object.entries(categoryStats).map(([category, stats]) => {
    const item: { category: string; products: number; totalValue: number; totalCostValue?: number } = {
      category,
      products: stats.products,
      totalValue: stats.totalValue,
    };
    if (hasCostData && stats.totalCostValue > 0) {
      item.totalCostValue = stats.totalCostValue;
    }
    return item;
  }).sort((a, b) => b.totalValue - a.totalValue).slice(0, 10);

  const priceRanges = {
    under1000: products.filter(p => p.price < 1000).length,
    from1000to5000: products.filter(p => p.price >= 1000 && p.price < 5000).length,
    from5000to10000: products.filter(p => p.price >= 5000 && p.price < 10000).length,
    over10000: products.filter(p => p.price >= 10000).length,
  };

  const avgStockLevel = totalProducts > 0
    ? products.reduce((sum, p) => sum + p.stock_quantity, 0) / totalProducts
    : 0;

  const result: ProductsAnalytics = {
    totalProducts,
    activeProducts,
    lowStockProducts,
    outOfStockProducts,
    reservedStock,
    totalInventoryValue,
    avgPrice,
    topCategories,
    priceRanges,
    avgStockLevel,
    productsWithVariants,
  };

  if (hasCostData) {
    const totalCostValue = productsWithCost.reduce(
      (sum, p) => sum + (p.cost_price ?? 0) * p.stock_quantity,
      0
    );
    const avgCostPrice = productsWithCost.reduce((sum, p) => sum + (p.cost_price ?? 0), 0) / productsWithCost.length;
    result.avgCostPrice = avgCostPrice;
    result.totalCostValue = totalCostValue;
    result.productsWithCostCount = productsWithCost.length;
  }

  return result;
}

export function aggregateCustomersData(orders: Order[]): CustomersAnalytics {
  const customerMap: Record<string, { name: string; phone: string; orders: number; totalSpent: number; dates: Date[] }> = {};

  orders.forEach(order => {
    const phone = order.customer_phone || 'unknown';
    if (!customerMap[phone]) {
      customerMap[phone] = {
        name: order.customer_name || 'Неизвестный клиент',
        phone,
        orders: 0,
        totalSpent: 0,
        dates: [],
      };
    }
    customerMap[phone].orders++;
    customerMap[phone].totalSpent += order.total_amount || 0;
    customerMap[phone].dates.push(new Date(order.created_at));
  });

  const customers = Object.values(customerMap);
  const totalCustomers = customers.length;

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const newCustomersThisMonth = customers.filter(c =>
    c.dates.some(d => d >= startOfMonth)
  ).length;

  const avgOrdersPerCustomer = totalCustomers > 0
    ? orders.length / totalCustomers
    : 0;

  const avgCustomerValue = totalCustomers > 0
    ? orders.reduce((sum, o) => sum + (o.total_amount || 0), 0) / totalCustomers
    : 0;

  const topCustomers = customers
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .slice(0, 10)
    .map(({ name, phone, orders, totalSpent }) => {
      let loyaltyTier = 'Bronze';
      if (totalSpent >= 500000) loyaltyTier = 'Platinum';
      else if (totalSpent >= 200000) loyaltyTier = 'Gold';
      else if (totalSpent >= 50000) loyaltyTier = 'Silver';
      return { name, phone, orders, totalSpent, loyaltyTier };
    });

  const customerSegments = {
    vip: customers.filter(c => c.totalSpent > 100000 || c.orders > 10).length,
    regular: customers.filter(c => c.orders >= 3 && c.orders <= 10 && c.totalSpent <= 100000).length,
    occasional: customers.filter(c => c.orders === 2).length,
    oneTime: customers.filter(c => c.orders === 1).length,
  };

  const loyaltyTiers = {
    bronze: customers.filter(c => c.totalSpent < 50000).length,
    silver: customers.filter(c => c.totalSpent >= 50000 && c.totalSpent < 200000).length,
    gold: customers.filter(c => c.totalSpent >= 200000 && c.totalSpent < 500000).length,
    platinum: customers.filter(c => c.totalSpent >= 500000).length,
  };

  const repeatCustomers = customers.filter(c => c.orders > 1).length;
  const repeatRate = totalCustomers > 0 ? (repeatCustomers / totalCustomers) * 100 : 0;

  let avgDaysBetweenOrders: number | undefined;
  const repeatCustomerDays: number[] = [];
  customers.forEach(customer => {
    if (customer.orders > 1) {
      const sortedDates = customer.dates.sort((a, b) => a.getTime() - b.getTime());
      for (let i = 1; i < sortedDates.length; i++) {
        const days = (sortedDates[i].getTime() - sortedDates[i - 1].getTime()) / (1000 * 60 * 60 * 24);
        repeatCustomerDays.push(days);
      }
    }
  });
  if (repeatCustomerDays.length > 0) {
    avgDaysBetweenOrders = repeatCustomerDays.reduce((sum, d) => sum + d, 0) / repeatCustomerDays.length;
  }

  return {
    totalCustomers,
    newCustomersThisMonth,
    avgOrdersPerCustomer,
    avgCustomerValue,
    topCustomers,
    customerSegments,
    loyaltyTiers,
    repeatRate,
    avgDaysBetweenOrders,
  };
}
