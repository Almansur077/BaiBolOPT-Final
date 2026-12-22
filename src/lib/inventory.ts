import { apiClient } from './api-client';
import { Product, CartItem } from '../types';
import { Database } from './database.types';

type ProductVariant = Database['public']['Tables']['product_variants']['Row'];

export interface StockError {
  productId: string;
  productName: string;
  variantId?: string;
  variantName?: string;
  requestedQuantity: number;
  availableStock: number;
  cartItemIndex: number;
}

export interface StockValidationResult {
  isValid: boolean;
  errors: StockError[];
}

export async function getAvailableStock(
  product: Product,
  variantId?: string
): Promise<number> {
  if (product.track_inventory_by_variant && variantId) {
    const { data: variant } = await apiClient
      .from('product_variants')
      .select('stock_quantity')
      .eq('id', variantId)
      .maybeSingle()
      .execute();

    return variant?.stock_quantity || 0;
  }

  return product.stock_quantity;
}

export function getCartItemStock(
  cart: CartItem[],
  productId: string,
  variantId?: string
): number {
  return cart
    .filter(item => {
      const matchesProduct = item.product.id === productId;
      if (!variantId) {
        return matchesProduct && !item.variantId;
      }
      return matchesProduct && item.variantId === variantId;
    })
    .reduce((sum, item) => sum + item.quantity, 0);
}

export async function validateCartStock(
  cart: CartItem[]
): Promise<StockValidationResult> {
  const errors: StockError[] = [];
  const checkedItems = new Set<string>();

  for (let i = 0; i < cart.length; i++) {
    const item = cart[i];
    const itemKey = item.variantId
      ? `${item.product.id}-${item.variantId}`
      : item.product.id;

    if (checkedItems.has(itemKey)) {
      continue;
    }
    checkedItems.add(itemKey);

    const totalQuantityInCart = getCartItemStock(
      cart,
      item.product.id,
      item.variantId
    );

    let currentStock: number;
    let variantName: string | undefined;

    if (item.product.track_inventory_by_variant && item.variantId) {
      const { data: variant } = await apiClient
        .from('product_variants')
        .select('stock_quantity, name')
        .eq('id', item.variantId)
        .maybeSingle()
        .execute();

      currentStock = variant?.stock_quantity || 0;
      variantName = variant?.name;
    } else {
      const { data: product } = await apiClient
        .from('products')
        .select('stock_quantity')
        .eq('id', item.product.id)
        .maybeSingle()
        .execute();

      currentStock = product?.stock_quantity || 0;
    }

    if (totalQuantityInCart > currentStock) {
      errors.push({
        productId: item.product.id,
        productName: item.product.name,
        variantId: item.variantId,
        variantName,
        requestedQuantity: totalQuantityInCart,
        availableStock: currentStock,
        cartItemIndex: i,
      });
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

export async function checkStockBeforeAdd(
  product: Product,
  quantityToAdd: number,
  cart: CartItem[],
  variantId?: string
): Promise<{ canAdd: boolean; availableStock: number; currentInCart: number }> {
  const currentInCart = getCartItemStock(cart, product.id, variantId);
  const totalAfterAdd = currentInCart + quantityToAdd;

  let availableStock: number;

  if (product.track_inventory_by_variant && variantId) {
    const { data: variant } = await apiClient
      .from('product_variants')
      .select('stock_quantity')
      .eq('id', variantId)
      .maybeSingle()
      .execute();

    availableStock = variant?.stock_quantity || 0;
  } else {
    const { data: freshProduct } = await apiClient
      .from('products')
      .select('stock_quantity')
      .eq('id', product.id)
      .maybeSingle()
      .execute();

    availableStock = freshProduct?.stock_quantity || product.stock_quantity;
  }

  return {
    canAdd: totalAfterAdd <= availableStock,
    availableStock,
    currentInCart,
  };
}

export async function refreshProductStock(productId: string): Promise<number> {
  const { data } = await apiClient
    .from('products')
    .select('stock_quantity')
    .eq('id', productId)
    .maybeSingle()
    .execute();

  return data?.stock_quantity || 0;
}

export async function refreshVariantStock(variantId: string): Promise<number> {
  const { data } = await apiClient
    .from('product_variants')
    .select('stock_quantity')
    .eq('id', variantId)
    .maybeSingle()
    .execute();

  return data?.stock_quantity || 0;
}
