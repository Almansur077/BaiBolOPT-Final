import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import { useLoyalty } from '../hooks/useLoyalty';
import { useTheme } from '../hooks/useTheme';
import { Product, Category, Brand, Store, CartItem } from '../types';
import ProductDetailModal, { type ProductDetailData } from '../components/ProductDetailModal';
import { calculateWholesalePrice } from '../lib/wholesale';
import { checkStockBeforeAdd } from '../lib/inventory';
import { getPackagingInfo, formatQuantityWithUnits, getMinQuantityText } from '../lib/packaging';
import { optimizeImageUrl } from '../lib/image-optimization';
import { loadPriceAccessList, hasPriceAccess, type PriceAccessPermission } from '../lib/priceAccess';
import { formatCurrency, CurrencyCode } from '../lib/localization';
import {
  ShoppingCart,
  Phone,
  MessageCircle,
  MapPin,
  Search,
  Plus,
  Minus,
  Package,
  Instagram,
  Send,
  ChevronRight,
  ChevronDown,
  Menu,
  X,
  ChevronLeft,
} from 'lucide-react';

const ITEMS_PER_PAGE = 12;

export default function HomePage() {
  const { user, profile } = useAuth();
  const loyalty = useLoyalty();
  const theme = useTheme();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [store, setStore] = useState<Store | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [cart, setCart] = useState<CartItem[]>(() => {
    const savedCart = localStorage.getItem('cart');
    return savedCart ? JSON.parse(savedCart) : [];
  });
  const [loading, setLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedBrand, setSelectedBrand] = useState<string>('');
  const [brandSearchQuery, setBrandSearchQuery] = useState('');
  const [brandDropdownOpen, setBrandDropdownOpen] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [cartMinimized, setCartMinimized] = useState(false);
  const [priceAccessList, setPriceAccessList] = useState<PriceAccessPermission[]>([]);
  const prefetchedDetailRef = useRef<{ productId: string; data: ProductDetailData } | null>(null);

  useEffect(() => {
    loadInitialData();
  }, [user, profile]);

  useEffect(() => {
    // API требует JWT — загружаем список только для авторизованных пользователей.
    // Для гостей hasPriceAccess вернёт false при пустом priceAccessList.
    if (store?.id && store?.restricted_price_access_enabled && profile) {
      loadPriceAccessList(store.id).then(setPriceAccessList);
    } else {
      setPriceAccessList([]);
    }
  }, [store, profile]);

  // Очистка корзины при отсутствии доступа к ценам
  useEffect(() => {
    if (store && store.restricted_price_access_enabled && cart.length > 0) {
      const canSeePrice = hasPriceAccess(store, profile, priceAccessList);
      if (!canSeePrice) {
        // Очищаем корзину, если нет доступа к ценам
        setCart([]);
        localStorage.removeItem('cart');
      }
    }
  }, [store, profile, priceAccessList, cart.length]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 500);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (store) {
      loadProducts();
    }
  }, [store, debouncedSearchQuery, selectedCategory, selectedBrand, currentPage]);

  useEffect(() => {
    localStorage.setItem('cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (store?.primary_color) {
      const root = document.documentElement;
      const color = store.primary_color;

      root.style.setProperty('--color-primary', color);

      const hexToRgb = (hex: string) => {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result
          ? `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}`
          : '59, 130, 246';
      };

      const darkenColor = (hex: string) => {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        if (!result) return '#2563eb';

        const r = Math.floor(parseInt(result[1], 16) * 0.8);
        const g = Math.floor(parseInt(result[2], 16) * 0.8);
        const b = Math.floor(parseInt(result[3], 16) * 0.8);

        return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
      };

      root.style.setProperty('--color-primary-rgb', hexToRgb(color));
      root.style.setProperty('--color-primary-dark', darkenColor(color));
    }
  }, [store?.primary_color]);

  useEffect(() => {
    const productId = searchParams.get('product');
    if (!productId) return;

    const productFromList = products.find(p => p.id === productId);
    if (productFromList) {
      setSelectedProduct(productFromList);
      searchParams.delete('product');
      setSearchParams(searchParams);
      return;
    }

    // Товар не на текущей странице — загружаем по ID, чтобы сразу открыть «Детали товара»
    if (!store?.id) return;

    let cancelled = false;
    (async () => {
      try {
        const result = await apiClient
          .from('products')
          .select('*')
          .eq('id', productId)
          .eq('store_id', store.id)
          .eq('is_active', true)
          .maybeSingle()
          .execute();

        if (cancelled || result.error) return;
        const product = result.data;
        if (product) {
          setSelectedProduct(product as Product);
          searchParams.delete('product');
          setSearchParams(searchParams);
        }
      } catch (e) {
        if (!cancelled) console.error('Error loading product by ID:', e);
      }
    })();
    return () => { cancelled = true; };
  }, [searchParams, products, store?.id]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (brandDropdownOpen && !target.closest('.brand-dropdown-container')) {
        setBrandDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [brandDropdownOpen]);

  async function loadInitialData() {
    try {
      const [storeData, categoriesData, brandsData] = await Promise.all([
        apiClient.from('stores').select('*').limit(1).maybeSingle().execute(),
        apiClient.from('categories').select('*').order('sort_order', { ascending: true }).execute(),
        apiClient.from('brands').select('*').order('sort_order', { ascending: true }).execute(),
      ]);

      if (storeData.data) setStore(storeData.data);
      if (categoriesData.data) setCategories(categoriesData.data);
      if (brandsData.data) setBrands(brandsData.data);
    } catch (error) {
      console.error('Error loading initial data:', error);
    } finally {
      setLoading(false);
    }
  }

  async function loadProducts() {
    if (!store) return;

    setProductsLoading(true);
    try {
      const from = (currentPage - 1) * ITEMS_PER_PAGE;
      const to = from + ITEMS_PER_PAGE - 1;

      let query = apiClient
        .from('products')
        .select('*', { count: 'exact' })
        .eq('store_id', store.id)
        .eq('is_active', true)
        .gt('stock_quantity', 0)
        .order('stock_quantity', { ascending: false })
        .order('created_at', { ascending: false })
        .range(from, to);

      if (debouncedSearchQuery.trim()) {
        query = query.or(
          `name.ilike.%${debouncedSearchQuery}%,sku.ilike.%${debouncedSearchQuery}%`
        );
      }

      if (selectedCategory) {
        const selectedCat = categories.find(c => c.id === selectedCategory);
        if (selectedCat) {
          if (selectedCat.parent_id) {
            query = query.eq('category_id', selectedCategory);
          } else {
            const subcatIds = categories
              .filter((cat) => cat.parent_id === selectedCategory)
              .map(sc => sc.id);
            query = query.in('category_id', [selectedCategory, ...subcatIds]);
          }
        }
      }

      if (selectedBrand) {
        query = query.eq('brand_id', selectedBrand);
      }

      const result = await query.execute();
      if (result.error) throw result.error;

      const productsData = result.data || [];
      setProducts(productsData);
      
      // Backend может возвращать count равный количеству на странице, а не общему количеству
      // Поэтому всегда делаем отдельный запрос для точного подсчета
      let countQuery = apiClient
        .from('products')
        .select('id', { count: 'exact' })
        .eq('store_id', store.id)
        .eq('is_active', true)
        .gt('stock_quantity', 0);
      
      if (debouncedSearchQuery.trim()) {
        countQuery = countQuery.or(
          `name.ilike.%${debouncedSearchQuery}%,sku.ilike.%${debouncedSearchQuery}%`
        );
      }
      
      if (selectedCategory) {
        const selectedCat = categories.find(c => c.id === selectedCategory);
        if (selectedCat) {
          if (selectedCat.parent_id) {
            countQuery = countQuery.eq('category_id', selectedCategory);
          } else {
            const subcatIds = categories
              .filter((cat) => cat.parent_id === selectedCategory)
              .map(sc => sc.id);
            countQuery = countQuery.in('category_id', [selectedCategory, ...subcatIds]);
          }
        }
      }

      if (selectedBrand) {
        countQuery = countQuery.eq('brand_id', selectedBrand);
      }
      
      const countResult = await countQuery.execute();
      let finalCount = countResult.count ?? 0;
      
      // Если count все еще 0, но загружена полная страница товаров, используем fallback
      if (finalCount === 0 && productsData.length === ITEMS_PER_PAGE) {
        finalCount = ITEMS_PER_PAGE + 1;
      } else if (finalCount === 0) {
        finalCount = productsData.length;
      }
      
      setTotalCount(finalCount);
    } catch (error) {
      console.error('Error loading products:', error);
    } finally {
      setProductsLoading(false);
    }
  }

  function handleCheckout() {
    // Если это продавец или сотрудник, перенаправить на страницу заказов
    if (profile && ['seller', 'manager'].includes(profile.role)) {
      navigate('/orders', {
        state: {
          shouldOpenCreateModal: true,
          cart: cart
        }
      });
    } else {
      // Для покупателей - обычный процесс оформления
      navigate('/checkout', { state: { cart } });
    }
  }

  async function addToCart(product: Product, quantity: number, selectedVariants?: Record<string, string>, pricePerUnit?: number, variantId?: string) {
    const stockCheck = await checkStockBeforeAdd(product, quantity, cart, variantId);

    if (!stockCheck.canAdd) {
      const variantInfo = selectedVariants ? ` (${Object.values(selectedVariants).join(', ')})` : '';
      alert(
        `Недостаточно товара на складе!\n\n` +
        `Товар: ${product.name}${variantInfo}\n` +
        `Доступно: ${stockCheck.availableStock} шт\n` +
        `В корзине: ${stockCheck.currentInCart} шт\n` +
        `Пытаетесь добавить: ${quantity} шт`
      );
      return;
    }

    const variantKey = selectedVariants ? JSON.stringify(selectedVariants) : '';
    const existingItem = cart.find(
      (item) =>
        item.product.id === product.id &&
        JSON.stringify(item.selectedVariants || {}) === variantKey &&
        item.variantId === variantId
    );

    const currentQuantity = existingItem ? existingItem.quantity : 0;
    const newQuantity = currentQuantity + quantity;

    const basePrice =
      pricePerUnit ??
      (Number(product.price) || 0) * (1 - (Number(product.discount_percent) || 0) / 100);
    const wholesalePricing = calculateWholesalePrice(basePrice, newQuantity, store);

    if (existingItem) {
      setCart(
        cart.map((item) =>
          item.product.id === product.id &&
          JSON.stringify(item.selectedVariants || {}) === variantKey &&
          item.variantId === variantId
            ? { ...item, quantity: newQuantity, basePrice, finalPrice: wholesalePricing.finalPrice }
            : item
        )
      );
    } else {
      setCart([...cart, { product, quantity: newQuantity, selectedVariants, variantId, basePrice, finalPrice: wholesalePricing.finalPrice }]);
    }
  }

  function updateQuantity(productId: string, delta: number) {
    setCart(
      cart
        .map((item) => {
          if (item.product.id === productId) {
            const newQuantity = item.quantity + delta;

            if (newQuantity > item.product.stock_quantity) {
              alert(`Доступно только ${item.product.stock_quantity} шт`);
              return item;
            }

            if (newQuantity > 0) {
              const basePrice = item.basePrice || (item.product.price * (1 - item.product.discount_percent / 100));
              const wholesalePricing = calculateWholesalePrice(basePrice, newQuantity, store);
              return { ...item, quantity: newQuantity, basePrice, finalPrice: wholesalePricing.finalPrice };
            }
            return null;
          }
          return item;
        })
        .filter((item): item is CartItem => item !== null)
    );
  }

  function removeFromCart(productId: string) {
    setCart(cart.filter((item) => item.product.id !== productId));
  }

  function toggleCategory(categoryId: string) {
    const newExpanded = new Set(expandedCategories);
    if (newExpanded.has(categoryId)) {
      newExpanded.delete(categoryId);
    } else {
      newExpanded.add(categoryId);
    }
    setExpandedCategories(newExpanded);
  }

  const parentCategories = categories.filter((cat) => !cat.parent_id);
  const getSubcategories = (parentId: string) =>
    categories.filter((cat) => cat.parent_id === parentId);

  const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE);
  const filteredProducts = products;

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchQuery, selectedCategory]);

  function getEffectivePricePerUnit(item: CartItem): number {
    const basePrice =
      (item as { basePrice?: number }).basePrice ??
      (Number(item.product.price) || 0) * (1 - (Number(item.product.discount_percent) || 0) / 100);
    const wholesale = calculateWholesalePrice(basePrice, item.quantity, store);
    return wholesale.finalPrice;
  }

  const cartTotal = cart.reduce(
    (sum, item) => sum + getEffectivePricePerUnit(item) * item.quantity,
    0
  );
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600 font-medium">Загружаем товары</p>
        </div>
      </div>
    );
  }

  // Получаем уникальные brand_id из загруженных товаров
  const availableBrandIds = new Set(
    products
      .filter(p => p.is_active && p.stock_quantity > 0 && p.brand_id)
      .map(p => p.brand_id)
      .filter((id): id is string => id !== null)
  );

  // Фильтруем бренды - показываем только те, у которых есть активные товары
  const availableBrands = brands.filter(brand => availableBrandIds.has(brand.id));

  const CategorySidebar = () => (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold text-gray-900">Категории</h3>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1 hover:bg-gray-100 rounded"
          aria-label="Закрыть меню категорий"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <button
        onClick={() => {
          setSelectedCategory('');
          setSidebarOpen(false);
        }}
        className={`w-full text-left px-3 py-2 rounded-lg transition mb-2 ${
          selectedCategory === ''
            ? 'bg-blue-50 text-blue-700 font-medium'
            : 'hover:bg-gray-50 text-gray-700'
        }`}
      >
        Все товары
      </button>

      <div className="space-y-1">
        {parentCategories.map((parent) => {
          const subcats = getSubcategories(parent.id);
          const isExpanded = expandedCategories.has(parent.id);
          const isSelected = selectedCategory === parent.id;

          return (
            <div key={parent.id}>
              <div className="flex items-center gap-1">
                {subcats.length > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleCategory(parent.id)}
                    className="p-1 hover:bg-gray-100 rounded"
                    aria-label={isExpanded ? 'Свернуть категорию' : 'Развернуть категорию'}
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-gray-500" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-gray-500" />
                    )}
                  </button>
                )}
                <button
                  onClick={() => {
                    setSelectedCategory(parent.id);
                    setSidebarOpen(false);
                  }}
                  className={`flex-1 text-left px-3 py-2 rounded-lg transition ${
                    isSelected
                      ? 'bg-blue-50 text-blue-700 font-medium'
                      : 'hover:bg-gray-50 text-gray-700'
                  } ${subcats.length === 0 ? 'ml-6' : ''}`}
                >
                  {parent.name}
                </button>
              </div>

              {isExpanded && subcats.length > 0 && (
                <div className="ml-8 mt-1 space-y-1">
                  {subcats.map((subcat) => (
                    <button
                      key={subcat.id}
                      onClick={() => {
                        setSelectedCategory(subcat.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-lg transition text-sm ${
                        selectedCategory === subcat.id
                          ? 'bg-blue-50 text-blue-700 font-medium'
                          : 'hover:bg-gray-50 text-gray-600'
                      }`}
                    >
                      {subcat.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Brand Filter */}
      <div className="mt-6 pt-6 border-t border-gray-200">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-gray-900">Бренд</h3>
        </div>
        
        <div className="relative brand-dropdown-container">
          <button
            onClick={() => {
              setBrandDropdownOpen(!brandDropdownOpen);
              setBrandSearchQuery('');
            }}
            className={`w-full text-left px-3 py-2 rounded-lg transition border ${
              selectedBrand
                ? 'bg-blue-50 text-blue-700 font-medium border-blue-300'
                : 'bg-white border-gray-300 hover:bg-gray-50 text-gray-700'
            } flex items-center justify-between`}
          >
            <span className="truncate">
              {selectedBrand
                ? availableBrands.find(b => b.id === selectedBrand)?.name || brands.find(b => b.id === selectedBrand)?.name || 'Выбран бренд'
                : 'Все бренды'}
            </span>
            <ChevronDown className={`w-4 h-4 flex-shrink-0 transition-transform ${brandDropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          {brandDropdownOpen && (
            <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-hidden">
              <div className="p-2 border-b border-gray-200">
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={brandSearchQuery}
                    onChange={(e) => setBrandSearchQuery(e.target.value)}
                    placeholder="Поиск бренда..."
                    className="w-full pl-8 pr-2 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              </div>
              <div className="max-h-48 overflow-y-auto">
                <button
                  onClick={() => {
                    setSelectedBrand('');
                    setBrandDropdownOpen(false);
                    setCurrentPage(1);
                  }}
                  className={`w-full text-left px-3 py-2 text-sm transition ${
                    selectedBrand === ''
                      ? 'bg-blue-50 text-blue-700 font-medium'
                      : 'hover:bg-gray-50 text-gray-700'
                  }`}
                >
                  Все бренды
                </button>
                {availableBrands
                  .filter(brand =>
                    brandSearchQuery === '' ||
                    brand.name.toLowerCase().includes(brandSearchQuery.toLowerCase())
                  )
                  .map((brand) => (
                    <button
                      key={brand.id}
                      onClick={() => {
                        setSelectedBrand(brand.id);
                        setBrandDropdownOpen(false);
                        setBrandSearchQuery('');
                        setCurrentPage(1);
                      }}
                      className={`w-full text-left px-3 py-2 text-sm transition ${
                        selectedBrand === brand.id
                          ? 'bg-blue-50 text-blue-700 font-medium'
                          : 'hover:bg-gray-50 text-gray-700'
                      }`}
                    >
                      {brand.name}
                    </button>
                  ))}
                {availableBrands.filter(brand =>
                  brandSearchQuery === '' ||
                  brand.name.toLowerCase().includes(brandSearchQuery.toLowerCase())
                ).length === 0 && (
                  <div className="px-3 py-2 text-sm text-gray-500 text-center">
                    {brandSearchQuery ? 'Бренды не найдены' : 'Нет доступных брендов'}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {selectedBrand && (
          <button
            onClick={() => {
              setSelectedBrand('');
              setCurrentPage(1);
            }}
            className="mt-2 w-full text-sm text-blue-600 hover:text-blue-700 font-medium"
          >
            Сбросить фильтр
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 sm:gap-4 min-w-0">
              {store?.logo_url ? (
                <img
                  src={optimizeImageUrl(store.logo_url, 200)}
                  alt={store.name}
                  className="h-8 w-8 sm:h-12 sm:w-12 object-contain flex-shrink-0"
                  loading="eager"
                  decoding="async"
                />
              ) : (
                <Package className="w-8 h-8 sm:w-12 sm:h-12 text-primary-600 flex-shrink-0" />
              )}
              <div className="min-w-0">
                <h1 className="text-lg sm:text-2xl font-bold text-gray-900 truncate">{store?.name}</h1>
                <p className="text-xs sm:text-sm text-gray-600 hidden sm:block">Оптовая торговля</p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-4 flex-shrink-0">
              {user ? (
                <>
                  {profile && (
                    <span className="text-sm text-gray-600 hidden md:inline">
                      {profile.full_name}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!profile) {
                        navigate('/customer/profile');
                        return;
                      }
                      if (profile.role === 'customer') {
                        navigate('/customer/profile');
                      } else if (profile.role === 'seller' || profile.role === 'manager') {
                        navigate('/dashboard');
                      } else if (profile.role === 'picker') {
                        navigate('/orders');
                      }
                    }}
                    className="hidden md:block px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition font-medium disabled:opacity-50 disabled:cursor-wait"
                  >
                    {profile ? 'Личный кабинет' : 'Загрузка...'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (profile?.is_blocked) {
                        alert('Ваш аккаунт заблокирован. Обратитесь к администратору магазина.');
                        return;
                      }
                      handleCheckout();
                    }}
                    className="relative p-2 sm:p-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition active:bg-blue-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
                    disabled={profile?.is_blocked}
                    aria-label={cartCount > 0 ? `Корзина, ${cartCount} товаров` : 'Корзина'}
                  >
                    <ShoppingCart className="w-5 h-5 sm:w-6 sm:h-6" />
                    {cartCount > 0 && (
                      <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center">
                        {cartCount}
                      </span>
                    )}
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="hidden md:inline-block px-4 py-2 text-gray-700 hover:text-primary-600 transition font-medium"
                  >
                    Вход
                  </Link>
                  <Link
                    to="/register"
                    className="hidden md:inline-block px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition font-medium"
                  >
                    Регистрация
                  </Link>
                  <button
                    type="button"
                    onClick={handleCheckout}
                    className="relative p-2 sm:p-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition active:bg-blue-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
                    aria-label={cartCount > 0 ? `Корзина, ${cartCount} товаров` : 'Корзина'}
                  >
                    <ShoppingCart className="w-5 h-5 sm:w-6 sm:h-6" />
                    {cartCount > 0 && (
                      <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center">
                        {cartCount}
                      </span>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {user ? (
        <div className="md:hidden bg-white border-b border-gray-200 px-4 py-3">
          <button
            onClick={() => {
              if (!profile) {
                navigate('/customer/profile');
                return;
              }
              if (profile.role === 'customer') {
                navigate('/customer/profile');
              } else if (profile.role === 'seller' || profile.role === 'manager') {
                navigate('/dashboard');
              } else if (profile.role === 'picker') {
                navigate('/orders');
              }
            }}
            className="w-full px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition font-medium disabled:opacity-50 disabled:cursor-wait"
          >
            {profile ? 'Личный кабинет' : 'Загрузка...'}
          </button>
        </div>
      ) : (
        <div className="md:hidden bg-white border-b border-gray-200 px-4 py-3">
          <div className="flex gap-2">
            <Link
              to="/login"
              className="flex-1 px-4 py-2 text-center text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition font-medium"
            >
              Вход
            </Link>
            <Link
              to="/register"
              className="flex-1 px-4 py-2 text-center bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition font-medium"
            >
              Регистрация
            </Link>
          </div>
        </div>
      )}

      {store && !user && store.min_order_amount > 0 && (
        <div className="bg-blue-50 border-l-4 border-blue-600">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div className="flex items-center gap-3">
              <div className="flex-shrink-0">
                <svg className="w-6 h-6 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div className="flex-1">
                <p className="text-sm text-blue-900">
                  <span className="font-semibold">Минимальная сумма заказа:</span>{' '}
                  <span className="font-bold">{formatCurrency(store.min_order_amount, (store.currency as CurrencyCode) || 'KZT')}</span>
                </p>
                {(store.wholesale_mid_min_qty > 1 || store.wholesale_large_min_qty > 1) && (
                  <p className="text-xs text-blue-800 mt-1">
                    Оптовые скидки:{' '}
                    {store.wholesale_mid_min_qty > 1 && store.wholesale_mid_discount > 0 && (
                      <span>мелко-оптовая от {store.wholesale_mid_min_qty} шт: <span className="font-bold">-{store.wholesale_mid_discount}%</span></span>
                    )}
                    {store.wholesale_mid_min_qty > 1 && store.wholesale_mid_discount > 0 && store.wholesale_large_min_qty > 1 && store.wholesale_large_discount > 0 && (
                      <span> • </span>
                    )}
                    {store.wholesale_large_min_qty > 1 && store.wholesale_large_discount > 0 && (
                      <span>крупный опт от {store.wholesale_large_min_qty} шт: <span className="font-bold">-{store.wholesale_large_discount}%</span></span>
                    )}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8">
        <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-4 sm:mb-6">Наш каталог</h2>

        <div className="lg:grid lg:grid-cols-4 lg:gap-6">
          <div className="lg:col-span-1 mb-6 lg:mb-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden w-full mb-4 px-4 py-3 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 active:bg-gray-100 transition flex items-center gap-2 justify-center shadow-sm min-h-[44px] font-medium"
            >
              <Menu className="w-5 h-5" />
              Категории
            </button>

            {sidebarOpen && (
              <div className="lg:hidden fixed inset-0 z-50 bg-black bg-opacity-50" onClick={() => setSidebarOpen(false)}>
                <div className="absolute left-0 top-0 bottom-0 w-80 max-w-[85vw] bg-gray-50 p-4 overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
                  <CategorySidebar />
                </div>
              </div>
            )}

            <div className="hidden lg:block">
              <CategorySidebar />
            </div>
          </div>

          <div className="lg:col-span-3">
            <div className="mb-6">
              <div className="relative">
                <Search className="w-5 h-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Поиск товаров..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                />
              </div>
            </div>

            {productsLoading ? (
              <div className="text-center py-12 bg-white rounded-xl">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
                <p className="text-gray-600 font-medium">Загружаем товары...</p>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-xl">
                <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Товары не найдены</h3>
                <p className="text-gray-600">Попробуйте изменить параметры поиска</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 lg:gap-6">
                  {filteredProducts.map((product, index) => {
                  const cartItem = cart.find((item) => item.product.id === product.id);
                  const canSeePrice = hasPriceAccess(store, profile, priceAccessList);
                  const productPrice = product.price || 0;
                  const productDiscount = product.discount_percent || 0;
                  const finalPrice = productPrice * (1 - productDiscount / 100);

                  return (
                    <div
                      key={product.id}
                      onClick={() => setSelectedProduct(product)}
                      onMouseEnter={() => {
                        if (prefetchedDetailRef.current?.productId === product.id) return;
                        apiClient.getProductDetail(product.id).then(({ data }) => {
                          if (data) prefetchedDetailRef.current = { productId: product.id, data };
                        });
                      }}
                      className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 overflow-hidden hover:shadow-md transition flex flex-col cursor-pointer"
                    >
                      <div className="relative h-40 sm:h-48 flex-shrink-0">
                        {product.image_url ? (
                          <img
                            src={optimizeImageUrl(product.image_url, 600)}
                            alt={product.name}
                            className="w-full h-full object-cover"
                            width="600"
                            height="450"
                            loading={index === 0 ? "eager" : "lazy"}
                            decoding="async"
                            fetchpriority={index === 0 ? "high" : "auto"}
                          />
                        ) : (
                          <div className="w-full h-full bg-gray-200 flex items-center justify-center">
                            <Package className="w-16 h-16 text-gray-400" />
                          </div>
                        )}
                        {product.badge ? (
                          <span
                            className={`absolute top-2 right-2 px-2 py-1 text-xs font-bold rounded ${
                              product.badge === 'hit'
                                ? 'bg-red-500 text-white'
                                : product.badge === 'new'
                                ? 'bg-green-500 text-white'
                                : 'bg-yellow-500 text-white'
                            }`}
                          >
                            {product.badge === 'hit' ? 'ХИТ' : product.badge === 'new' ? 'НОВИНКА' : product.badge === 'sale' ? 'АКЦИЯ' : ''}
                          </span>
                        ) : null}
                        {product.stock_quantity === 0 && (
                          <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center">
                            <span className="bg-white text-gray-900 px-4 py-2 rounded-lg font-bold">
                              Нет в наличии
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="p-3 sm:p-4 flex flex-col flex-1">
                        <div className="text-xs sm:text-sm text-gray-500 mb-1">Арт: {product.sku}</div>
                        <h3 className="text-sm sm:text-base font-semibold text-gray-900 mb-2 line-clamp-2">
                          {product.name}
                        </h3>

                        <div className="mb-4 mt-auto">
                          {canSeePrice ? (
                            productDiscount > 0 ? (
                              <div>
                                <div className="text-xs sm:text-sm text-gray-500 line-through">
                                  {formatCurrency(productPrice, (store?.currency as CurrencyCode) || 'KZT')}
                                </div>
                                <div className="text-lg sm:text-xl font-bold text-red-600">
                                  {formatCurrency(finalPrice, (store?.currency as CurrencyCode) || 'KZT')}
                                </div>
                              </div>
                            ) : (
                              <div className="text-lg sm:text-xl font-bold text-gray-900">
                                {formatCurrency(productPrice, (store?.currency as CurrencyCode) || 'KZT')}
                              </div>
                            )
                          ) : (
                            <div className="space-y-2">
                              <div className="text-lg sm:text-xl font-bold text-gray-600">
                                Цена по запросу
                              </div>
                              <a
                                href={store?.whatsapp ? `https://wa.me/${store.whatsapp.replace(/[^0-9]/g, '')}` : store?.phone ? `tel:${store.phone}` : '#'}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-xs sm:text-sm text-blue-600 hover:text-blue-700 font-medium"
                              >
                                <Phone className="w-3 h-3 sm:w-4 sm:h-4" />
                                Запросить доступ
                              </a>
                            </div>
                          )}

                          <div className="space-y-1 mt-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-gray-600">В наличии:</span>
                              <span className={`font-semibold ${product.stock_quantity > 10 ? 'text-green-600' : product.stock_quantity > 0 ? 'text-yellow-600' : 'text-red-600'}`}>
                                {product.stock_quantity} шт
                              </span>
                            </div>

                            <div className="flex items-center justify-between text-xs">
                              <span className="text-gray-600">Мин. заказ:</span>
                              <span className="font-semibold text-gray-900">
                                {getMinQuantityText(product)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (canSeePrice) {
                              setSelectedProduct(product);
                            } else {
                              alert('Для добавления товара в корзину необходим доступ к ценам. Свяжитесь с нами для получения доступа.');
                            }
                          }}
                          disabled={product.stock_quantity === 0 || !canSeePrice}
                          className="w-full py-2.5 sm:py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 active:bg-blue-800 transition disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-sm sm:text-base font-medium min-h-[44px] sm:min-h-0"
                          title={!canSeePrice ? 'Необходим доступ к ценам для добавления в корзину' : undefined}
                        >
                          <ShoppingCart className="w-4 h-4" />
                          {product.stock_quantity === 0 
                            ? 'Нет в наличии' 
                            : !canSeePrice 
                            ? 'Требуется доступ' 
                            : 'Добавить'}
                        </button>
                      </div>
                    </div>
                  );
                  })}
                </div>

                {totalPages > 1 && (
                  <div className="mt-6 sm:mt-8 bg-white p-3 sm:p-4 rounded-xl border border-gray-200">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 active:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition min-h-[44px] min-w-[44px] flex items-center justify-center"
                        aria-label="Предыдущая страница"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <span className="text-xs sm:text-sm text-gray-600 min-w-[100px] sm:min-w-[120px] text-center px-2">
                        Стр. {currentPage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 active:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition min-h-[44px] min-w-[44px] flex items-center justify-center"
                        aria-label="Следующая страница"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                    <div className="text-xs sm:text-sm text-gray-600 text-center mt-3">
                      Показано {((currentPage - 1) * ITEMS_PER_PAGE) + 1} - {Math.min(currentPage * ITEMS_PER_PAGE, totalCount)} из {totalCount}
                    </div>
                  </div>
                )}

              </>
            )}
          </div>
        </div>
      </main>

      {selectedProduct && (
        <ProductDetailModal
          product={selectedProduct}
          store={store}
          prefetched={prefetchedDetailRef.current?.productId === selectedProduct.id ? prefetchedDetailRef.current.data : null}
          onClose={() => {
            prefetchedDetailRef.current = null;
            setSelectedProduct(null);
          }}
          onAddToCart={(product, quantity, selectedVariants, basePrice) => {
            addToCart(product, quantity, selectedVariants, basePrice);
          }}
        />
      )}

      {cart.length > 0 && (
        <div className="hidden sm:block fixed bottom-2 right-2 left-2 sm:bottom-4 sm:right-4 sm:left-auto bg-white rounded-lg sm:rounded-xl shadow-2xl border border-gray-200 sm:max-w-[20rem] sm:w-[20rem] z-50 transition-all duration-300">
          <div className={`flex items-center justify-between ${cartMinimized ? 'p-3' : 'p-4 sm:p-6 pb-3 sm:pb-4'}`}>
            <div className="min-w-0 flex-1">
              <h3 className="text-lg sm:text-xl font-bold text-gray-900 truncate">Корзина</h3>
              {cartMinimized && (
                <p className="text-xs text-gray-500 mt-0.5 truncate">
                  {cart.reduce((s, i) => s + i.quantity, 0)} шт · {loyalty.formatPrice(cartTotal)}
                </p>
              )}
            </div>
            <button
              onClick={() => setCartMinimized(!cartMinimized)}
              className="flex-shrink-0 p-2 hover:bg-gray-100 rounded-lg transition"
              aria-label={cartMinimized ? 'Развернуть корзину' : 'Свернуть корзину'}
            >
              {cartMinimized ? (
                <ChevronLeft className="w-5 h-5 text-gray-600" />
              ) : (
                <ChevronRight className="w-5 h-5 text-gray-600" />
              )}
            </button>
          </div>
          {!cartMinimized && (
            <>
              <div className="space-y-2 sm:space-y-3 max-h-48 sm:max-h-64 overflow-y-auto mb-3 sm:mb-4 px-4 sm:px-4">
                {cart.map((item) => {
                  const effectivePrice = getEffectivePricePerUnit(item);
                  const baseForCompare =
                    (item as { basePrice?: number }).basePrice ??
                    (Number(item.product.price) || 0) * (1 - (Number(item.product.discount_percent) || 0) / 100);
                  const showWholesaleBadge = effectivePrice < baseForCompare;
                  return (
                  <div
                    key={item.product.id}
                    className="flex items-center gap-3 pb-3 border-b border-gray-200"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm sm:text-base text-gray-900 truncate">{item.product.name}</div>
                      {(item as { selectedVariants?: Record<string, string> }).selectedVariants && Object.keys((item as { selectedVariants?: Record<string, string> }).selectedVariants!).length > 0 && (
                        <div className="text-xs text-gray-500">
                          {Object.entries((item as { selectedVariants?: Record<string, string> }).selectedVariants!).map(([key, value]) => (
                            <span key={key}>
                              {key}: {value}
                              {' '}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="text-sm text-gray-600">
                        {formatQuantityWithUnits(item.quantity, item.product)}
                        {' × '}
                        {formatCurrency(effectivePrice, (store?.currency as CurrencyCode) || 'KZT')}
                      </div>
                      {showWholesaleBadge && (
                        <div className="text-xs text-green-600 font-medium">
                          Оптовая цена применена
                        </div>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-gray-900">
                        {formatCurrency(effectivePrice * item.quantity, (store?.currency as CurrencyCode) || 'KZT')}
                      </div>
                      <button
                        onClick={() => removeFromCart(item.product.id)}
                        className="text-sm text-red-600 hover:underline"
                      >
                        Удалить
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between mb-3 sm:mb-4 text-base sm:text-lg font-bold px-4 sm:px-4">
                <span>Итого:</span>
                <span>{loyalty.formatPrice(cartTotal)}</span>
              </div>

              {profile?.role === 'customer' && loyalty.getDiscount() > 0 && (
                <div className="mb-3 mx-4 sm:mx-4 p-2 bg-green-50 border border-green-200 rounded-lg">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-green-700">
                      Скидка {loyalty.getCurrentTier()?.label} ({loyalty.getDiscount()}%)
                    </span>
                    <span className="font-semibold text-green-800">
                      -{loyalty.formatPrice(cartTotal * (loyalty.getDiscount() / 100))}
                    </span>
                  </div>
                </div>
              )}

              {store && store.min_order_amount > 0 && cartTotal < store.min_order_amount && (
                <div className="mb-4 mx-4 sm:mx-4 p-3 bg-yellow-50 border border-yellow-300 rounded-lg">
                  <p className="text-sm text-yellow-800">
                    Минимальная сумма заказа: {loyalty.formatPrice(store.min_order_amount)}
                  </p>
                  <p className="text-xs text-yellow-700 mt-1">
                    Добавьте товаров еще на {loyalty.formatPrice(store.min_order_amount - cartTotal)}
                  </p>
                </div>
              )}

              {(!store || !store.min_order_amount || cartTotal >= store.min_order_amount) && profile?.role !== 'picker' && (
                <div className="px-4 sm:px-4 pb-4 sm:pb-4">
                  <button
                    onClick={handleCheckout}
                    className="block w-full py-3 bg-primary-600 text-white text-center rounded-lg hover:bg-primary-700 active:bg-blue-800 transition font-semibold text-sm sm:text-base min-h-[44px] flex items-center justify-center"
                  >
                    Оформить заказ
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {store && !user && (
        <footer 
          key={`footer-${store.primary_color || theme.primaryColor}`}
          className="footer-gradient text-white py-12"
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="grid md:grid-cols-2 gap-8 items-start">
                <div>
                  <h3 className="text-2xl font-bold mb-4">О нашей компании</h3>
                  <p 
                    className="mb-6"
                    style={{ color: theme.lighten(theme.primaryColor, 0.9) }}
                  >
                    Мы предлагаем качественные товары по оптовым ценам для вашего бизнеса
                  </p>

                  <div className="space-y-3">
                    {(store.city || store.address) && (
                      <div className="flex items-start gap-3">
                        <MapPin className="w-5 h-5 flex-shrink-0 mt-1" />
                        <span style={{ color: theme.lighten(theme.primaryColor, 0.9) }}>
                          {[store.city, store.address].filter(Boolean).join(', ')}
                        </span>
                      </div>
                    )}
                    {store.phone && (
                      <div className="flex items-center gap-3">
                        <Phone className="w-5 h-5 flex-shrink-0" />
                        <a 
                          href={`tel:${store.phone}`} 
                          className="hover:text-white transition"
                          style={{ color: theme.lighten(theme.primaryColor, 0.9) }}
                        >
                          {store.phone}
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="text-xl font-bold mb-4">Мы в социальных сетях</h3>
                  <div className="flex flex-wrap gap-3">
                    {store.whatsapp && (
                      <a
                        href={`https://wa.me/${store.whatsapp.replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center w-12 h-12 bg-green-500 hover:bg-green-600 text-white rounded-full font-semibold transition shadow-lg hover:shadow-xl"
                        title="WhatsApp"
                      >
                        <MessageCircle className="w-6 h-6" />
                      </a>
                    )}
                    {store.telegram && (
                      <a
                        href={`https://t.me/${store.telegram.replace('@', '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center w-12 h-12 text-white rounded-full font-semibold transition shadow-lg hover:shadow-xl"
                        style={{
                          backgroundColor: theme.primaryColor
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = theme.primaryDark;
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = theme.primaryColor;
                        }}
                        title="Telegram"
                      >
                        <Send className="w-6 h-6" />
                      </a>
                    )}
                    {store.instagram && (
                      <a
                        href={store.instagram.startsWith('http') ? store.instagram : `https://instagram.com/${store.instagram.replace('@', '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center w-12 h-12 bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white rounded-full font-semibold transition shadow-lg hover:shadow-xl"
                        title="Instagram"
                      >
                        <Instagram className="w-6 h-6" />
                      </a>
                    )}
                    {store.tiktok && (
                      <a
                        href={store.tiktok.startsWith('http') ? store.tiktok : `https://tiktok.com/@${store.tiktok.replace('@', '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center w-12 h-12 bg-gray-900 hover:bg-gray-800 text-white rounded-full font-semibold transition shadow-lg hover:shadow-xl"
                        title="TikTok"
                      >
                        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"/>
                        </svg>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </footer>
      )}

      <footer className="bg-gray-100 border-t border-gray-200 py-4">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center text-sm text-gray-600">
          <a
            href="https://baibol-opt.kz"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-primary-600 hover:underline transition"
          >
            Платформа автоматизации оптовой торговли — BaiBolOPT
          </a>
        </div>
      </footer>
    </div>
  );
}
