import { Database } from './database.types';

type Store = Database['public']['Tables']['stores']['Row'];

export interface WholesalePrice {
  finalPrice: number;
  discount: number;
  wholesaleType: 'none' | 'mid' | 'large';
  savings: number;
  minQuantity?: number;
}

export function calculateWholesalePrice(
  basePrice: number,
  quantity: number,
  store: Store | null
): WholesalePrice {
  if (!store || !store.wholesale_enabled || quantity <= 0) {
    return {
      finalPrice: basePrice,
      discount: 0,
      wholesaleType: 'none',
      savings: 0,
      minQuantity: undefined,
    };
  }

  const midQty = store.wholesale_mid_min_qty || 10;
  const midDiscount = store.wholesale_mid_discount || 5;
  const largeQty = store.wholesale_large_min_qty || 50;
  const largeDiscount = store.wholesale_large_discount || 10;

  let discount = 0;
  let wholesaleType: 'none' | 'mid' | 'large' = 'none';
  let minQuantity: number | undefined = undefined;

  if (quantity >= largeQty) {
    discount = largeDiscount;
    wholesaleType = 'large';
    minQuantity = largeQty;
  } else if (quantity >= midQty) {
    discount = midDiscount;
    wholesaleType = 'mid';
    minQuantity = midQty;
  }

  const finalPrice = Math.round(basePrice * (1 - discount / 100));
  const savings = Math.round(basePrice - finalPrice);

  return {
    finalPrice,
    discount,
    wholesaleType,
    savings,
    minQuantity,
  };
}

export function getWholesaleBadge(wholesaleType: 'none' | 'mid' | 'large'): string | null {
  switch (wholesaleType) {
    case 'mid':
      return 'Мелко-оптовая';
    case 'large':
      return 'Крупный опт';
    default:
      return null;
  }
}

export function formatWholesaleDiscount(discount: number): string {
  return `-${Math.round(discount)}%`;
}
