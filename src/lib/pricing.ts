import { Database } from './database.types';

type Product = Database['public']['Tables']['products']['Row'];
type ProductVariant = Database['public']['Tables']['product_variants']['Row'];

export async function getMinimumPrice(product: Product, variants: ProductVariant[]): Promise<number> {
  let minPrice = product.price;

  if (variants.length > 0) {
    const minAdjustment = Math.min(...variants.map(v => v.price_adjustment));
    if (minAdjustment < 0) {
      minPrice += minAdjustment;
    }
  }

  if (product.discount_percent > 0) {
    minPrice = Math.round(minPrice * (1 - product.discount_percent / 100));
  }

  return Math.round(minPrice);
}

export function calculatePriceWithVariants(
  basePrice: number,
  discountPercent: number,
  variants: ProductVariant[],
  selectedVariants: Record<string, string>
): number {
  let price = basePrice;

  Object.entries(selectedVariants).forEach(([variantName, variantValue]) => {
    const variant = variants.find(
      (v) => v.name === variantName && v.variant_value === variantValue
    );
    if (variant) {
      price += variant.price_adjustment;
    }
  });

  if (discountPercent > 0) {
    price = Math.round(price * (1 - discountPercent / 100));
  }

  return Math.round(price);
}
