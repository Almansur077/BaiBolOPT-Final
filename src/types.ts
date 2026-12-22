import { Database } from './lib/database.types';

export type Order = Database['public']['Tables']['orders']['Row'];
export type Product = Database['public']['Tables']['products']['Row'];
export type Profile = Database['public']['Tables']['profiles']['Row'];
export type Store = Database['public']['Tables']['stores']['Row'];
export type OrderItem = Database['public']['Tables']['order_items']['Row'];
export type Payment = Database['public']['Tables']['payments']['Row'];
export type Category = Database['public']['Tables']['categories']['Row'];
export type Brand = Database['public']['Tables']['brands']['Row'];

export interface CartItem {
  product: Product;
  quantity: number;
  selectedVariant?: any;
}

export type { ORDER_STATUS_LABELS, OrderStatus } from './lib/localization';
