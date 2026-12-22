import { useState, useEffect } from 'react';
import { X, ShoppingCart, Package, Plus, Minus, Instagram, Tag, Folder, Youtube, Phone, MessageCircle } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { optimizeImageUrl } from '../lib/image-optimization';
import { calculateWholesalePrice, getWholesaleBadge, formatWholesaleDiscount } from '../lib/wholesale';
import { getPackagingInfo } from '../lib/packaging';
import { useAuth } from '../contexts/AuthContext';
import { loadPriceAccessList, hasPriceAccess, type PriceAccessPermission } from '../lib/priceAccess';
import { formatCurrency, CurrencyCode } from '../lib/localization';

type Product = Database['public']['Tables']['products']['Row'];
type ProductVariant = Database['public']['Tables']['product_variants']['Row'];
type ProductImage = Database['public']['Tables']['product_images']['Row'];
type Category = Database['public']['Tables']['categories']['Row'];
type Brand = Database['public']['Tables']['brands']['Row'];

export type ProductDetailData = {
  variants: ProductVariant[];
  images: ProductImage[];
  category: Category | null;
  brand: Brand | null;
};

interface ProductDetailModalProps {
  product: Product;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number, selectedVariants: Record<string, string>, finalPrice: number, variantId?: string) => void;
  store?: Database['public']['Tables']['stores']['Row'] | null;
  /** Prefetched detail data (e.g. from hover); if provided, no API call is made. */
  prefetched?: ProductDetailData | null;
}

