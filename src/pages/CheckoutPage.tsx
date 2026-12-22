import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import PhoneInput from '../components/PhoneInput';
import CitySelect from '../components/CitySelect';
import { ArrowLeft, ShoppingCart, CheckCircle, Truck, Package as PackageIcon, Award, Percent, Eye, EyeOff, Trash2 } from 'lucide-react';
import { findOrCreateCustomer, getCustomerDiscount } from '../lib/customers';
import { useAuth } from '../contexts/AuthContext';
import { sendTelegramNotification, formatOrderNotification } from '../lib/telegram';
import { calculateWholesalePrice } from '../lib/wholesale';
import { validateCartStock, StockError } from '../lib/inventory';
import StockErrorModal from '../components/StockErrorModal';
import { getPackagingInfo, formatQuantityWithUnits } from '../lib/packaging';
import type { CountryCode } from '../components/CitySelect';
import { loadPriceAccessList, hasPriceAccess, type PriceAccessPermission } from '../lib/priceAccess';
import { formatCurrency, CurrencyCode } from '../lib/localization';

type Product = Database['public']['Tables']['products']['Row'];
type Store = Database['public']['Tables']['stores']['Row'];

interface CartItem {
  product: Product;
  quantity: number;
  selectedVariants?: Record<string, string>;
  variantId?: string;
  basePrice?: number;
  finalPrice?: number;
}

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

