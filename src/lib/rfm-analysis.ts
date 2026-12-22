import { apiClient } from './api-client';

export interface RFMCustomer {
  phone: string;
  name: string;
  recency: number;
  frequency: number;
  monetary: number;
  recencyScore: number;
  frequencyScore: number;
  monetaryScore: number;
  rfmScore: string;
  segment: string;
  lastOrderDate: string;
  totalOrders: number;
  totalSpent: number;
}

export interface RFMSegmentStats {
  segment: string;
  count: number;
  totalRevenue: number;
  averageRevenue: number;
  description: string;
  color: string;
  icon: string;
}

const RFM_SEGMENTS: Record<string, { description: string; color: string; icon: string }> = {
  '555': { description: 'VIP Чемпионы', color: 'bg-emerald-500', icon: '👑' },
  '554': { description: 'VIP Лояльные', color: 'bg-emerald-400', icon: '💎' },
  '553': { description: 'VIP Потенциальные', color: 'bg-emerald-300', icon: '⭐' },
  '545': { description: 'Лояльные клиенты', color: 'bg-blue-500', icon: '🎯' },
  '544': { description: 'Перспективные', color: 'bg-blue-400', icon: '🚀' },
  '543': { description: 'Нуждаются во внимании', color: 'bg-blue-300', icon: '👀' },
  '535': { description: 'Потенциал роста', color: 'bg-cyan-500', icon: '📈' },
  '534': { description: 'Многообещающие', color: 'bg-cyan-400', icon: '🌟' },
  '445': { description: 'Средние постоянные', color: 'bg-yellow-500', icon: '📊' },
  '444': { description: 'Средние клиенты', color: 'bg-yellow-400', icon: '📋' },
  '355': { description: 'Спящие VIP', color: 'bg-orange-500', icon: '😴' },
  '354': { description: 'Спящие дорогие', color: 'bg-orange-400', icon: '💤' },
  '345': { description: 'В зоне риска', color: 'bg-red-400', icon: '⚠️' },
  '344': { description: 'Уходящие', color: 'bg-red-300', icon: '🚪' },
  '335': { description: 'Не могу потерять', color: 'bg-red-500', icon: '🆘' },
  '334': { description: 'Под угрозой потери', color: 'bg-red-400', icon: '⛔' },
  '255': { description: 'Новые высокооплачивающие', color: 'bg-green-500', icon: '💰' },
  '254': { description: 'Новые перспективные', color: 'bg-green-400', icon: '✨' },
  '245': { description: 'Новые постоянные', color: 'bg-green-300', icon: '🌱' },
  '155': { description: 'Разовые дорогие', color: 'bg-gray-500', icon: '🔸' },
  '154': { description: 'Разовые средние', color: 'bg-gray-400', icon: '🔹' },
  'other': { description: 'Прочие', color: 'bg-gray-300', icon: '📎' },
};

function calculateRFMScore(value: number, quintiles: number[]): number {
  if (value <= quintiles[0]) return 1;
  if (value <= quintiles[1]) return 2;
  if (value <= quintiles[2]) return 3;
  if (value <= quintiles[3]) return 4;
  return 5;
}

function calculateQuintiles(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  return [
    sorted[Math.floor(n * 0.2)],
    sorted[Math.floor(n * 0.4)],
    sorted[Math.floor(n * 0.6)],
    sorted[Math.floor(n * 0.8)],
  ];
}

function getSegmentInfo(rfmScore: string): { description: string; color: string; icon: string } {
  return RFM_SEGMENTS[rfmScore] || RFM_SEGMENTS['other'];
}

