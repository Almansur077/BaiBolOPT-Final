/**
 * ABC-анализ товаров по выручке.
 * A — кумулятивная доля ≤ 80%, B — > 80% и ≤ 95%, C — > 95%.
 */

export interface ProductRevenueRow {
  name: string;
  sku: string;
  quantity: number;
  revenue: number;
}

export interface ABCProductRow extends ProductRevenueRow {
  share: number;
  cumulativeShare: number;
  group: 'A' | 'B' | 'C';
}

export interface ABCGroupStats {
  count: number;
  revenue: number;
  share: number;
}

export interface ABCResult {
  items: ABCProductRow[];
  totalRevenue: number;
  groupA: ABCGroupStats;
  groupB: ABCGroupStats;
  groupC: ABCGroupStats;
}

const DEFAULT_THRESHOLD_A = 0.8;
const DEFAULT_THRESHOLD_B = 0.95;

export function calculateABCAnalysis(
  products: ProductRevenueRow[],
  thresholdA: number = DEFAULT_THRESHOLD_A,
  thresholdB: number = DEFAULT_THRESHOLD_B
): ABCResult {
  const sorted = [...products].sort((a, b) => b.revenue - a.revenue);
  const totalRevenue = sorted.reduce((sum, p) => sum + p.revenue, 0);

  let cumulative = 0;
  const items: ABCProductRow[] = sorted.map((p) => {
    const share = totalRevenue > 0 ? p.revenue / totalRevenue : 0;
    cumulative += share;
    let group: 'A' | 'B' | 'C' = 'C';
    if (cumulative <= thresholdA) group = 'A';
    else if (cumulative <= thresholdB) group = 'B';
    return {
      ...p,
      share,
      cumulativeShare: cumulative,
      group,
    };
  });

  const groupA = { count: 0, revenue: 0, share: 0 };
  const groupB = { count: 0, revenue: 0, share: 0 };
  const groupC = { count: 0, revenue: 0, share: 0 };

  items.forEach((row) => {
    if (row.group === 'A') {
      groupA.count += 1;
      groupA.revenue += row.revenue;
    } else if (row.group === 'B') {
      groupB.count += 1;
      groupB.revenue += row.revenue;
    } else {
      groupC.count += 1;
      groupC.revenue += row.revenue;
    }
  });

  if (totalRevenue > 0) {
    groupA.share = groupA.revenue / totalRevenue;
    groupB.share = groupB.revenue / totalRevenue;
    groupC.share = groupC.revenue / totalRevenue;
  }

  return {
    items,
    totalRevenue,
    groupA,
    groupB,
    groupC,
  };
}
