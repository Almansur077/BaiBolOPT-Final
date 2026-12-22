import { useState, useEffect } from 'react';
import { X, Search, Plus, Minus, Trash2, User, Award, Percent } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import { useCurrency } from '../hooks/useCurrency';
import { useAuth } from '../contexts/AuthContext';
import PhoneInput from './PhoneInput';
import { calculateWholesalePrice } from '../lib/wholesale';
import { Database } from '../lib/database.types';

type Product = Database['public']['Tables']['products']['Row'] & {
  variants?: ProductVariant[];
};

interface ProductVariant {
  id: string;
  product_id: string;
  name: string;
  variant_value: string;
  sku: string;
  price_adjustment: number;
  stock_quantity: number | null;
  sort_order: number | null;
}

interface OrderItem {
  product: Product;
  quantity: number;
  selectedVariant?: ProductVariant | null;
  finalPrice?: number;
}

interface CreateOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function CreateOrderModal({ isOpen, onClose, onSuccess }: CreateOrderModalProps) {
  const { store } = useStore();
  const currency = useCurrency();
  const { profile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('');
  const [customCity, setCustomCity] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<'pickup' | 'cargo'>('pickup');
  const [paymentMethod, setPaymentMethod] = useState<string>('cash');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [existingCustomer, setExistingCustomer] = useState<any>(null);
  const [phoneError, setPhoneError] = useState('');
  const [customPaymentMethods, setCustomPaymentMethods] = useState<any[]>([]);
  const [customerDiscount, setCustomerDiscount] = useState(0);
  const [productVariants, setProductVariants] = useState<Record<string, ProductVariant[]>>({});
  const [searchStatus, setSearchStatus] = useState<'idle' | 'searching' | 'found' | 'not-found'>('idle');
  const [searchMessage, setSearchMessage] = useState('');
  const [includeExtraExpenses, setIncludeExtraExpenses] = useState(false);
  const [selectedVariantForProduct, setSelectedVariantForProduct] = useState<Record<string, string>>({});
  const [stockError, setStockError] = useState('');
  const [showStockModal, setShowStockModal] = useState(false);
  const [currentStockError, setCurrentStockError] = useState<{
    productName: string;
    variantName?: string;
    requestedQuantity: number;
    availableStock: number;
    inCart: number;
  } | null>(null);

const KAZAKHSTAN_CITIES = [
  'Алматы',
  'Астана',
  'Шымкент',
  'Караганда',
  'Актобе',
  'Тараз',
  'Павлодар',
  'Усть-Каменогорск',
  'Семей',
  'Атырау',
  'Костанай',
  'Кызылорда',
  'Уральск',
  'Петропавловск',
  'Актау',
  'Темиртау',
  'Туркестан',
  'Кокшетау',
  'Талдыкорган',
  'Экибастуз',
  'Другой город',
];

  useEffect(() => {
    if (isOpen && store) {
      loadProducts();
      loadCustomPaymentMethods();
    }
  }, [isOpen, store]);

  useEffect(() => {
    if (deliveryMethod === 'cargo') {
      setIncludeExtraExpenses(true);
    } else {
      setIncludeExtraExpenses(false);
    }
  }, [deliveryMethod]);

  async function loadCustomPaymentMethods() {
    if (!store?.id) return;

    const { data, error } = await apiClient
      .from('custom_payment_methods')
      .select('*')
      .eq('store_id', store.id)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .execute();

    if (error) {
      console.error('Error loading custom payment methods:', error);
      return;
    }

    if (data) {
      setCustomPaymentMethods(data);
    }
  }

  async function searchCustomerByPhone(phone: string) {
    const normalizedPhone = phone.trim().replace(/\s/g, '');

    if (!normalizedPhone || normalizedPhone.length < 10) {
      setExistingCustomer(null);
      setCustomerDiscount(0);
      setSearchStatus('idle');
      setSearchMessage('');
      return;
    }

    setSearchStatus('searching');
    setSearchMessage('Поиск клиента...');

    try {
      const { data, error } = await apiClient
        .from('profiles')
        .select('*')
        .eq('phone', normalizedPhone)
        .eq('role', 'customer')
        .maybeSingle()
        .execute();

      if (error) {
        console.error('❌ Ошибка поиска:', error);
        setSearchStatus('not-found');
        setSearchMessage(`Ошибка поиска: ${error.message || 'Неизвестная ошибка'}`);
        setExistingCustomer(null);
        setCustomerDiscount(0);
        return;
      }

      if (data) {
        setSearchStatus('found');
        setSearchMessage(`Клиент найден: ${data.full_name} (${data.customer_status})`);
        setExistingCustomer(data);
        setCustomerName(data.full_name || '');
        setDeliveryCity(data.city || '');

        const status = data.customer_status || 'STANDARD';
        let discount = 0;
        if (status === 'SILVER') discount = store?.silver_discount || 5;
        else if (status === 'GOLD') discount = store?.gold_discount || 10;
        setCustomerDiscount(discount);
      } else {

        const digits = normalizedPhone.replace(/\D/g, '');
        if (digits.length >= 10) {
          const { data: fallbackData, error: fallbackError } = await apiClient
            .from('profiles')
            .select('*')
            .eq('role', 'customer')
            .ilike('phone', `%${digits.slice(-10)}%`)
            .maybeSingle()
            .execute();

          if (fallbackError) {
            console.error('❌ Ошибка частичного поиска:', fallbackError);
          }

          if (fallbackData) {
            setSearchStatus('found');
            setSearchMessage(`Клиент найден (частичное совпадение): ${fallbackData.full_name} (${fallbackData.customer_status})`);
            setExistingCustomer(fallbackData);
            setCustomerName(fallbackData.full_name || '');
            setDeliveryCity(fallbackData.city || '');

            const status = fallbackData.customer_status || 'STANDARD';
            let discount = 0;
            if (status === 'SILVER') discount = store?.silver_discount || 5;
            else if (status === 'GOLD') discount = store?.gold_discount || 10;
            setCustomerDiscount(discount);
          } else {
            setSearchStatus('not-found');
            setSearchMessage(`Клиент с номером ${normalizedPhone} не найден в базе данных`);
            setExistingCustomer(null);
            setCustomerDiscount(0);
          }
        } else {
          setSearchStatus('not-found');
          setSearchMessage('Некорректный формат номера телефона');
          setExistingCustomer(null);
          setCustomerDiscount(0);
        }
      }
    } catch (err) {
      console.error('❌ Исключение при поиске клиента:', err);
      setSearchStatus('not-found');
      setSearchMessage(`Ошибка: ${err instanceof Error ? err.message : 'Неизвестная ошибка'}`);
      setExistingCustomer(null);
      setCustomerDiscount(0);
    }
  }


  async function loadProducts() {
    if (!store) return;

    try {
      const { data, error } = await apiClient
        .from('products')
        .select('*')
        .eq('store_id', store.id)
        .eq('is_active', true)
        .order('name', { ascending: true })
        .execute();

      if (error) throw error;
      setProducts(data || []);

      const productIds = (data || []).map((p: Product) => p.id);
      if (productIds.length > 0) {
        const { data: variantsData, error: variantsError } = await apiClient
          .from('product_variants')
          .select('*')
          .in('product_id', productIds)
          .execute();

        if (variantsError) {
          console.error('Error loading product variants:', variantsError);
        } else if (variantsData) {
          const variantsByProduct: Record<string, ProductVariant[]> = {};
          variantsData.forEach((variant: ProductVariant) => {
            if (!variantsByProduct[variant.product_id]) {
              variantsByProduct[variant.product_id] = [];
            }
            variantsByProduct[variant.product_id].push(variant);
          });
          setProductVariants(variantsByProduct);
        }
      }
    } catch (err) {
      console.error('Error loading products:', err);
    }
  }

  function addProductToOrder(product: Product, selectedVariant: ProductVariant | null = null) {
    const hasVariants = productVariants[product.id] && productVariants[product.id].length > 0;

    if (hasVariants && !selectedVariant) {
      setError(`Товар "${product.name}" имеет модификации. Выберите модификацию из списка.`);
      setTimeout(() => setError(''), 5000);
      return;
    }

    const availableStock = selectedVariant
      ? (selectedVariant.stock_quantity || 0)
      : product.stock_quantity;

    const inCart = orderItems
      .filter(item =>
        item.product.id === product.id &&
        (!selectedVariant || item.selectedVariant?.id === selectedVariant.id)
      )
      .reduce((sum, item) => sum + item.quantity, 0);

    let requestedQuantity = product.min_quantity || 1;
    if (product.is_sold_in_packages && product.package_quantity > 0) {
      const minPackages = Math.ceil(requestedQuantity / product.package_quantity);
      requestedQuantity = minPackages * product.package_quantity;
    }

    if (inCart + requestedQuantity > availableStock) {
      setCurrentStockError({
        productName: product.name,
        variantName: selectedVariant ? `${selectedVariant.name}: ${selectedVariant.variant_value}` : undefined,
        requestedQuantity: requestedQuantity,
        availableStock: availableStock,
        inCart: inCart
      });
      setShowStockModal(true);
      return;
    }

    const basePrice = (product.price || 0) + (selectedVariant ? (selectedVariant.price_adjustment || 0) : 0);
    const productDiscount = product.discount_percent || 0;
    const priceAfterProductDiscount = basePrice * (1 - productDiscount / 100);

    const wholesalePricing = calculateWholesalePrice(priceAfterProductDiscount, requestedQuantity, store);
    const finalPrice = wholesalePricing.finalPrice * (1 - customerDiscount / 100);

    setOrderItems([...orderItems, {
      product,
      quantity: requestedQuantity,
      selectedVariant,
      finalPrice
    }]);
    setSearchQuery('');
    setError('');
    setStockError('');
    setSelectedVariantForProduct({});
  }

  function updateVariant(index: number, variant: ProductVariant | null) {
    setOrderItems(
      orderItems.map((item, i) => {
        if (i === index) {
          const basePrice = (item.product.price || 0) + (variant ? (variant.price_adjustment || 0) : 0);
          const productDiscount = item.product.discount_percent || 0;
          const priceAfterProductDiscount = basePrice * (1 - productDiscount / 100);
          const wholesalePricing = calculateWholesalePrice(priceAfterProductDiscount, item.quantity, store);
          const finalPrice = wholesalePricing.finalPrice * (1 - customerDiscount / 100);
          return { ...item, selectedVariant: variant, finalPrice };
        }
        return item;
      })
    );
  }

  function updateQuantity(index: number, delta: number) {
    const item = orderItems[index];
    if (!item) return;

    let newQuantity;
    if (item.product.is_sold_in_packages && item.product.package_quantity > 0) {
      const currentPackages = Math.floor(item.quantity / item.product.package_quantity);
      const minPackages = Math.ceil((item.product.min_quantity || 1) / item.product.package_quantity);
      const nextPackages = Math.max(minPackages, currentPackages + delta);
      newQuantity = nextPackages * item.product.package_quantity;
    } else {
      newQuantity = Math.max(item.product.min_quantity || 1, item.quantity + delta);
    }

    const availableStock = item.selectedVariant
      ? (item.selectedVariant.stock_quantity || 0)
      : item.product.stock_quantity;

    if (newQuantity > availableStock) {
      const maxQuantity = item.product.is_sold_in_packages && item.product.package_quantity > 0
        ? Math.floor(availableStock / item.product.package_quantity) * item.product.package_quantity
        : availableStock;

      setCurrentStockError({
        productName: item.product.name,
        variantName: item.selectedVariant ? `${item.selectedVariant.name}: ${item.selectedVariant.variant_value}` : undefined,
        requestedQuantity: newQuantity,
        availableStock: availableStock,
        inCart: item.quantity
      });
      setShowStockModal(true);

      if (maxQuantity > 0) {
        setOrderItems(
          orderItems.map((currentItem, i) => {
            if (i === index) {
              const basePrice = (currentItem.product.price || 0) + (currentItem.selectedVariant ? (currentItem.selectedVariant.price_adjustment || 0) : 0);
              const productDiscount = currentItem.product.discount_percent || 0;
              const priceAfterProductDiscount = basePrice * (1 - productDiscount / 100);
              const wholesalePricing = calculateWholesalePrice(priceAfterProductDiscount, maxQuantity, store);
              const finalPrice = wholesalePricing.finalPrice * (1 - customerDiscount / 100);
              return { ...currentItem, quantity: maxQuantity, finalPrice };
            }
            return currentItem;
          })
        );
      }
      return;
    }

    setStockError('');
    setOrderItems(
      orderItems.map((item, i) => {
        if (i === index) {
          const basePrice = (item.product.price || 0) + (item.selectedVariant ? (item.selectedVariant.price_adjustment || 0) : 0);
          const productDiscount = item.product.discount_percent || 0;
          const priceAfterProductDiscount = basePrice * (1 - productDiscount / 100);
          const wholesalePricing = calculateWholesalePrice(priceAfterProductDiscount, newQuantity, store);
          const finalPrice = wholesalePricing.finalPrice * (1 - customerDiscount / 100);
          return { ...item, quantity: newQuantity, finalPrice };
        }
        return item;
      })
    );
  }

  function setQuantityDirectly(index: number, value: string) {
    const item = orderItems[index];
    if (!item) return;

    const numValue = parseInt(value) || 0;

    let newQuantity;
    if (item.product.is_sold_in_packages && item.product.package_quantity > 0) {
      newQuantity = numValue * item.product.package_quantity;
    } else {
      newQuantity = numValue;
    }

    setOrderItems(
      orderItems.map((item, i) => {
        if (i === index) {
          const basePrice = (item.product.price || 0) + (item.selectedVariant ? (item.selectedVariant.price_adjustment || 0) : 0);
          const productDiscount = item.product.discount_percent || 0;
          const priceAfterProductDiscount = basePrice * (1 - productDiscount / 100);
          const wholesalePricing = calculateWholesalePrice(priceAfterProductDiscount, newQuantity, store);
          const finalPrice = wholesalePricing.finalPrice * (1 - customerDiscount / 100);
          return { ...item, quantity: newQuantity, finalPrice };
        }
        return item;
      })
    );
  }

  function validateAndCorrectQuantity(index: number) {
    const item = orderItems[index];
    if (!item) return;

    let currentQuantity = item.quantity;
    let correctedQuantity = currentQuantity;
    let errorMessage = '';

    if (item.product.is_sold_in_packages && item.product.package_quantity > 0) {
      const currentPackages = Math.floor(currentQuantity / item.product.package_quantity);
      const minPackages = Math.ceil((item.product.min_quantity || 1) / item.product.package_quantity);

      if (currentPackages < minPackages) {
        correctedQuantity = minPackages * item.product.package_quantity;
        errorMessage = `Минимальное количество: ${minPackages} упак. Установлено автоматически.`;
      } else {
        correctedQuantity = currentPackages * item.product.package_quantity;
      }
    } else {
      const minQty = item.product.min_quantity || 1;
      if (currentQuantity < minQty) {
        correctedQuantity = minQty;
        errorMessage = `Минимальное количество: ${minQty} шт. Установлено автоматически.`;
      }
    }

    const availableStock = item.selectedVariant
      ? (item.selectedVariant.stock_quantity || 0)
      : item.product.stock_quantity;

    if (correctedQuantity > availableStock) {
      const maxQuantity = item.product.is_sold_in_packages && item.product.package_quantity > 0
        ? Math.floor(availableStock / item.product.package_quantity) * item.product.package_quantity
        : availableStock;
      correctedQuantity = maxQuantity;

      setCurrentStockError({
        productName: item.product.name,
        variantName: item.selectedVariant ? `${item.selectedVariant.name}: ${item.selectedVariant.variant_value}` : undefined,
        requestedQuantity: currentQuantity,
        availableStock: availableStock,
        inCart: 0
      });
      setShowStockModal(true);
    }

    if (errorMessage) {
      alert(errorMessage);
    }

    if (correctedQuantity !== currentQuantity) {
      setOrderItems(
        orderItems.map((item, i) => {
          if (i === index) {
            const basePrice = (item.product.price || 0) + (item.selectedVariant ? (item.selectedVariant.price_adjustment || 0) : 0);
            const productDiscount = item.product.discount_percent || 0;
            const priceAfterProductDiscount = basePrice * (1 - productDiscount / 100);
            const wholesalePricing = calculateWholesalePrice(priceAfterProductDiscount, correctedQuantity, store);
            const finalPrice = wholesalePricing.finalPrice * (1 - customerDiscount / 100);
            return { ...item, quantity: correctedQuantity, finalPrice };
          }
          return item;
        })
      );
    }
  }

  function removeItem(index: number) {
    setOrderItems(orderItems.filter((_, i) => i !== index));
  }

  function calculateSubtotal() {
    return orderItems.reduce((sum, item) => {
      const price = item.finalPrice || item.product.price || 0;
      return sum + (price * item.quantity);
    }, 0);
  }

  function getExtraExpenses() {
    return (store?.show_extra_expenses && includeExtraExpenses)
      ? (Number(store.default_extra_expenses) || 0)
      : 0;
  }

  function getKaspiCommission() {
    const itemsTotal = calculateSubtotal();
    const actualExtraExpenses = getExtraExpenses();
    const subtotalWithExpenses = itemsTotal + actualExtraExpenses;
    if (paymentMethod === 'kaspi') {
      const kaspiCommission = typeof store?.kaspi_commission === 'number' 
        ? store.kaspi_commission 
        : parseFloat(String(store?.kaspi_commission || 0.95)) || 0.95;
      return subtotalWithExpenses * (kaspiCommission / 100);
    }
    return 0;
  }

  function calculateTotal() {
    return Math.ceil(calculateSubtotal() + getExtraExpenses() + getKaspiCommission());
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!store || !profile) return;

    if (orderItems.length === 0) {
      setError('Добавьте хотя бы один товар в заказ');
      return;
    }

    if (!customerName.trim()) {
      setError('Укажите имя покупателя');
      return;
    }

    if (!customerPhone.trim()) {
      setError('Укажите номер телефона клиента, чтобы создать заказ');
      return;
    }

    if (phoneError) {
      setError('Неверный формат номера телефона. Проверьте и исправьте номер.');
      return;
    }

    const totalAmount = calculateTotal();
    const minOrderAmount = store.min_order_amount || 0;
    if (totalAmount < minOrderAmount) {
      setError(`Минимальная сумма заказа: ${currency.format(minOrderAmount)}`);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const { data: lastOrder } = await apiClient
        .from('orders')
        .select('order_number')
        .eq('store_id', store.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
        .execute();

      let nextNumber = 1;
      if (lastOrder?.order_number && lastOrder.order_number.startsWith('OPT')) {
        const lastNum = parseInt(lastOrder.order_number.replace('OPT', ''));
        if (!isNaN(lastNum)) {
          nextNumber = lastNum + 1;
        }
      }

      const orderNumber = `OPT${nextNumber}`;
      const totalAmount = calculateTotal();

      const finalCity = deliveryCity === 'Другой город' ? customCity : deliveryCity;

      const subtotalBeforeDiscount = orderItems.reduce((sum, item) => {
        const price = item.finalPrice || item.product.price || 0;
        return sum + (price * item.quantity);
      }, 0);

      const loyaltyDiscountAmount = Math.round((subtotalBeforeDiscount * customerDiscount) / 100);
      const extraExpenses = Math.round(getExtraExpenses());
      const kaspiCommission = Math.ceil(getKaspiCommission());

      const orderItemsData = orderItems.map((item) => {
        const price = item.finalPrice || item.product.price || 0;
        const subtotal = price * item.quantity;
        return {
          product_id: item.product.id,
          product_variant_id: item.selectedVariant?.id || null,
          product_name: item.product.name,
          product_sku: item.selectedVariant?.sku || item.product.sku || '',
          variant_name: item.selectedVariant?.name || null,
          product_image_url: item.product.image_url || null,
          price: Math.round(price),
          quantity: Number(item.quantity) || 1,
          subtotal: Math.round(subtotal),
          cost_price: item.product.cost_price || 0,
        };
      });

      const { data: orderId, error: orderError } = await apiClient.rpc('create_order_with_inventory', {
        p_store_id: store.id,
        p_order_number: orderNumber,
        p_customer_id: existingCustomer?.id || null,
        p_customer_name: customerName.trim(),
        p_customer_phone: customerPhone.trim(),
        p_delivery_city: finalCity || null,
        p_delivery_method: deliveryMethod,
        p_payment_method: paymentMethod,
        p_payment_comment: null,
        p_notes: notes.trim() || null,
        p_subtotal_before_wholesale: 0,
        p_wholesale_discount_amount: 0,
        p_wholesale_discount_details: null,
        p_subtotal_before_discount: Math.round(subtotalBeforeDiscount),
        p_customer_status: existingCustomer?.customer_status || 'STANDARD',
        p_loyalty_discount_percent: Number(customerDiscount) || 0,
        p_loyalty_discount_amount: Number(loyaltyDiscountAmount) || 0,
        p_extra_expenses: Number(extraExpenses) || 0,
        p_extra_expenses_note: (includeExtraExpenses && store?.extra_expenses_name) ? store.extra_expenses_name : null,
        p_customer_chose_extra_expenses: includeExtraExpenses,
        p_kaspi_commission_amount: Number(kaspiCommission) || 0,
        p_total_amount: Math.round(totalAmount),
        p_paid_amount: 0,
        p_debt_amount: Math.round(totalAmount),
        p_items: orderItemsData,
      });

      if (orderError) {
        console.error('Order creation error details:', orderError);
        throw orderError;
      }

      onSuccess();
      handleClose();
    } catch (err) {
      console.error('Error creating order:', err);
      setError('Ошибка при создании заказа');
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setOrderItems([]);
    setCustomerName('');
    setCustomerPhone('');
    setDeliveryCity('');
    setCustomCity('');
    setDeliveryMethod('pickup');
    setPaymentMethod('cash');
    setNotes('');
    setSearchQuery('');
    setError('');
    setExistingCustomer(null);
    setPhoneError('');
    setCustomerDiscount(0);
    onClose();
  }

  if (!isOpen) return null;

  const filteredProducts = products.filter(
    (p) =>
      (p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.sku.toLowerCase().includes(searchQuery.toLowerCase())) &&
      !orderItems.some((item) => item.product.id === p.id)
  );

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[95vh] sm:max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between z-10">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900">Создать заказ</h2>
          <button
            onClick={handleClose}
            className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6">
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Телефон покупателя *
              </label>
              <div className="flex gap-2">
                <PhoneInput
                  value={customerPhone}
                  onChange={(value, isValid) => {
                    setCustomerPhone(value);
                    setPhoneError(isValid ? '' : 'Неверный формат номера');
                    setSearchStatus('idle');
                    setSearchMessage('');
                  }}
                  className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                />
                <button
                  type="button"
                  onClick={() => searchCustomerByPhone(customerPhone)}
                  disabled={searchStatus === 'searching' || !customerPhone || phoneError !== ''}
                  className="px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center gap-2 transition-colors"
                >
                  <Search className="w-5 h-5" />
                  {searchStatus === 'searching' ? 'Поиск...' : 'Найти'}
                </button>
              </div>
              {phoneError && <p className="mt-1 text-sm text-red-600">{phoneError}</p>}

              {searchMessage && (
                <div className={`mt-3 p-3 rounded-lg border ${
                  searchStatus === 'found'
                    ? 'bg-green-50 border-green-200 text-green-800'
                    : searchStatus === 'not-found'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-blue-50 border-blue-200 text-blue-800'
                }`}>
                  <p className="text-sm font-medium">{searchMessage}</p>
                </div>
              )}

              {existingCustomer && (
                <div className="mt-3 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-xl">
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0">
                      <div className="w-12 h-12 bg-blue-500 rounded-full flex items-center justify-center">
                        <User className="w-6 h-6 text-white" />
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-base font-bold text-gray-900">{existingCustomer.full_name}</h4>
                        {existingCustomer.customer_status && existingCustomer.customer_status !== 'STANDARD' && (
                          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold ${
                            existingCustomer.customer_status === 'GOLD'
                              ? 'bg-yellow-100 text-yellow-800'
                              : 'bg-gray-200 text-gray-700'
                          }`}>
                            <Award className="w-3 h-3" />
                            {existingCustomer.customer_status === 'GOLD' ? 'Gold' : 'Silver'}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-gray-600 mt-0.5">Клиент найден в базе</p>
                      {customerDiscount > 0 && (
                        <div className="mt-2 flex items-center gap-2 text-green-700">
                          <Percent className="w-4 h-4" />
                          <span className="text-sm font-semibold">
                            Скидка лояльности: -{currency.format((calculateSubtotal() * customerDiscount) / 100)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Имя покупателя *
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Город
                </label>
                <select
                  value={deliveryCity}
                  onChange={(e) => setDeliveryCity(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                >
                  <option value="">Выберите город</option>
                  {KAZAKHSTAN_CITIES.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {deliveryCity === 'Другой город' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Укажите город
                </label>
                <input
                  type="text"
                  value={customCity}
                  onChange={(e) => setCustomCity(e.target.value)}
                  placeholder="Введите название города"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Способ доставки
                </label>
                <div className="space-y-2">
                  <label className="flex items-center gap-3 p-3 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50">
                    <input
                      type="radio"
                      name="deliveryMethod"
                      value="pickup"
                      checked={deliveryMethod === 'pickup'}
                      onChange={(e) => setDeliveryMethod(e.target.value as 'pickup' | 'cargo')}
                      className="w-4 h-4 text-blue-600"
                    />
                    <span className="text-gray-700">Самовывоз</span>
                  </label>
                  {deliveryCity !== 'Алматы' && (
                    <label className="flex items-center gap-3 p-3 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50">
                      <input
                        type="radio"
                        name="deliveryMethod"
                        value="cargo"
                        checked={deliveryMethod === 'cargo'}
                        onChange={(e) => setDeliveryMethod(e.target.value as 'pickup' | 'cargo')}
                        className="w-4 h-4 text-blue-600"
                      />
                      <span className="text-gray-700">Грузоперевозка</span>
                    </label>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Способ оплаты
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as any)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                >
                  <option value="cash">Наличные</option>
                  <option value="kaspi">Kaspi</option>
                  {customPaymentMethods.map((method) => (
                    <option key={method.id} value={method.id}>
                      {method.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Примечания
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Добавить товары
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Поиск по названию или артикулу..."
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>

              {searchQuery && filteredProducts.length > 0 && (
                <div className="mt-2 bg-white border border-gray-200 rounded-lg shadow-lg max-h-96 overflow-y-auto">
                  {filteredProducts.map((product) => {
                    const variants = productVariants[product.id] || [];
                    const hasVariants = variants.length > 0;
                    const selectedVariantId = selectedVariantForProduct[product.id];
                    const selectedVariant = variants.find(v => String(v.id) === String(selectedVariantId));

                    return (
                      <div key={product.id} className="border-b border-gray-100 last:border-b-0">
                        <div className="px-4 py-3">
                          <div className="font-medium text-gray-900">{product.name}</div>
                          <div className="text-sm text-gray-500 mt-1">
                            Артикул: {product.sku} • {product.price ? currency.format(product.price) : currency.format(0)}
                          </div>
                          {!hasVariants && (
                            <div className="text-sm mt-1">
                              <span className={`font-medium ${
                                product.stock_quantity > 0 ? 'text-green-600' : 'text-red-600'
                              }`}>
                                {product.stock_quantity > 0
                                  ? `В наличии: ${product.stock_quantity} шт`
                                  : 'Нет в наличии'
                                }
                              </span>
                            </div>
                          )}

                          {hasVariants && (
                            <div className="mt-3 space-y-2">
                              <label className="block text-xs font-medium text-gray-700">
                                Выберите модификацию:
                              </label>
                              <select
                                value={selectedVariantId || ''}
                                onChange={(e) => {
                                  setSelectedVariantForProduct({
                                    ...selectedVariantForProduct,
                                    [product.id]: e.target.value
                                  });
                                }}
                                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                              >
                                <option value="">-- Выберите --</option>
                                {variants.map(variant => (
                                  <option key={variant.id} value={variant.id}>
                                    {variant.name}: {variant.variant_value}
                                    {variant.price_adjustment > 0 ? ` (+${currency.format(variant.price_adjustment)})` : ''}
                                    {variant.price_adjustment < 0 ? ` (${currency.format(variant.price_adjustment)})` : ''}
                                    {' • '}
                                    {variant.stock_quantity !== null && variant.stock_quantity > 0
                                      ? `В наличии: ${variant.stock_quantity} шт`
                                      : 'Нет в наличии'
                                    }
                                  </option>
                                ))}
                              </select>
                              {selectedVariant && (
                                <div className="text-sm">
                                  <span className={`font-medium ${
                                    (selectedVariant.stock_quantity || 0) > 0 ? 'text-green-600' : 'text-red-600'
                                  }`}>
                                    {(selectedVariant.stock_quantity || 0) > 0
                                      ? `В наличии: ${selectedVariant.stock_quantity} шт`
                                      : 'Нет в наличии'
                                    }
                                  </span>
                                </div>
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              if (hasVariants) {
                                const variant = variants.find(v => String(v.id) === String(selectedVariantId));
                                if (variant) {
                                  addProductToOrder(product, variant);
                                } else {
                                  addProductToOrder(product, null);
                                }
                              } else {
                                addProductToOrder(product, null);
                              }
                            }}
                            className="mt-3 w-full px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-lg hover:bg-primary-700 transition"
                          >
                            Добавить в заказ
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {orderItems.length > 0 && (
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="bg-gray-50 px-4 py-3 border-b border-gray-200">
                  <h3 className="font-semibold text-gray-900">Товары в заказе</h3>
                </div>
                <div className="divide-y divide-gray-200">
                  {orderItems.map((item, index) => {
                    const variants = productVariants[item.product.id] || [];
                    const price = item.finalPrice || item.product.price || 0;
                    return (
                      <div key={index} className="p-4 sm:p-6">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-gray-900 break-words">{item.product.name}</div>
                            <div className="text-sm text-gray-500 mt-1">
                              Артикул: {item.selectedVariant?.sku || item.product.sku}
                            </div>
                            {item.selectedVariant && (
                              <div className="mt-1 text-sm text-blue-600">
                                {item.selectedVariant.name}: {item.selectedVariant.variant_value}
                              </div>
                            )}
                            {variants.length > 0 && (
                              <div className="mt-2">
                                <select
                                  value={item.selectedVariant?.id || ''}
                                  onChange={(e) => {
                                    const variant = variants.find(v => String(v.id) === String(e.target.value)) || null;
                                    updateVariant(index, variant);
                                  }}
                                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                                >
                                  <option value="">Без модификации</option>
                                  {variants.map(variant => (
                                    <option key={variant.id} value={variant.id}>
                                      {variant.name}: {variant.variant_value} {variant.price_adjustment > 0 ? `(+${currency.format(variant.price_adjustment)})` : ''}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                            <div className="text-sm text-gray-900 font-medium mt-2">
                              {item.product.is_sold_in_packages && item.product.package_quantity > 0 ? (
                                <>
                                  {Math.floor(item.quantity / item.product.package_quantity)} упак. × {currency.format(price * item.product.package_quantity)}/упак ={' '}
                                  <span className="text-blue-600">{currency.format(price * item.quantity)}</span>
                                </>
                              ) : (
                                <>
                                  {item.quantity} шт × {currency.format(price)}/шт ={' '}
                                  <span className="text-blue-600">{currency.format(price * item.quantity)}</span>
                                </>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(index)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg self-start sm:self-auto"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => updateQuantity(index, -1)}
                            disabled={item.quantity <= item.product.min_quantity}
                            className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <Minus className="w-5 h-5" />
                          </button>
                          <div className="flex flex-col items-center min-w-[100px]">
                            <input
                              type="number"
                              value={item.product.is_sold_in_packages && item.product.package_quantity > 0
                                ? Math.floor(item.quantity / item.product.package_quantity)
                                : item.quantity
                              }
                              onChange={(e) => setQuantityDirectly(index, e.target.value)}
                              onBlur={() => validateAndCorrectQuantity(index)}
                              min="1"
                              className="w-20 px-2 py-1 text-base font-medium text-center border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                            />
                            <div className="text-xs text-gray-500 mt-1">
                              {item.product.is_sold_in_packages && item.product.package_quantity > 0 ? (
                                <>уп. ({item.quantity} шт)</>
                              ) : (
                                <>шт</>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => updateQuantity(index, 1)}
                            className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                          >
                            <Plus className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="bg-gray-50 px-4 py-4 border-t border-gray-200 space-y-3">
                  <div className="flex items-center justify-between text-sm text-gray-700">
                    <span>Сумма товаров:</span>
                    <span className="font-medium">{currency.format(calculateSubtotal())}</span>
                  </div>

                  {customerDiscount > 0 && (
                    <div className="flex items-center justify-between text-sm text-green-600">
                      <span>Скидка лояльности:</span>
                      <span className="font-medium">-{currency.format((calculateSubtotal() * customerDiscount) / 100)}</span>
                    </div>
                  )}

                  {store?.show_extra_expenses && deliveryMethod === 'cargo' && (
                    <div className="pt-2 border-t border-gray-300">
                      <div className="flex items-center gap-2 text-sm text-gray-700">
                        <input
                          type="checkbox"
                          checked={true}
                          disabled
                          className="w-4 h-4 text-blue-600 border-gray-300 rounded"
                        />
                        <span>
                          {store.extra_expenses_name || 'Доп. расходы'} (+{currency.format(Number(store.default_extra_expenses) || 0)})
                          <span className="ml-1 text-xs text-gray-500">(автоматически)</span>
                        </span>
                      </div>
                    </div>
                  )}

                  {(getExtraExpenses() > 0 || getKaspiCommission() > 0) && (
                    <div className="pt-2 border-t border-gray-300 space-y-1 text-xs text-gray-600">
                      {getExtraExpenses() > 0 && (
                        <div className="flex justify-between">
                          <span>+ {store?.extra_expenses_name || 'Доп. расходы'}:</span>
                          <span className="font-medium">{currency.format(getExtraExpenses())}</span>
                        </div>
                      )}
                      {getKaspiCommission() > 0 && (
                        <div className="flex justify-between">
                          <span>+ Комиссия Kaspi ({(() => {
                            const kaspiCommission = typeof store?.kaspi_commission === 'number' 
                              ? store.kaspi_commission 
                              : parseFloat(String(store?.kaspi_commission || 0.95)) || 0.95;
                            return Math.round(kaspiCommission);
                          })()}%):</span>
                          <span className="font-medium">{currency.format(Math.ceil(getKaspiCommission()))}</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-lg font-bold text-gray-900 pt-2 border-t border-gray-300">
                    <span>Итого:</span>
                    <span>{currency.format(calculateTotal())}</span>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-800">{error}</p>
              </div>
            )}

            {stockError && (
              <div className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
                <p className="text-sm text-orange-800 font-medium">{stockError}</p>
              </div>
            )}
          </div>

          <div className="flex gap-3 justify-end mt-6 pt-6 border-t border-gray-200">
            <button
              type="button"
              onClick={handleClose}
              className="px-6 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 font-medium transition"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={loading || orderItems.length === 0}
              className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {loading ? 'Создание...' : 'Создать заказ'}
            </button>
          </div>
        </form>
      </div>

      {showStockModal && currentStockError && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full">
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                  <X className="w-6 h-6 text-red-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">
                    Недостаточно товара на складе!
                  </h2>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowStockModal(false);
                  setCurrentStockError(null);
                }}
                className="text-gray-400 hover:text-gray-600 transition"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6">
              <div className="border border-red-200 bg-red-50 rounded-lg p-4">
                <h3 className="font-semibold text-gray-900">
                  {currentStockError.productName}
                </h3>
                {currentStockError.variantName && (
                  <p className="text-sm text-gray-600 mt-1">
                    Модификация: {currentStockError.variantName}
                  </p>
                )}

                <div className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Доступно:</span>
                    <p className="font-semibold text-green-700">
                      {currentStockError.availableStock} шт
                    </p>
                  </div>
                  {currentStockError.inCart > 0 && (
                    <div className="flex justify-between">
                      <span className="text-gray-600">В корзине:</span>
                      <p className="font-semibold text-blue-700">
                        {currentStockError.inCart} шт
                      </p>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-gray-600">Пытаетесь добавить:</span>
                    <p className="font-semibold text-red-700">
                      {currentStockError.requestedQuantity} шт
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-gray-200 bg-gray-50">
              <button
                onClick={() => {
                  setShowStockModal(false);
                  setCurrentStockError(null);
                }}
                className="w-full bg-primary-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-primary-700 transition"
              >
                Понятно
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