export async function calculateRFMAnalysis(
  storeId: string,
  dateFrom: string,
  dateTo: string
): Promise<RFMCustomer[]> {
  const { data: allOrders, error } = await apiClient
    .from('orders')
    .select('customer_phone, customer_name, created_at, total_amount')
    .eq('store_id', storeId)
    .neq('status', 'cancelled')
    .gte('created_at', dateFrom)
    .lte('created_at', dateTo + 'T23:59:59')
    .execute();

  if (error || !allOrders || allOrders.length === 0) {
    return [];
  }

  const orders = allOrders;
  
  if (orders.length === 0) {
    return [];
  }

  const now = new Date(dateTo);
  const customerMap = new Map<string, {
    phone: string;
    name: string;
    lastOrderDate: Date;
    orderCount: number;
    totalSpent: number;
  }>();

  orders.forEach((order) => {
    const key = order.customer_phone;
    const existing = customerMap.get(key);
    const orderDate = new Date(order.created_at);

    if (!existing || orderDate > existing.lastOrderDate) {
      customerMap.set(key, {
        phone: order.customer_phone,
        name: order.customer_name,
        lastOrderDate: orderDate,
        orderCount: (existing?.orderCount || 0) + 1,
        totalSpent: (existing?.totalSpent || 0) + order.total_amount,
      });
    } else {
      existing.orderCount += 1;
      existing.totalSpent += order.total_amount;
    }
  });

  const customersData = Array.from(customerMap.values()).map((customer) => ({
    ...customer,
    recency: Math.floor((now.getTime() - customer.lastOrderDate.getTime()) / (1000 * 60 * 60 * 24)),
    frequency: customer.orderCount,
    monetary: customer.totalSpent,
  }));

  const recencyValues = customersData.map((c) => c.recency);
  const frequencyValues = customersData.map((c) => c.frequency);
  const monetaryValues = customersData.map((c) => c.monetary);

  const recencyQuintiles = calculateQuintiles(recencyValues);
  const frequencyQuintiles = calculateQuintiles(frequencyValues);
  const monetaryQuintiles = calculateQuintiles(monetaryValues);

  const rfmCustomers: RFMCustomer[] = customersData.map((customer) => {
    const recencyScore = 6 - calculateRFMScore(customer.recency, recencyQuintiles);
    const frequencyScore = calculateRFMScore(customer.frequency, frequencyQuintiles);
    const monetaryScore = calculateRFMScore(customer.monetary, monetaryQuintiles);
    const rfmScore = `${recencyScore}${frequencyScore}${monetaryScore}`;
    const segmentInfo = getSegmentInfo(rfmScore);

    return {
      phone: customer.phone,
      name: customer.name,
      recency: customer.recency,
      frequency: customer.frequency,
      monetary: customer.monetary,
      recencyScore,
      frequencyScore,
      monetaryScore,
      rfmScore,
      segment: segmentInfo.description,
      lastOrderDate: customer.lastOrderDate.toISOString(),
      totalOrders: customer.orderCount,
      totalSpent: customer.totalSpent,
    };
  });

  return rfmCustomers.sort((a, b) => {
    const scoreA = parseInt(a.rfmScore);
    const scoreB = parseInt(b.rfmScore);
    return scoreB - scoreA;
  });
}

export function getRFMSegmentStats(customers: RFMCustomer[]): RFMSegmentStats[] {
  const segmentMap = new Map<string, {
    count: number;
    totalRevenue: number;
    color: string;
    icon: string;
  }>();

  customers.forEach((customer) => {
    const segmentInfo = getSegmentInfo(customer.rfmScore);
    const existing = segmentMap.get(customer.segment);

    if (existing) {
      existing.count += 1;
      existing.totalRevenue += customer.totalSpent;
    } else {
      segmentMap.set(customer.segment, {
        count: 1,
        totalRevenue: customer.totalSpent,
        color: segmentInfo.color,
        icon: segmentInfo.icon,
      });
    }
  });

  return Array.from(segmentMap.entries())
    .map(([segment, data]) => ({
      segment,
      count: data.count,
      totalRevenue: data.totalRevenue,
      averageRevenue: data.totalRevenue / data.count,
      description: segment,
      color: data.color,
      icon: data.icon,
    }))
    .sort((a, b) => b.totalRevenue - a.totalRevenue);
}

export function getRFMScoreColor(rfmScore: string): string {
  const segmentInfo = getSegmentInfo(rfmScore);
  return segmentInfo.color;
}

export function getRFMScoreIcon(rfmScore: string): string {
  const segmentInfo = getSegmentInfo(rfmScore);
  return segmentInfo.icon;
}