export default function CheckoutPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const cart = (location.state?.cart as CartItem[]) || [];
  const { user, profile } = useAuth();

  const [store, setStore] = useState<Store | null>(null);
  const [formData, setFormData] = useState({
    customer_name: '',
    customer_password: '',
    customer_phone: '',
    delivery_city: '',
    custom_city: '',
    delivery_method: 'pickup' as 'pickup' | 'cargo',
    payment_method: 'cash' as 'kaspi' | 'cash' | 'transfer' | 'credit',
    notes: '',
    register_customer: false,
  });
  const [loading, setLoading] = useState(false);
  const [orderCreated, setOrderCreated] = useState(false);
  const [orderNumber, setOrderNumber] = useState('');
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [customerDiscount, setCustomerDiscount] = useState(0);
  const [customerStatus, setCustomerStatus] = useState<'STANDARD' | 'SILVER' | 'GOLD'>('STANDARD');
  const [phoneError, setPhoneError] = useState('');
  const [stockErrors, setStockErrors] = useState<StockError[]>([]);
  const [showStockErrorModal, setShowStockErrorModal] = useState(false);
  const [currentCart, setCurrentCart] = useState<CartItem[]>(cart);
  const [showPassword, setShowPassword] = useState(false);
  const [customPaymentMethods, setCustomPaymentMethods] = useState<any[]>([]);
  const [priceAccessList, setPriceAccessList] = useState<PriceAccessPermission[]>([]);

  useEffect(() => {
    // Если это продавец или сотрудник, перенаправить на страницу создания заказа в админке
    if (profile && ['seller', 'manager', 'picker'].includes(profile.role)) {
      navigate('/orders', {
        state: {
          shouldOpenCreateModal: true,
          cart: cart
        }
      });
      return;
    }

    loadStore();

    // Проверка блокировки клиента
    if (profile?.is_blocked) {
      navigate('/customer/profile');
    }
  }, [user, profile]);

  useEffect(() => {
    if (store?.id) {
      loadCustomPaymentMethods(store.id);
    } else {
      setCustomPaymentMethods([]);
    }
  }, [store?.id]);

  useEffect(() => {
    // API требует JWT — загружаем только для авторизованных
    if (store?.id && store?.restricted_price_access_enabled && profile) {
      loadPriceAccessList(store.id).then(setPriceAccessList);
    } else {
      setPriceAccessList([]);
    }
  }, [store, profile]);

  // Проверка доступа к ценам при загрузке страницы
  useEffect(() => {
    if (store && store.restricted_price_access_enabled && currentCart.length > 0) {
      const canSeePrice = hasPriceAccess(store, profile, priceAccessList);
      if (!canSeePrice) {
        // Перенаправляем на главную страницу, если нет доступа
        alert('У вас нет доступа к ценам. Для оформления заказа необходим доступ к ценам.');
        navigate('/');
      }
    }
  }, [store, profile, priceAccessList, currentCart.length, navigate]);

  // Авто-редирект на страницу заказа после успешного оформления
  useEffect(() => {
    if (!orderCreated || !createdOrderId) return;
    const t = setTimeout(() => {
      navigate(`/customer/orders/${createdOrderId}`, { replace: true });
    }, 3000);
    return () => clearTimeout(t);
  }, [orderCreated, createdOrderId, navigate]);

  useEffect(() => {
    if (store && user && profile) {
      loadCustomerInfo();
    }
  }, [store, user, profile]);

  async function loadStore() {
    try {
      const result = await apiClient.from('stores').select('*').limit(1).maybeSingle();
      if (result.data) setStore(result.data);
    } catch (error) {
      console.error('Error loading store:', error);
    }
  }

  async function loadCustomPaymentMethods(storeId: string) {
    try {
      const result = await apiClient
        .from('custom_payment_methods')
        .select('*')
        .eq('store_id', storeId)
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (result.data) {
        setCustomPaymentMethods(result.data);
      }
    } catch (error) {
      console.error('Error loading custom payment methods:', error);
    }
  }

  async function loadCustomerInfo() {
    if (!user || !profile || !store) return;

    try {
      if (profile.role === 'customer') {
        setCustomerStatus(profile.customer_status || 'STANDARD');
        const discount = await getCustomerDiscount(user.id, store.id);
        setCustomerDiscount(discount);

        setFormData(prev => ({
          ...prev,
          customer_name: profile.full_name || '',
          customer_phone: profile.phone || '',
          delivery_city: profile.city || '',
        }));
      }
    } catch (error) {
      console.error('Error loading customer info:', error);
    }
  }

  function handleFixCart(updates: { index: number; newQuantity: number }[]) {
    const updatedCart = [...currentCart];
    const itemsToRemove: number[] = [];

    updates.forEach(update => {
      if (update.newQuantity === 0) {
        itemsToRemove.push(update.index);
      } else {
        updatedCart[update.index].quantity = update.newQuantity;
      }
    });

    const finalCart = updatedCart.filter((_, index) => !itemsToRemove.includes(index));
    setCurrentCart(finalCart);

    localStorage.setItem('cart', JSON.stringify(finalCart));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!store) return;

    // Валидация телефона для незарегистрированных пользователей
    if (!user && !formData.customer_phone.trim()) {
      setPhoneError('Укажите номер телефона клиента, чтобы создать заказ');
      return;
    }

    if (!user && phoneError) {
      setPhoneError('Неверный формат номера телефона. Проверьте и исправьте номер.');
      return;
    }

    // Check minimum order amount
    const totalAmount = currentCart.reduce(
      (sum, item) => sum + (item.finalPrice || item.product.price) * item.quantity,
      0
    );

    if (store.min_order_amount && totalAmount < store.min_order_amount) {
      setPhoneError(`Минимальная сумма заказа: ${formatCurrency(store.min_order_amount, (store.currency as CurrencyCode) || 'KZT')}`);
      return;
    }

    setLoading(true);
    setPhoneError('');

    try {
      const validation = await validateCartStock(currentCart);

      if (!validation.isValid) {
        setStockErrors(validation.errors);
        setShowStockErrorModal(true);
        setLoading(false);
        return;
      }

      // Use existing customer ID if user is logged in
      let customerId = user?.id || null;

      // Register customer if requested
      if (formData.register_customer && formData.customer_phone) {
        // Check if password is provided
        if (!formData.customer_password || formData.customer_password.length < 6) {
          setPhoneError('Пароль должен содержать минимум 6 символов');
          setLoading(false);
          return;
        }

        // Register new user using phone as identifier
        const cleanPhone = formData.customer_phone.replace(/[^0-9+]/g, '');

        try {
          const response = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/auth/signup`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              email: `${cleanPhone}@phone.local`,
              password: formData.customer_password,
              full_name: formData.customer_name,
              phone: cleanPhone,
              role: 'customer',
              store_id: store?.id,
              city: formData.customer_city,
            }),
          });

          if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            const errMsg = String(error?.error ?? error?.message ?? '').toLowerCase();
            if (errMsg.includes('already exists') || errMsg.includes('already registered')) {
              setPhoneError('Пользователь с таким номером уже существует');
            } else {
              setPhoneError(String(error?.error ?? error?.message ?? 'Ошибка регистрации'));
            }
            setLoading(false);
            return;
          }

          const authData = await response.json();
          // Use the auth user ID as customer ID
          customerId = authData.user.id;
        } catch (err: any) {
          const msg = (err?.message || '').toLowerCase();
          setPhoneError(
            msg.includes('already exists') || msg.includes('already registered')
              ? 'Пользователь с таким номером уже существует'
              : (err.message || 'Ошибка регистрации')
          );
          setLoading(false);
          return;
        }

      }

      // Apply customer discount
      const discountAmount = totalAmount * (customerDiscount / 100);
      const discountedTotal = totalAmount - discountAmount;

      const deliveryCity = formData.delivery_city;

      // Extra expenses (automatically added for cargo delivery); ensure number (API may return string)
      const extraExpenses = (store.show_extra_expenses && formData.delivery_method === 'cargo')
        ? (Number(store.default_extra_expenses) || 0)
        : 0;

      const subtotalWithExpenses = discountedTotal + extraExpenses;

      // Calculate payment method commission
      let paymentCommission = 0;
      if (formData.payment_method === 'kaspi') {
        const kaspiCommission = typeof store.kaspi_commission === 'number' ? store.kaspi_commission : parseFloat(String(store.kaspi_commission || 0.95)) || 0.95;
        paymentCommission = subtotalWithExpenses * kaspiCommission / 100;
      } else if (formData.payment_method.startsWith('custom_')) {
        // Check if it's a custom payment method (id from API may be number or string)
        const methodId = formData.payment_method.replace('custom_', '');
        const customMethod = customPaymentMethods.find(m => String(m.id) === String(methodId));
        if (customMethod && customMethod.coefficient) {
          paymentCommission = subtotalWithExpenses * customMethod.coefficient / 100;
        }
      }

      const finalTotal = Math.ceil(subtotalWithExpenses + paymentCommission);

      // Get last order number using public route
      let lastOrder = null;
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/orders/last-number?store_id=${store?.id}`);
        if (response.ok) {
          const result = await response.json();
          lastOrder = result.data;
        }
      } catch (error) {
        console.error('Error fetching last order number:', error);
      }

      let nextNumber = 1;
      if (lastOrder?.order_number && lastOrder.order_number.startsWith('OPT')) {
        const lastNum = parseInt(lastOrder.order_number.replace('OPT', ''));
        if (!isNaN(lastNum)) {
          nextNumber = lastNum + 1;
        }
      }

      const orderNum = `OPT${nextNumber}`;

      // Calculate wholesale discount details
      const wholesaleDiscountDetails = currentCart
        .filter(item => {
          const basePrice = item.basePrice || item.product.price;
          const finalPrice = item.finalPrice || item.product.price;
          return finalPrice < basePrice;
        })
        .map(item => {
          const basePrice = item.basePrice || item.product.price;
          const wholesalePricing = calculateWholesalePrice(basePrice, item.quantity, store);
          return {
            product_name: item.product.name,
            quantity: item.quantity,
            base_price: basePrice,
            discount_percent: wholesalePricing.discount,
            final_price: wholesalePricing.finalPrice,
            savings: (basePrice - wholesalePricing.finalPrice) * item.quantity
          };
        });

      // Payment comment for Kaspi or custom methods
      let paymentComment = null;
      if (paymentCommission > 0) {
        if (formData.payment_method === 'kaspi') {
          paymentComment = formatCurrency(Math.ceil(paymentCommission), (store.currency as CurrencyCode) || 'KZT');
        } else if (formData.payment_method.startsWith('custom_')) {
          const methodId = formData.payment_method.replace('custom_', '');
          const customMethod = customPaymentMethods.find(m => String(m.id) === String(methodId));
          if (customMethod) {
            paymentComment = formatCurrency(Math.ceil(paymentCommission), (store.currency as CurrencyCode) || 'KZT');
          }
        }
      }

      // Extra expenses note
      const extraExpensesNote = extraExpenses > 0 ? (store.extra_expenses_name || 'Доставка') : null;

      // Use profile data for authenticated users
      const customerName = user && profile ? profile.full_name : formData.customer_name;
      const customerPhone = user && profile ? profile.phone : formData.customer_phone;

      // Prepare payment method for API: DB expects payment_method enum + custom_payment_method_id
      let actualPaymentMethod: string = formData.payment_method;
      let customPaymentMethodId: string | null = null;
      if (formData.payment_method.startsWith('custom_')) {
        const methodId = formData.payment_method.replace('custom_', '');
        const customMethod = customPaymentMethods.find(m => String(m.id) === String(methodId));
        if (customMethod) {
          actualPaymentMethod = 'custom';
          customPaymentMethodId = String(methodId);
        } else {
          actualPaymentMethod = 'cash';
        }
      }

      const orderItems = currentCart.map((item) => {
        const price = item.finalPrice || item.product.price;
        const variantsText = item.selectedVariants
          ? Object.entries(item.selectedVariants)
              .map(([key, value]) => `модификация: ${value}`)
              .join(', ')
          : '';

        return {
          product_id: item.product.id,
          product_name: item.product.name + (variantsText ? ` (${variantsText})` : ''),
          product_sku: item.product.sku,
          product_image_url: item.product.image_url,
          price: price,
          cost_price: item.product.cost_price || 0,
          quantity: item.quantity,
          subtotal: price * item.quantity,
          product_variant_id: item.variantId || null,
          variant_name: item.selectedVariants?.variant || null,
        };
      });

      // Use public RPC endpoint for order creation (works for guests)
      const orderResponse = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/rpc/create_order_with_inventory`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          p_store_id: store.id,
          p_order_number: orderNum,
          p_customer_id: customerId,
          p_customer_name: customerName || '',
          p_customer_phone: customerPhone || '',
          p_delivery_city: deliveryCity,
          p_delivery_method: formData.delivery_method,
          p_payment_method: actualPaymentMethod,
          ...(customPaymentMethodId ? { p_custom_payment_method_id: customPaymentMethodId } : {}),
          p_payment_comment: paymentComment,
          p_notes: formData.notes,
          p_subtotal_before_wholesale: totalAmountWithoutWholesale,
          p_wholesale_discount_amount: wholesaleSavings,
          p_wholesale_discount_details: wholesaleDiscountDetails.length > 0 ? wholesaleDiscountDetails : null,
          p_subtotal_before_discount: totalAmount,
          p_customer_status: customerStatus,
          p_loyalty_discount_percent: customerDiscount,
          p_loyalty_discount_amount: discountAmount,
          p_extra_expenses: extraExpenses,
          p_extra_expenses_note: extraExpensesNote,
          p_customer_chose_extra_expenses: extraExpenses > 0,
          p_kaspi_commission_amount: Math.ceil(paymentCommission),
          p_total_amount: finalTotal,
          p_paid_amount: 0,
          p_debt_amount: finalTotal,
          p_items: orderItems,
        }),
      });

      if (!orderResponse.ok) {
        const errorBody = await orderResponse.json().catch(() => ({}));
        const errPayload = errorBody?.error ?? errorBody;
        const errMessage = typeof errPayload === 'string' ? errPayload : (errPayload?.message ?? 'Ошибка создания заказа');
        const code = typeof errPayload === 'object' && errPayload?.code;
        const backendItems = typeof errPayload === 'object' && Array.isArray(errPayload?.items) ? errPayload.items : [];

        if (code === 'insufficient_stock' && backendItems.length > 0) {
          const errors: StockError[] = backendItems.map((it: { product_id: string; product_name: string; variant_id?: string; variant_name?: string; requested_quantity: number; available_quantity: number }) => {
            const cartIndex = currentCart.findIndex(
              c => c.product.id === it.product_id && (c.variantId ?? null) === (it.variant_id ?? null)
            );
            return {
              productId: it.product_id,
              productName: it.product_name,
              variantId: it.variant_id,
              variantName: it.variant_name,
              requestedQuantity: it.requested_quantity,
              availableStock: it.available_quantity,
              cartItemIndex: cartIndex >= 0 ? cartIndex : 0,
            };
          });
          setStockErrors(errors);
          setShowStockErrorModal(true);
          setLoading(false);
          return;
        }

        throw new Error(typeof errMessage === 'string' ? errMessage : 'Ошибка создания заказа');
      }

      const orderData = await orderResponse.json();
      const orderId = String(orderData?.id ?? orderData ?? '');
      const order = { id: orderId, order_number: orderNum };

      // Уведомления о низком остатке / товар закончился отправляются с бэкенда (createOrderPublic)

      const notificationItems = currentCart.map(item => ({
        name: item.product.name,
        quantity: item.quantity,
      }));

      // Уведомление "новый заказ" для магазина и сотрудников отправляется с бэкенда (createOrderPublic),
      // т.к. на чекауте пользователь может быть гостем и не иметь доступа к API telegram_bots.
      if (customerId) {
        sendTelegramNotification({
          storeId: store.id,
          eventType: 'order_created',
          message: formatOrderNotification(
            orderNum,
            customerName,
            finalTotal,
            notificationItems,
            (store.currency as import('../lib/localization').CurrencyCode) || 'KZT'
          ),
          userId: customerId,
        }).catch(err => console.error('Failed to send order_created notification:', err));
      }

      setOrderNumber(orderNum);
      setCreatedOrderId(orderId);
      setOrderCreated(true);

      // Clear cart from localStorage
      localStorage.removeItem('cart');

      if (store.whatsapp) {
        const orderUrl = `${window.location.origin}/orders/${order.id}`;
        const message = `Новый заказ №${orderNum}

Клиент: ${customerName}
Телефон: ${customerPhone}

Посмотреть детали заказа:
${orderUrl}`;

        const whatsappUrl = `https://wa.me/${store.whatsapp.replace(
          /[^0-9]/g,
          ''
        )}?text=${encodeURIComponent(message)}`;

        setTimeout(() => {
          window.open(whatsappUrl, '_blank');
        }, 2000);
      }
    } catch (error) {
      console.error('Error creating order:', error);
      const message = error instanceof Error ? error.message : 'Ошибка при создании заказа';
      alert(message || 'Ошибка при создании заказа');
    } finally {
      setLoading(false);
    }
  }

  const totalAmount = currentCart.reduce(
    (sum, item) => sum + (item.finalPrice || item.product.price) * item.quantity,
    0
  );

  const totalAmountWithoutWholesale = currentCart.reduce(
    (sum, item) => {
      const basePrice = item.basePrice || item.product.price;
      return sum + basePrice * item.quantity;
    },
    0
  );

  const wholesaleSavings = totalAmountWithoutWholesale - totalAmount;

  const discountAmount = totalAmount * (customerDiscount / 100);
  const discountedTotal = totalAmount - discountAmount;

  // Extra expenses (automatically added for cargo delivery); ensure number (API may return string)
  const extraExpenses = (store?.show_extra_expenses && formData.delivery_method === 'cargo')
    ? (Number(store.default_extra_expenses) || 0)
    : 0;

  const subtotalWithExpenses = discountedTotal + extraExpenses;

  // Calculate payment method commission for summary
  let paymentCommission = 0;
  if (formData.payment_method === 'kaspi') {
    const kaspiCommission = typeof store?.kaspi_commission === 'number' ? store.kaspi_commission : parseFloat(String(store?.kaspi_commission || 0.95)) || 0.95;
    paymentCommission = Math.round(subtotalWithExpenses * kaspiCommission / 100);
  } else if (formData.payment_method.startsWith('custom_')) {
    // Check if it's a custom payment method (id from API may be number or string)
    const methodId = formData.payment_method.replace('custom_', '');
    const customMethod = customPaymentMethods.find(m => String(m.id) === String(methodId));
    if (customMethod && customMethod.coefficient) {
      paymentCommission = subtotalWithExpenses * customMethod.coefficient / 100;
    }
  }

  const finalTotal = Math.ceil(subtotalWithExpenses + paymentCommission);

  const isAlmaty = formData.delivery_city === 'Алматы';

  if (currentCart.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="text-center">
          <ShoppingCart className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Корзина пуста</h2>
          <p className="text-gray-600 mb-6">Добавьте товары в корзину для оформления заказа</p>
          <button
            onClick={() => navigate('/')}
            className="px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition"
          >
            Вернуться в каталог
          </button>
        </div>
      </div>
    );
  }

  if (orderCreated) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 text-center">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-10 h-10 text-green-600" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Заказ оформлен!</h2>
          <p className="text-gray-600 mb-6">
            Ваш заказ <span className="font-semibold">№{orderNumber}</span> успешно создан
          </p>
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
            <p className="text-sm text-gray-700">
              Мы свяжемся с вами в ближайшее время для подтверждения заказа
              {store?.whatsapp && ' через WhatsApp'}
            </p>
          </div>
          <div className="flex flex-col gap-3">
            {createdOrderId && (
              <button
                onClick={() => navigate(`/customer/orders/${createdOrderId}`)}
                className="w-full py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center justify-center gap-2"
              >
                <Eye className="w-5 h-5" />
                Перейти к заказу
              </button>
            )}
            <button
              onClick={() => navigate('/')}
              className="w-full py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition"
            >
              Вернуться в каталог
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-6"
        >
          <ArrowLeft className="w-5 h-5" />
          Вернуться к покупкам
        </button>

        <h1 className="text-3xl font-bold text-gray-900 mb-8">Оформление заказа</h1>

        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2">
            <form id="checkout-form" onSubmit={handleSubmit} className="bg-white rounded-xl shadow-sm p-6 space-y-6">
              <div>
                <h2 className="text-xl font-bold text-gray-900 mb-4">Контактные данные</h2>

                <div className="space-y-4">
                  {!user && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Ваше имя *
                        </label>
                        <input
                          type="text"
                          required
                          value={formData.customer_name}
                          onChange={(e) =>
                            setFormData({ ...formData, customer_name: e.target.value })
                          }
                          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                          placeholder="Almansur Baidildanov"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Телефон *
                        </label>
                        <PhoneInput
                          value={formData.customer_phone}
                          onChange={(value, isValid) => {
                            setFormData({ ...formData, customer_phone: value });
                            setPhoneError(isValid ? '' : 'Неверный формат номера');
                          }}
                          required
                          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                        />
                      </div>
                    </>
                  )}

                  {!user && (
                    <div>
                      <div className="flex items-center gap-2 mb-4">
                        <input
                          type="checkbox"
                          id="register"
                          checked={formData.register_customer}
                          onChange={(e) =>
                            setFormData({ ...formData, register_customer: e.target.checked })
                          }
                          className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500"
                        />
                        <label htmlFor="register" className="text-sm text-gray-700">
                          Создать личный кабинет для отслеживания заказов и накопления бонусов
                        </label>
                      </div>

                      {/* Маленький баннер про Telegram уведомления - показывается только если чекбокс не выбран */}
                      {!formData.register_customer && (
                        <div className="mt-4 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-lg shadow-md border border-blue-300 p-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-shrink-0">
                              <span className="text-2xl">📱</span>
                            </div>
                            <div className="flex-1">
                              <p className="text-sm font-semibold text-white">
                                Получайте уведомления о статусах заказа в Telegram
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      {formData.register_customer && (
                        <>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Пароль *
                            </label>
                            <div className="relative">
                              <input
                                type={showPassword ? 'text' : 'password'}
                                required={formData.register_customer}
                                value={formData.customer_password}
                                onChange={(e) => {
                                  const password = e.target.value;
                                  setFormData({ ...formData, customer_password: password });
                                  if (password.length > 0 && password.length < 6) {
                                    setPhoneError('Пароль должен содержать минимум 6 символов');
                                  } else {
                                    setPhoneError('');
                                  }
                                }}
                                className={`w-full px-4 py-3 pr-12 border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none ${
                                  phoneError ? 'border-red-300' : 'border-gray-300'
                                }`}
                                placeholder="Минимум 6 символов"
                                minLength={6}
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 transition"
                                aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                              >
                                {showPassword ? (
                                  <EyeOff className="w-5 h-5" />
                                ) : (
                                  <Eye className="w-5 h-5" />
                                )}
                              </button>
                            </div>
                            <p className="mt-1 text-xs text-gray-500">
                              Минимум 6 символов для безопасности вашего аккаунта
                            </p>
                            {phoneError && (
                              <p className="mt-1 text-sm text-red-600">{phoneError}</p>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <h2 className="text-xl font-bold text-gray-900 mb-4">Доставка</h2>

                <div className="space-y-4">
                  <div>
                    <CitySelect
                      value={formData.delivery_city}
                      onChange={(value) => setFormData({ ...formData, delivery_city: value })}
                      countryCode="KZ"
                      label="Город"
                      placeholder="Выберите город"
                      required
                      disabled={!!user}
                    />
                  </div>

                  {formData.delivery_city && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Способ доставки *
                      </label>
                      <div className="grid grid-cols-2 gap-4">
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, delivery_method: 'pickup' })}
                          className={`p-4 border-2 rounded-lg transition flex flex-col items-center gap-2 ${
                            formData.delivery_method === 'pickup'
                              ? 'border-blue-600 bg-blue-50'
                              : 'border-gray-300 hover:border-gray-400'
                          }`}
                        >
                          <PackageIcon className="w-6 h-6" />
                          <span className="font-medium">Самовывоз</span>
                          {isAlmaty && (
                            <span className="text-xs text-gray-600">Для Алматы</span>
                          )}
                        </button>

                        {!isAlmaty && (
                          <button
                            type="button"
                            onClick={() => setFormData({ ...formData, delivery_method: 'cargo' })}
                            className={`p-4 border-2 rounded-lg transition flex flex-col items-center gap-2 ${
                              formData.delivery_method === 'cargo'
                                ? 'border-blue-600 bg-blue-50'
                                : 'border-gray-300 hover:border-gray-400'
                            }`}
                          >
                            <Truck className="w-6 h-6" />
                            <span className="font-medium">Грузоперевозка</span>
                            <span className="text-xs text-gray-600">Расчет после сборки</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <h2 className="text-xl font-bold text-gray-900 mb-4">Способ оплаты</h2>

                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, payment_method: 'cash' })}
                    className={`p-3 border-2 rounded-lg transition ${
                      formData.payment_method === 'cash'
                        ? 'border-blue-600 bg-blue-50'
                        : 'border-gray-300 hover:border-gray-400'
                    }`}
                  >
                    Наличные
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, payment_method: 'kaspi' })}
                    className={`p-3 border-2 rounded-lg transition ${
                      formData.payment_method === 'kaspi'
                        ? 'border-blue-600 bg-blue-50'
                        : 'border-gray-300 hover:border-gray-400'
                    }`}
                  >
                    Kaspi
                  </button>
                  {customPaymentMethods.map((method) => (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, payment_method: `custom_${method.id}` })}
                      className={`p-3 border-2 rounded-lg transition ${
                        formData.payment_method === `custom_${method.id}`
                          ? 'border-blue-600 bg-blue-50'
                          : 'border-gray-300 hover:border-gray-400'
                      }`}
                    >
                      {method.name}
                      {method.coefficient > 0 && (
                        <span className="block text-xs text-gray-500 mt-1">
                          +{method.coefficient}% комиссия
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>


              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Комментарий к заказу
                </label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={3}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                  placeholder="Дополнительные пожелания к заказу"
                />
              </div>
            </form>
          </div>

          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl shadow-sm p-6 sticky top-4 max-h-[calc(100vh-2rem)] overflow-hidden flex flex-col">
              <h2 className="text-xl font-bold text-gray-900 mb-4 flex-shrink-0">Ваш заказ</h2>

              <div className="space-y-3 mb-4 overflow-y-auto flex-1 scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100">
                {currentCart.map((item, idx) => {
                  const price = item.finalPrice || item.product.price;
                  const basePrice = item.basePrice || item.product.price;
                  const wholesalePricing = calculateWholesalePrice(basePrice, item.quantity, store);
                  const hasWholesaleDiscount = wholesalePricing.discount > 0;

                  return (
                    <div
                      key={`${item.product.id}-${idx}`}
                      className="pb-3 border-b border-gray-200"
                    >
                      <div className="flex justify-between items-start gap-2 text-sm">
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-gray-900">{item.product.name}</div>
                          {item.selectedVariants && Object.keys(item.selectedVariants).length > 0 && (
                            <div className="text-xs text-gray-500 mt-1">
                              {Object.entries(item.selectedVariants).map(([key, value]) => (
                                <span key={key} className="mr-2">
                                  Модификация: {value}
                                </span>
                              ))}
                            </div>
                          )}
                          <div className="text-gray-600 mt-1">
                            {formatQuantityWithUnits(item.quantity, item.product)}
                            {' × '}
                            {formatCurrency(price, (store?.currency as CurrencyCode) || 'KZT')}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className="font-semibold text-gray-900">
                            {formatCurrency(price * item.quantity, (store?.currency as CurrencyCode) || 'KZT')}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleFixCart([{ index: idx, newQuantity: 0 }])}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition"
                            aria-label="Удалить из заказа"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      {hasWholesaleDiscount && (basePrice - wholesalePricing.finalPrice) * item.quantity > 0 && (
                        <div className="text-xs text-primary-600 font-medium mt-2">
                          Оптовая скидка: -{formatCurrency((basePrice - wholesalePricing.finalPrice) * item.quantity, (store?.currency as CurrencyCode) || 'KZT')}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-gray-200 pt-4 space-y-2 flex-shrink-0">
                {wholesaleSavings > 0 && (
                  <div className="flex justify-between text-green-700 font-medium">
                    <span className="flex items-center gap-1">
                      <Percent className="w-4 h-4" />
                      Экономия:
                    </span>
                    <span>-{formatCurrency(wholesaleSavings, (store?.currency as CurrencyCode) || 'KZT')}</span>
                  </div>
                )}

                {customerDiscount > 0 && (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-3 my-2">
                    <div className="flex items-center gap-2 mb-1">
                      <Award className="w-5 h-5 text-green-600" />
                      <span className="font-semibold text-green-900">
                        Скидка {customerStatus === 'GOLD' ? 'Gold' : customerStatus === 'SILVER' ? 'Silver' : 'Standard'}
                      </span>
                    </div>
                    <div className="flex justify-between text-green-700">
                      <span className="flex items-center gap-1">
                        <Percent className="w-4 h-4" />
                        Скидка:
                      </span>
                      <span className="font-semibold">-{formatCurrency(discountAmount, (store?.currency as CurrencyCode) || 'KZT')}</span>
                    </div>
                  </div>
                )}

                {extraExpenses > 0 && (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 -mx-2">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="font-medium text-gray-900 text-sm">
                          {store?.extra_expenses_name || 'Грузчик'}
                        </div>
                        {store?.extra_expenses_description && (
                          <div className="text-xs text-gray-600 mt-1">
                            {store.extra_expenses_description}
                          </div>
                        )}
                      </div>
                      <div className="font-semibold text-gray-900">
                        +{formatCurrency(extraExpenses, (store?.currency as CurrencyCode) || 'KZT')}
                      </div>
                    </div>
                  </div>
                )}

                {paymentCommission > 0 && (
                  <div className="flex justify-between text-orange-700 text-sm">
                    <span>
                      {formData.payment_method === 'kaspi'
                        ? (() => {
                            const kaspiCommission = typeof store?.kaspi_commission === 'number' 
                              ? store.kaspi_commission 
                              : parseFloat(String(store?.kaspi_commission || 0.95)) || 0.95;
                            return `Комиссия Kaspi (${Math.round(kaspiCommission)}%):`;
                          })()
                        : (() => {
                            const methodId = formData.payment_method.replace('custom_', '');
                            const customMethod = customPaymentMethods.find(m => String(m.id) === String(methodId));
                            return customMethod
                              ? `Комиссия ${customMethod.name} (${customMethod.coefficient}%):`
                              : 'Комиссия:';
                          })()
                      }
                    </span>
                    <span>+{formatCurrency(Math.ceil(paymentCommission), (store?.currency as CurrencyCode) || 'KZT')}</span>
                  </div>
                )}

                <div className="flex justify-between text-lg font-bold pt-2 border-t">
                  <span>Итого:</span>
                  <span>{formatCurrency(finalTotal, (store?.currency as CurrencyCode) || 'KZT')}</span>
                </div>

                {store && store.min_order_amount > 0 && totalAmount < store.min_order_amount && (
                  <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-800">
                    Минимальная сумма заказа:{' '}
                    {formatCurrency(store.min_order_amount, (store?.currency as CurrencyCode) || 'KZT')}
                  </div>
                )}
              </div>

              <button
                type="submit"
                form="checkout-form"
                disabled={loading}
                className="w-full mt-4 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50 font-semibold flex-shrink-0"
              >
                {loading ? 'Оформление...' : 'Оформить заказ'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {showStockErrorModal && (
        <StockErrorModal
          errors={stockErrors}
          onClose={() => setShowStockErrorModal(false)}
          onFixCart={handleFixCart}
        />
      )}
    </div>
  );
}