export default function ProductDetailModal({ product, onClose, onAddToCart, store, prefetched }: ProductDetailModalProps) {
  const { profile } = useAuth();
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [images, setImages] = useState<ProductImage[]>([]);
  const [selectedImage, setSelectedImage] = useState<string>(product.image_url || '');
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [brand, setBrand] = useState<Brand | null>(null);
  const [priceAccessList, setPriceAccessList] = useState<PriceAccessPermission[]>([]);

  const getInitialQuantity = () => {
    const packInfo = getPackagingInfo(product);
    if (packInfo.packageType === 'unit') {
      return product.min_quantity;
    }
    const minItems = Math.ceil(product.min_quantity / packInfo.unitsPerItem);
    return Math.max(minItems, 1);
  };

  const [quantity, setQuantity] = useState(getInitialQuantity());
  const [detailsLoading, setDetailsLoading] = useState(true);

  function applyDetailData(data: ProductDetailData) {
    setVariants(data.variants || []);
    const imgs = data.images || [];
    setImages(imgs);
    // Всегда показываем основное изображение товара (как на карточке), а не первое из product_images
    if (product.image_url) {
      setSelectedImage(product.image_url);
    } else if (imgs.length > 0) {
      const primary = imgs.find((img: ProductImage) => (img as any).is_primary);
      if (primary) setSelectedImage(primary.image_url);
      else setSelectedImage(imgs[0].image_url);
    }
    setCategory(data.category ?? null);
    setBrand(data.brand ?? null);
  }

  useEffect(() => {
    if (prefetched) {
      applyDetailData(prefetched);
      setDetailsLoading(false);
      return;
    }
    loadProductDetails();
  }, [product.id]);

  useEffect(() => {
    // API требует JWT — загружаем только для авторизованных
    if (store?.id && store?.restricted_price_access_enabled && profile) {
      loadPriceAccessList(store.id).then(setPriceAccessList);
    } else {
      setPriceAccessList([]);
    }
  }, [store, profile]);

  async function loadProductDetails() {
    try {
      const { data, error } = await apiClient.getProductDetail(product.id);
      if (error || !data) {
        setVariants([]);
        setImages([]);
        setCategory(null);
        setBrand(null);
        if (product.image_url) setSelectedImage(product.image_url);
      } else {
        applyDetailData(data);
      }
    } catch (error) {
      console.error('Error loading product details:', error);
      setVariants([]);
      setImages([]);
      setCategory(null);
      setBrand(null);
      if (product.image_url) setSelectedImage(product.image_url);
    } finally {
      setDetailsLoading(false);
    }
  }

  const calculatePriceWithVariant = () => {
    let price = Number(product.price) || 0;
    if (selectedVariantId) {
      const variant = variants.find((v) => v.id === selectedVariantId);
      if (variant) {
        price += Number(variant.price_adjustment) || 0;
      }
    }
    return price;
  };

  const calculateBasePrice = () => {
    const priceWithVariant = calculatePriceWithVariant();
    if (product.discount_percent > 0) {
      return Math.round(priceWithVariant * (1 - product.discount_percent / 100));
    }
    return Math.round(priceWithVariant);
  };

  const calculateFinalPrice = (): { finalPrice: number; wholesalePricing: ReturnType<typeof calculateWholesalePrice> } => {
    const priceWithVariant = calculatePriceWithVariant();
    const packInfo = getPackagingInfo(product);
    const qtyForPrice = quantity > 0 ? quantity : (product.min_quantity || 1);
    // Оптовая скидка считается по штучному количеству
    const totalUnits = packInfo.packageType === 'unit' ? qtyForPrice : qtyForPrice * packInfo.unitsPerItem;
    const wholesalePricing = calculateWholesalePrice(priceWithVariant, totalUnits, store);

    let finalPrice = Math.round(wholesalePricing.finalPrice);
    if (product.discount_percent > 0) {
      finalPrice = Math.round(finalPrice * (1 - product.discount_percent / 100));
    }

    if (finalPrice <= 0) {
      const basePrice = calculatePriceWithVariant();
      finalPrice = product.discount_percent > 0 ? Math.round(basePrice * (1 - product.discount_percent / 100)) : Math.round(basePrice);
    }

    return { finalPrice, wholesalePricing };
  };

  const selectedVariant = selectedVariantId ? variants.find((v) => v.id === selectedVariantId) : null;

  const handleAddToCart = () => {
    if (!canSeePrice) {
      alert('Для добавления товара в корзину необходим доступ к ценам. Свяжитесь с нами для получения доступа.');
      return;
    }
    if (variants.length > 0 && !selectedVariantId) {
      alert('Пожалуйста, выберите модификацию товара');
      return;
    }

    const variantInfo = selectedVariant ? { variant: selectedVariant.name } : {};
    const pricePerUnitAfterDiscount = calculateBasePrice();
    const packInfo = getPackagingInfo(product);
    const totalUnits = packInfo.packageType === 'unit' ? quantity : quantity * packInfo.unitsPerItem;
    onAddToCart(product, totalUnits, variantInfo, pricePerUnitAfterDiscount, selectedVariantId || undefined);
    onClose();
  };

  const getAvailableStock = () => {
    if (Number(product.track_inventory_by_variant) !== 0 && selectedVariant) {
      return selectedVariant.stock_quantity;
    }
    return product.stock_quantity;
  };

  const incrementQuantity = () => {
    const availableStock = getAvailableStock();
    const packInfo = getPackagingInfo(product);

    if (packInfo.packageType === 'unit') {
      if (quantity >= availableStock) {
        alert(`Доступно только ${availableStock} шт`);
        return;
      }
      setQuantity((prev) => prev + 1);
    } else {
      const nextQuantity = quantity + 1;
      const totalUnits = nextQuantity * packInfo.unitsPerItem;
      if (totalUnits > availableStock) {
        const maxItems = Math.floor(availableStock / packInfo.unitsPerItem);
        alert(`Доступно только ${maxItems} ${packInfo.unitLabel} (${maxItems * packInfo.unitsPerItem} шт)`);
        return;
      }
      setQuantity(nextQuantity);
    }
  };

  const decrementQuantity = () => {
    const packInfo = getPackagingInfo(product);

    if (packInfo.packageType === 'unit') {
      setQuantity((prev) => Math.max(product.min_quantity, prev - 1));
    } else {
      const minItems = Math.max(1, Math.ceil(product.min_quantity / packInfo.unitsPerItem));
      if (quantity <= minItems) return;
      setQuantity((prev) => prev - 1);
    }
  };

  const handleQuantityChange = (value: string) => {
    if (value === '') {
      setQuantity(0);
      return;
    }
    if (value === '0') {
      setQuantity(0);
      return;
    }

    const numItems = parseInt(value);
    if (isNaN(numItems)) return;

    const packInfo = getPackagingInfo(product);
    const availableStock = getAvailableStock();

    if (packInfo.packageType === 'unit') {
      if (numItems > availableStock) {
        alert(`Доступно только ${availableStock} шт`);
        setQuantity(availableStock);
      } else {
        setQuantity(numItems);
      }
    } else {
      const maxItems = Math.floor(availableStock / packInfo.unitsPerItem);

      if (numItems > maxItems) {
        alert(`Доступно только ${maxItems} ${packInfo.unitLabel}`);
        setQuantity(maxItems);
      } else {
        setQuantity(numItems);
      }
    }
  };

  const handleQuantityBlur = () => {
    const packInfo = getPackagingInfo(product);

    if (packInfo.packageType === 'unit') {
      if (quantity < product.min_quantity) {
        setQuantity(product.min_quantity);
      }
    } else {
      const minItems = Math.max(1, Math.ceil(product.min_quantity / packInfo.unitsPerItem));
      if (quantity < minItems) {
        setQuantity(minItems);
      }
    }
  };

  const effectiveQuantity = quantity > 0 ? quantity : (product.min_quantity || 1);
  const priceResult = effectiveQuantity > 0 ? calculateFinalPrice() : { finalPrice: calculateBasePrice(), wholesalePricing: null as ReturnType<typeof calculateWholesalePrice> | null };
  const finalPrice = priceResult.finalPrice;
  const wholesalePricing = priceResult.wholesalePricing;
  // Галерея: основное изображение (product.image_url) первым, затем остальные из product_images
  const hasMainInImages = product.image_url && images.some((img) => img.image_url === product.image_url);
  const allImagesArray =
    images.length > 0
      ? hasMainInImages
        ? images
        : [{ image_url: product.image_url!, is_primary: true }, ...images]
      : product.image_url
        ? [{ image_url: product.image_url, is_primary: true }]
        : [];

  // Вычисляем доступ к ценам и цены (должно быть перед return)
  const canSeePrice = hasPriceAccess(store, profile, priceAccessList);
  const productPrice = calculatePriceWithVariant();
  const productDiscount = product.discount_percent || 0;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black bg-opacity-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between z-10">
          <h2 className="text-lg sm:text-2xl font-bold text-gray-900">Детали товара</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 sm:p-2 hover:bg-gray-100 rounded-lg transition"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>

        <div className="p-4 sm:p-6">
          <div className="grid md:grid-cols-2 gap-4 sm:gap-8">
            <div>
              <div className="relative bg-gray-100 rounded-xl overflow-hidden mb-4">
                {selectedImage ? (
                  <img
                    src={optimizeImageUrl(selectedImage, 800)}
                    alt={product.name}
                    className="w-full h-48 sm:h-64 md:h-96 object-cover"
                  />
                ) : (
                  <div className="w-full h-48 sm:h-64 md:h-96 flex items-center justify-center">
                    <Package className="w-16 h-16 sm:w-24 sm:h-24 text-gray-400" />
                  </div>
                )}
                {product.badge ? (
                  <span
                    className={`absolute top-2 right-2 sm:top-4 sm:right-4 px-2 py-0.5 sm:px-3 sm:py-1 text-xs sm:text-sm font-bold rounded ${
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
              </div>

              {detailsLoading && images.length === 0 ? (
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2 mb-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="rounded-lg bg-gray-200 h-12 sm:h-16 md:h-20 animate-pulse" />
                  ))}
                </div>
              ) : allImagesArray.length > 0 ? (
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                  {allImagesArray.map((img, idx) => (
                    <button
                      key={idx}
                      onClick={() => setSelectedImage(img.image_url)}
                      className={`rounded-lg overflow-hidden border-2 transition ${
                        selectedImage === img.image_url
                          ? 'border-blue-600'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <img
                        src={optimizeImageUrl(img.image_url, 160)}
                        alt={`${product.name} ${idx + 1}`}
                        className="w-full h-12 sm:h-16 md:h-20 object-cover"
                        loading="lazy"
                      />
                    </button>
                  ))}
                </div>
              ) : null}

              {/* Информация о бренде и категории */}
              {detailsLoading && !brand && !category ? (
                <div className="mt-4 pt-4 border-t border-gray-200 space-y-2">
                  <div className="h-4 bg-gray-200 rounded w-3/4 animate-pulse" />
                  <div className="h-4 bg-gray-200 rounded w-1/2 animate-pulse" />
                </div>
              ) : (brand || category) ? (
                <div className="mt-4 pt-4 border-t border-gray-200 space-y-2">
                  {brand && (
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <Tag className="w-4 h-4 text-gray-400 flex-shrink-0" />
                      <span className="font-medium text-gray-700">Бренд:</span>
                      <span className="text-gray-900">{brand.name}</span>
                    </div>
                  )}
                  {category && (
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <Folder className="w-4 h-4 text-gray-400 flex-shrink-0" />
                      <span className="font-medium text-gray-700">Категория:</span>
                      <span className="text-gray-900">{category.name}</span>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

              <div>
                <div className="mb-3 sm:mb-4">
                  <div className="flex items-center justify-between mb-1 sm:mb-2">
                    <div className="text-xs sm:text-sm text-gray-500">Артикул: {product.sku}</div>
                    {product.instagram_url && (
                      <a
                        href={product.instagram_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex items-center justify-center p-2 text-white rounded-lg transition ${
                          product.social_media_type === 'youtube'
                            ? 'bg-red-600 hover:bg-red-700'
                            : 'bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700'
                        }`}
                        title={product.social_media_type === 'youtube' ? 'Посмотреть на YouTube' : 'Посмотреть в Instagram'}
                      >
                        {product.social_media_type === 'youtube' ? (
                          <Youtube className="w-5 h-5" />
                        ) : (
                          <Instagram className="w-5 h-5" />
                        )}
                      </a>
                    )}
                  </div>
                  <h3 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 mb-2 sm:mb-4">{product.name}</h3>
                  {product.description && (
                    <p className="text-sm sm:text-base text-gray-700 mb-3 sm:mb-6 leading-relaxed">{product.description}</p>
                  )}
                </div>

                <div className="mb-4 sm:mb-6">
                  {canSeePrice ? (
                    productDiscount > 0 ? (
                      <div>
                        <div className="text-sm sm:text-base md:text-lg text-gray-500 line-through">
                          {formatCurrency(productPrice, (store?.currency as CurrencyCode) || 'KZT')}/шт
                        </div>
                        <div className="text-2xl sm:text-3xl md:text-4xl font-bold text-red-600">
                          {formatCurrency(finalPrice, (store?.currency as CurrencyCode) || 'KZT')}/шт
                        </div>
                        {(Number(product.is_sold_in_packages) !== 0 && Number(product.package_quantity) > 0) ? (
                          <div className="text-sm text-blue-600 font-medium mt-1">
                            {formatCurrency(finalPrice * product.package_quantity, (store?.currency as CurrencyCode) || 'KZT')} за упаковку ({product.package_quantity} шт)
                          </div>
                        ) : null}
                        <div className="text-xs sm:text-sm text-green-600 font-medium mt-1">
                          Скидка {productDiscount}%
                        </div>
                        {wholesalePricing && wholesalePricing.discount > 0 && (
                          <div className="text-xs sm:text-sm text-green-700 font-medium mt-0.5">
                            {getWholesaleBadge(wholesalePricing.wholesaleType)}: {formatWholesaleDiscount(wholesalePricing.discount)}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div>
                        <div className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900">
                          {formatCurrency(finalPrice, (store?.currency as CurrencyCode) || 'KZT')}/шт
                        </div>
                        {(Number(product.is_sold_in_packages) !== 0 && Number(product.package_quantity) > 0) ? (
                          <div className="text-sm sm:text-base text-blue-600 font-medium mt-1">
                            {formatCurrency(finalPrice * product.package_quantity, (store?.currency as CurrencyCode) || 'KZT')} за упаковку ({product.package_quantity} шт)
                          </div>
                        ) : null}
                        {wholesalePricing && wholesalePricing.discount > 0 && (
                          <div className="text-xs sm:text-sm text-green-600 font-medium mt-1">
                            {getWholesaleBadge(wholesalePricing.wholesaleType)}: {formatWholesaleDiscount(wholesalePricing.discount)}
                          </div>
                        )}
                      </div>
                    )
                  ) : (
                    <div className="space-y-3">
                      <div className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-600">
                        Цена по запросу
                      </div>
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                        <p className="text-sm text-blue-900 mb-3">
                          Для просмотра цен и добавления товара в корзину необходим доступ к ценам. Свяжитесь с нами для получения доступа.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {store?.phone && (
                            <a
                              href={`tel:${store.phone}`}
                              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Phone className="w-4 h-4" />
                              Позвонить
                            </a>
                          )}
                          {store?.whatsapp && (
                            <a
                              href={`https://wa.me/${store.whatsapp.replace(/[^0-9]/g, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <MessageCircle className="w-4 h-4" />
                              WhatsApp
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>


                {product.has_variants && detailsLoading && variants.length === 0 ? (
                  <div className="mb-4 sm:mb-6">
                    <div className="space-y-2">
                      <div className="h-12 bg-gray-200 rounded-lg animate-pulse" />
                      <div className="h-12 bg-gray-200 rounded-lg animate-pulse" />
                    </div>
                  </div>
                ) : variants.length > 0 ? (
                  <div className="mb-4 sm:mb-6">
                    <div className="space-y-2">
                      {variants.map((variant) => {
                        const availableStock = product.track_inventory_by_variant
                          ? variant.stock_quantity
                          : product.stock_quantity;
                        const isOutOfStock = availableStock === 0;

                        return (
                          <label
                            key={variant.id}
                            className={`flex items-center justify-between p-3 sm:p-4 border-2 rounded-lg cursor-pointer transition ${
                              selectedVariantId === variant.id
                                ? 'border-blue-600 bg-blue-50'
                                : isOutOfStock
                                ? 'border-gray-200 bg-gray-50 cursor-not-allowed opacity-60'
                                : 'border-gray-200 hover:border-gray-300'
                            }`}
                          >
                            <div className="flex items-center gap-3 flex-1">
                              <input
                                type="radio"
                                name="variant"
                                checked={selectedVariantId === variant.id}
                                onChange={() => setSelectedVariantId(variant.id)}
                                disabled={isOutOfStock}
                                className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600"
                              />
                              <div className="flex-1">
                                <div className="font-medium text-gray-900 text-sm sm:text-base">
                                  {variant.name}
                                </div>
                                {Number(product.track_inventory_by_variant) !== 0 ? (
                                  <div className="text-xs text-gray-500 mt-0.5">
                                    {isOutOfStock ? 'Нет в наличии' : `В наличии: ${availableStock} шт`}
                                  </div>
                                ) : null}
                              </div>
                            </div>
                            {canSeePrice && variant.price_adjustment !== 0 ? (
                              <div className="text-sm font-medium text-gray-700">
                                ({variant.price_adjustment > 0 ? '+' : ''}
                                {formatCurrency(variant.price_adjustment, (store?.currency as CurrencyCode) || 'KZT')})
                              </div>
                            ) : null}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {/* Минимальный заказ на синем фоне — в тех же единицах, что и «Количество» (коробками/линиями/упаковками) */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 sm:p-4 mb-4 sm:mb-6">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2 text-sm sm:text-base text-blue-800 font-medium">
                      <Package className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
                      {(() => {
                        const packInfo = getPackagingInfo(product);
                        if (packInfo.packageType === 'unit') {
                          return <>Минимальный заказ: {product.min_quantity} шт</>;
                        }
                        const minItems = Math.max(1, Math.ceil(product.min_quantity / packInfo.unitsPerItem));
                        const getPackageWord = (count: number) => {
                          const d = count % 10;
                          const dd = count % 100;
                          if (dd >= 11 && dd <= 14) return 'упаковок';
                          if (d === 1) return 'упаковка';
                          if (d >= 2 && d <= 4) return 'упаковки';
                          return 'упаковок';
                        };
                        const getLineWord = (count: number) => {
                          const d = count % 10;
                          const dd = count % 100;
                          if (dd >= 11 && dd <= 14) return 'линий';
                          if (d === 1) return 'линия';
                          if (d >= 2 && d <= 4) return 'линии';
                          return 'линий';
                        };
                        const getBoxWord = (count: number) => {
                          const d = count % 10;
                          const dd = count % 100;
                          if (dd >= 11 && dd <= 14) return 'коробок';
                          if (d === 1) return 'коробка';
                          if (d >= 2 && d <= 4) return 'коробки';
                          return 'коробок';
                        };
                        const word =
                          packInfo.packageType === 'box'
                            ? getBoxWord(minItems)
                            : packInfo.packageType === 'line'
                              ? getLineWord(minItems)
                              : getPackageWord(minItems);
                        return <>Минимальный заказ: {minItems} {word}</>;
                      })()}
                    </div>
                    {(() => {
                      const packInfo = getPackagingInfo(product);
                      if (packInfo.infoText) {
                        return <div className="text-xs sm:text-sm text-blue-700 pl-6">{packInfo.infoText}</div>;
                      }
                      return null;
                    })()}
                  </div>
                </div>

                <div className="mb-4 sm:mb-6">
                  <label className="block text-xs sm:text-sm font-semibold text-gray-700 mb-2">
                    {(() => {
                      const packInfo = getPackagingInfo(product);
                      return packInfo.packageType === 'unit' ? 'Количество (шт)' : `Количество (${packInfo.unitLabel})`;
                    })()}
                  </label>
                  <div className="flex items-center gap-3 sm:gap-4">
                    <button
                      onClick={decrementQuantity}
                      className="px-3 sm:px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-lg transition flex-shrink-0 flex items-center justify-center"
                    >
                      <Minus className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={quantity === 0 ? '' : quantity}
                      onChange={(e) => handleQuantityChange(e.target.value)}
                      onBlur={handleQuantityBlur}
                      onKeyPress={(e) => {
                        if (e.key.length === 1 && !/[0-9]/.test(e.key)) {
                          e.preventDefault();
                        }
                      }}
                      min={(() => {
                        const packInfo = getPackagingInfo(product);
                        return packInfo.packageType === 'unit'
                          ? product.min_quantity
                          : Math.max(1, Math.ceil(product.min_quantity / packInfo.unitsPerItem));
                      })()}
                      max={(() => {
                        const packInfo = getPackagingInfo(product);
                        return packInfo.packageType === 'unit'
                          ? getAvailableStock()
                          : Math.floor(getAvailableStock() / packInfo.unitsPerItem);
                      })()}
                      className="flex-1 text-center text-xl sm:text-2xl font-bold border-2 border-gray-300 rounded-lg py-2 focus:border-blue-600 focus:outline-none [appearance:textfield]"
                    />
                    <button
                      onClick={incrementQuantity}
                      disabled={getAvailableStock() > 0 && quantity >= getAvailableStock()}
                      className="px-3 sm:px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0 flex items-center justify-center"
                    >
                      <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                  </div>
                  {Number(product.track_inventory_by_variant) === 0 && getAvailableStock() > 0 ? (
                    <div className="text-sm text-gray-500 mt-2">
                      {(() => {
                        const packInfo = getPackagingInfo(product);
                        if (packInfo.packageType === 'unit') {
                          return <>В наличии: {getAvailableStock()} шт</>;
                        }
                        const maxItems = Math.floor(getAvailableStock() / packInfo.unitsPerItem);
                        const getPackageWord = (count: number) => {
                          const d = count % 10;
                          const dd = count % 100;
                          if (dd >= 11 && dd <= 14) return 'упаковок';
                          if (d === 1) return 'упаковка';
                          if (d >= 2 && d <= 4) return 'упаковки';
                          return 'упаковок';
                        };
                        const getLineWord = (count: number) => {
                          const d = count % 10;
                          const dd = count % 100;
                          if (dd >= 11 && dd <= 14) return 'линий';
                          if (d === 1) return 'линия';
                          if (d >= 2 && d <= 4) return 'линии';
                          return 'линий';
                        };
                        const getBoxWord = (count: number) => {
                          const d = count % 10;
                          const dd = count % 100;
                          if (dd >= 11 && dd <= 14) return 'коробок';
                          if (d === 1) return 'коробка';
                          if (d >= 2 && d <= 4) return 'коробки';
                          return 'коробок';
                        };
                        const word =
                          packInfo.packageType === 'box'
                            ? getBoxWord(maxItems)
                            : packInfo.packageType === 'line'
                              ? getLineWord(maxItems)
                              : getPackageWord(maxItems);
                        return <>В наличии: {maxItems} {word}</>;
                      })()}
                    </div>
                  ) : null}
                </div>

                {canSeePrice && (
                  <div className="bg-gray-50 rounded-xl p-3 sm:p-4 mb-4 sm:mb-6">
                    <div className="flex items-center justify-between text-base sm:text-lg">
                      <span className="text-gray-700 font-medium">Итого:</span>
                      <span className="text-xl sm:text-2xl font-bold text-gray-900">
                        {(() => {
                          const packInfo = getPackagingInfo(product);
                          const totalUnits = packInfo.packageType === 'unit' ? quantity : quantity * packInfo.unitsPerItem;
                          const total = finalPrice * totalUnits;
                          const displayTotal = typeof total === 'number' && !isNaN(total) ? Math.round(total) : 0;
                          const curr = (store?.currency as CurrencyCode) || 'KZT';
                          // Если quantity = 0, показываем цену за минимальное количество
                          if (displayTotal === 0 && quantity === 0) {
                            const minQty = packInfo.packageType === 'unit' ? product.min_quantity : Math.max(1, Math.ceil(product.min_quantity / packInfo.unitsPerItem));
                            const minTotalUnits = packInfo.packageType === 'unit' ? minQty : minQty * packInfo.unitsPerItem;
                            const minTotal = finalPrice * minTotalUnits;
                            const minDisplay = typeof minTotal === 'number' && !isNaN(minTotal) ? Math.round(minTotal) : 0;
                            return formatCurrency(minDisplay, curr);
                          }
                          return formatCurrency(displayTotal, curr);
                        })()}
                      </span>
                    </div>
                  </div>
                )}

                <button
                  onClick={handleAddToCart}
                  disabled={quantity === 0 || product.stock_quantity === 0 || (variants.length > 0 && !selectedVariantId) || !canSeePrice || (product.has_variants && detailsLoading)}
                  className="w-full py-3 sm:py-4 bg-primary-600 text-white rounded-xl hover:bg-primary-700 transition font-bold text-base sm:text-lg flex items-center justify-center gap-2 disabled:bg-gray-300 disabled:cursor-not-allowed"
                  title={!canSeePrice ? 'Необходим доступ к ценам для добавления в корзину' : undefined}
                >
                  <ShoppingCart className="w-5 h-5 sm:w-6 sm:h-6" />
                  {!canSeePrice
                    ? 'Требуется доступ к ценам'
                    : product.stock_quantity === 0
                    ? 'Нет в наличии'
                    : product.has_variants && detailsLoading
                    ? 'Загрузка…'
                    : (variants.length > 0 && !selectedVariantId)
                      ? 'Выберите модификацию'
                      : 'Добавить'
                  }
                </button>
              </div>
            </div>
          </div>
      </div>
    </div>
  );
}
