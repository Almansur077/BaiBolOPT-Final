import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { useStore } from '../contexts/StoreContext';
import { useCurrency } from '../hooks/useCurrency';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/ToastContainer';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { Send, Search, AlertCircle, Loader, Calendar, ChevronLeft, ChevronRight, Package, BarChart3 } from 'lucide-react';
import ProductPublishModal from '../components/ProductPublishModal';
import {
  getChannelSettings,
  publishProductToChannel,
  getPublicationHistory,
  type PublicationWithDetails,
} from '../lib/telegramChannel';

type Product = Database['public']['Tables']['products']['Row'];
type ProductVariant = Database['public']['Tables']['product_variants']['Row'];
type Brand = Database['public']['Tables']['brands']['Row'];

function formatPubDate(lastPub: PublicationWithDetails | undefined): string {
  if (!lastPub) return 'Не публиковалось';
  const dateStr = lastPub.published_at || lastPub.created_at;
  if (!dateStr) return 'Дата неизвестна';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return 'Дата неизвестна';
  return date.toLocaleDateString('ru-KZ');
}

export default function PublicationsPage() {
  const { store } = useStore();
  const currency = useCurrency();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [products, setProducts] = useState<Product[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [publications, setPublications] = useState<PublicationWithDetails[]>([]);
  const [productVariants, setProductVariants] = useState<Map<string, ProductVariant[]>>(new Map());
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'published' | 'updated' | 'unpublished'>('all');
  const [channelConfigured, setChannelConfigured] = useState(false);
  const [channelSettings, setChannelSettings] = useState<{ channel_username?: string | null } | null>(null);
  const [templateSettings, setTemplateSettings] = useState<Record<string, boolean>>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [sortByDate, setSortByDate] = useState<'asc' | 'desc' | null>(null);
  const [bulkPublishing, setBulkPublishing] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const PRODUCTS_PER_PAGE = 20;
  const PUBLISH_DELAY_MS = 1500;
  const isFirstSearchMount = useRef(true);

  const canPublish = profile?.role === 'seller' || profile?.role === 'manager';

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  function isSelected(id: string) {
    return selectedIds.has(id);
  }

  async function loadData() {
    if (!store?.id) return;

    setLoading(true);
    try {
      const [settings, pubHistory, brandsResult] = await Promise.all([
        getChannelSettings(store.id),
        getPublicationHistory(store.id),
        apiClient.from('brands').select('*').eq('store_id', store.id).order('sort_order', { ascending: true }).execute(),
      ]);

      setChannelConfigured(!!settings);
      setChannelSettings(settings);
      setTemplateSettings((settings?.template_settings as Record<string, boolean>) || {});
      setPublications(pubHistory);
      setBrands(brandsResult.data ?? []);

      let productsQuery = apiClient
        .from('products')
        .select('*')
        .eq('store_id', store.id)
        .eq('is_active', true);

      if (searchQuery.trim()) {
        const searchTerm = `%${searchQuery.trim()}%`;
        productsQuery = productsQuery.or(`name.ilike.${searchTerm},sku.ilike.${searchTerm}`);
      }

      const productsResult = await productsQuery.order('name', { ascending: true });
      const allProducts = productsResult.data || [];

      if (allProducts.length > 0) {
        const productIds = allProducts.map((p) => p.id);
        let variantsMap = new Map<string, ProductVariant[]>();

        if (productIds.length > 0) {
          const variantsResult = await apiClient
            .from('product_variants')
            .select('*')
            .in('product_id', productIds)
            .order('name', { ascending: true });
          const allVariants = variantsResult.data || [];

          if (allVariants.length > 0) {
            allVariants.forEach((variant) => {
              const existing = variantsMap.get(variant.product_id) || [];
              variantsMap.set(variant.product_id, [...existing, variant]);
            });
          }
        }

        // Показываем только товары с ненулевым остатком (по товару или по вариантам)
        const productsWithStock = allProducts.filter((p) => {
          const variants = variantsMap.get(p.id) || [];
          const productStock = Number(p.stock_quantity ?? 0);
          const variantsStock = variants.reduce((sum, v) => sum + Number(v.stock_quantity ?? 0), 0);
          // При учёте по вариантам — сумма по вариантам; при отсутствии вариантов — остаток по товару
          const totalStock = p.track_inventory_by_variant
            ? (variants.length > 0 ? variantsStock : productStock)
            : productStock;
          return totalStock > 0;
        });

        setProductVariants(variantsMap);
        setProducts(productsWithStock);
      } else {
        setProducts([]);
      }
    } catch (error) {
      console.error('Error loading data:', error);
      showToast('Ошибка загрузки данных', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (store?.id && profile) {
      loadData();
    } else if (!store?.id && !loading) {
      setLoading(false);
    }
  }, [store?.id, profile]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterMode]);

  useEffect(() => {
    if (isFirstSearchMount.current) {
      isFirstSearchMount.current = false;
      return;
    }
    const timer = setTimeout(() => {
      if (store?.id && profile) {
        setCurrentPage(1);
        loadData();
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  async function handlePublish(productId: string) {
    const product = products.find((p) => p.id === productId);
    if (!product) return;

    setSelectedProduct(product);
    setShowPublishModal(true);
  }

  async function handlePublishConfirm(options: { show_packaging: boolean; show_variants: boolean }) {
    if (!store?.id || !selectedProduct) return;

    try {
      const result = await publishProductToChannel(store.id, selectedProduct.id, options);

      if (result.success) {
        showToast('Товар успешно опубликован!', 'success');
        setShowPublishModal(false);
        setSelectedProduct(null);
        await loadData();
      } else {
        if (result.code === 'CHANNEL_NOT_CONFIGURED') {
          showToast('Настройте канал в настройках', 'error');
        } else {
          showToast(result.error || 'Не удалось опубликовать товар', 'error');
        }
      }
    } catch (error) {
      console.error('Error publishing:', error);
      showToast('Ошибка публикации', 'error');
    }
  }

  async function handleRepublish(product: Product) {
    setSelectedProduct(product);
    setShowPublishModal(true);
  }

  async function handleBulkPublishUpdated() {
    if (!store?.id || !canPublish || !channelConfigured) return;

    const updatedProducts = products.filter((product) => {
      const productPubs = publications.filter((pub) => pub.product_id === product.id);
      if (productPubs.length === 0) return false;
      const lastPub = productPubs[0];
      return product.updated_at > (lastPub.product_updated_at || '');
    });

    if (updatedProducts.length === 0) {
      showToast('Нет товаров для перепубликации', 'info');
      return;
    }

    setBulkPublishing(true);
    let successCount = 0;
    let errorCount = 0;

    for (let i = 0; i < updatedProducts.length; i++) {
      const product = updatedProducts[i];
      const result = await publishProductToChannel(store.id, product.id, {
        show_packaging: templateSettings.show_packaging ?? true,
        show_variants: templateSettings.show_variants ?? true,
      });
      if (result.success) successCount++;
      else errorCount++;
      if (i < updatedProducts.length - 1) await delay(PUBLISH_DELAY_MS);
    }

    setBulkPublishing(false);
    if (successCount > 0) {
      showToast(`Опубликовано: ${successCount}${errorCount > 0 ? `, ошибок: ${errorCount}` : ''}`, successCount === updatedProducts.length ? 'success' : 'info');
      await loadData();
    } else if (errorCount > 0) {
      showToast('Не удалось опубликовать товары', 'error');
    }
  }

  const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  async function handleBulkPublishUnpublished() {
    if (!store?.id || !canPublish || !channelConfigured) return;
    const unpublished = products.filter((p) => !publications.some((pub) => pub.product_id === p.id));
    if (unpublished.length === 0) {
      showToast('Нет неопубликованных товаров', 'info');
      return;
    }
    setBulkPublishing(true);
    let successCount = 0;
    let errorCount = 0;
    for (let i = 0; i < unpublished.length; i++) {
      const product = unpublished[i];
      const result = await publishProductToChannel(store.id, product.id, {
        show_packaging: templateSettings.show_packaging ?? true,
        show_variants: templateSettings.show_variants ?? true,
      });
      if (result.success) successCount++;
      else errorCount++;
      if (i < unpublished.length - 1) await delay(PUBLISH_DELAY_MS);
    }
    setBulkPublishing(false);
    if (successCount > 0) {
      showToast(`Опубликовано: ${successCount}${errorCount > 0 ? `, ошибок: ${errorCount}` : ''}`, successCount === unpublished.length ? 'success' : 'info');
      await loadData();
    } else if (errorCount > 0) {
      showToast('Не удалось опубликовать товары', 'error');
    }
  }

  async function handleBulkPublishSelected() {
    if (!store?.id || !canPublish || !channelConfigured || selectedIds.size === 0) return;
    const toPublish = products.filter((p) => selectedIds.has(String(p.id)));
    if (toPublish.length === 0) {
      showToast('Выберите товары для публикации', 'info');
      return;
    }
    setBulkPublishing(true);
    let successCount = 0;
    let errorCount = 0;
    for (let i = 0; i < toPublish.length; i++) {
      const product = toPublish[i];
      const result = await publishProductToChannel(store.id, product.id, {
        show_packaging: templateSettings.show_packaging ?? true,
        show_variants: templateSettings.show_variants ?? true,
      });
      if (result.success) successCount++;
      else errorCount++;
      if (i < toPublish.length - 1) await delay(PUBLISH_DELAY_MS);
    }
    setBulkPublishing(false);
    clearSelection();
    if (successCount > 0) {
      showToast(`Опубликовано: ${successCount}${errorCount > 0 ? `, ошибок: ${errorCount}` : ''}`, successCount === toPublish.length ? 'success' : 'info');
      await loadData();
    } else if (errorCount > 0) {
      showToast('Не удалось опубликовать товары', 'error');
    }
  }

  const publishedCount = products.filter((p) =>
    publications.some((pub) => pub.product_id === p.id)
  ).length;
  const updatedCount = products.filter((p) => {
    const productPubs = publications.filter((pub) => pub.product_id === p.id);
    if (productPubs.length === 0) return false;
    return p.updated_at > (productPubs[0].product_updated_at || '');
  }).length;
  const unpublishedCount = products.filter(
    (p) => !publications.some((pub) => pub.product_id === p.id)
  ).length;

  const filteredProducts = products
    .filter((product) => {
      if (filterMode === 'all') return true;

      const productPubs = publications.filter((pub) => pub.product_id === product.id);

      if (filterMode === 'published') {
        return productPubs.length > 0;
      }

      if (filterMode === 'updated') {
        if (productPubs.length === 0) return false;
        const lastPub = productPubs[0];
        return product.updated_at > lastPub.product_updated_at!;
      }

      if (filterMode === 'unpublished') {
        return productPubs.length === 0;
      }

      return true;
    })
    .sort((a, b) => {
      if (!sortByDate) return 0;

      const aPubs = publications.filter((pub) => pub.product_id === a.id);
      const bPubs = publications.filter((pub) => pub.product_id === b.id);

      const aDate = aPubs.length > 0 ? (() => {
        const dateStr = aPubs[0].published_at || aPubs[0].created_at;
        if (!dateStr) return 0;
        const date = new Date(dateStr);
        return isNaN(date.getTime()) ? 0 : date.getTime();
      })() : 0;
      const bDate = bPubs.length > 0 ? (() => {
        const dateStr = bPubs[0].published_at || bPubs[0].created_at;
        if (!dateStr) return 0;
        const date = new Date(dateStr);
        return isNaN(date.getTime()) ? 0 : date.getTime();
      })() : 0;

      return sortByDate === 'asc' ? aDate - bDate : bDate - aDate;
    });

  // Применяем пагинацию к отфильтрованным товарам
  const totalFilteredProducts = filteredProducts.length;
  const paginatedProducts = filteredProducts.slice(
    (currentPage - 1) * PRODUCTS_PER_PAGE,
    currentPage * PRODUCTS_PER_PAGE
  );
  const totalPages = Math.ceil(totalFilteredProducts / PRODUCTS_PER_PAGE);

  function selectAllOnPage() {
    const ids = paginatedProducts.map((p) => String(p.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      return next;
    });
  }

  function clearSelectionOnPage() {
    const idsOnPage = new Set(paginatedProducts.map((p) => String(p.id)));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      idsOnPage.forEach((id) => next.delete(id));
      return next;
    });
  }

  return (
    <Layout>
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-0 mb-4 sm:mb-6">
          <div>
            <h1 className="text-xl sm:text-3xl font-bold text-gray-900">Публикации в Telegram</h1>
            <p className="text-sm sm:text-base text-gray-600 mt-1">
              Управление публикациями товаров
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => navigate('/settings')}
              className="px-3 sm:px-4 py-2 text-xs sm:text-sm border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition whitespace-nowrap"
            >
              Настройки канала
            </button>
          </div>
        </div>

        {!loading && products.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-4 sm:mb-6">
            <div className="bg-white rounded-lg border border-gray-200 p-3 sm:p-4 shadow-sm">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <BarChart3 className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-xs text-gray-500">Всего товаров</p>
                  <p className="text-lg sm:text-xl font-bold text-gray-900">{products.length}</p>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-3 sm:p-4 shadow-sm">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-green-100 rounded-lg">
                  <Send className="w-4 h-4 sm:w-5 sm:h-5 text-green-600" />
                </div>
                <div>
                  <p className="text-xs text-gray-500">Опубликовано</p>
                  <p className="text-lg sm:text-xl font-bold text-gray-900">{publishedCount}</p>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-3 sm:p-4 shadow-sm">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-orange-100 rounded-lg">
                  <Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-orange-600" />
                </div>
                <div>
                  <p className="text-xs text-gray-500">Требуют обновления</p>
                  <p className="text-lg sm:text-xl font-bold text-gray-900">{updatedCount}</p>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-3 sm:p-4 shadow-sm">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-gray-100 rounded-lg">
                  <Package className="w-4 h-4 sm:w-5 sm:h-5 text-gray-600" />
                </div>
                <div>
                  <p className="text-xs text-gray-500">Не опубликованные</p>
                  <p className="text-lg sm:text-xl font-bold text-gray-900">{unpublishedCount}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {!channelConfigured && (
          <div className="mb-4 sm:mb-6 p-3 sm:p-4 bg-yellow-50 border border-yellow-200 rounded-lg flex items-start gap-2 sm:gap-3">
            <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm sm:text-base font-medium text-yellow-900">Канал не настроен</h3>
              <p className="text-xs sm:text-sm text-yellow-700 mt-1">
                Настройте Telegram канал в разделе Настройки → Интеграции, чтобы начать публикацию товаров.
              </p>
            </div>
          </div>
        )}

        {!canPublish && (
          <div className="mb-4 sm:mb-6 p-3 sm:p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 sm:gap-3">
            <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm sm:text-base font-medium text-red-900">Недостаточно прав</h3>
              <p className="text-xs sm:text-sm text-red-700 mt-1">
                Только продавец или менеджер могут публиковать товары в канал.
              </p>
            </div>
          </div>
        )}

        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="p-3 sm:p-4 border-b border-gray-200">
            <div className="flex flex-col gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4 sm:w-5 sm:h-5" />
                <input
                  type="text"
                  placeholder="Поиск товаров..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 sm:pl-10 pr-3 sm:pr-4 py-2 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex gap-2 overflow-x-auto pb-1">
                  <button
                    onClick={() => setFilterMode('all')}
                    className={`px-3 sm:px-4 py-2 text-xs sm:text-sm rounded-lg transition whitespace-nowrap ${
                      filterMode === 'all'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    Все
                  </button>
                  <button
                    onClick={() => setFilterMode('published')}
                    className={`px-3 sm:px-4 py-2 text-xs sm:text-sm rounded-lg transition whitespace-nowrap ${
                      filterMode === 'published'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    Опубликованные
                  </button>
                  <button
                    onClick={() => setFilterMode('updated')}
                    className={`px-3 sm:px-4 py-2 text-xs sm:text-sm rounded-lg transition whitespace-nowrap ${
                      filterMode === 'updated'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    Обновлённые
                  </button>
                  <button
                    onClick={() => setFilterMode('unpublished')}
                    className={`px-3 sm:px-4 py-2 text-xs sm:text-sm rounded-lg transition whitespace-nowrap ${
                      filterMode === 'unpublished'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    Не опубликованные
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  {canPublish && channelConfigured && (
                    <>
                      {updatedCount > 0 && (
                        <button
                          onClick={handleBulkPublishUpdated}
                          disabled={bulkPublishing}
                          className="px-3 sm:px-4 py-2 text-xs sm:text-sm bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed transition whitespace-nowrap inline-flex items-center gap-2"
                        >
                          {bulkPublishing ? (
                            <>
                              <Loader className="w-4 h-4 animate-spin" />
                              Публикация...
                            </>
                          ) : (
                            <>
                              <Send className="w-4 h-4" />
                              Обновлённые ({updatedCount})
                            </>
                          )}
                        </button>
                      )}
                      {unpublishedCount > 0 && (
                        <button
                          onClick={handleBulkPublishUnpublished}
                          disabled={bulkPublishing}
                          className="px-3 sm:px-4 py-2 text-xs sm:text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition whitespace-nowrap inline-flex items-center gap-2"
                        >
                          <Send className="w-4 h-4" />
                          Все неопубликованные ({unpublishedCount})
                        </button>
                      )}
                      {selectedIds.size > 0 && (
                        <button
                          onClick={handleBulkPublishSelected}
                          disabled={bulkPublishing}
                          className="px-3 sm:px-4 py-2 text-xs sm:text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition whitespace-nowrap inline-flex items-center gap-2"
                        >
                          <Send className="w-4 h-4" />
                          Выбранные ({selectedIds.size})
                        </button>
                      )}
                      {paginatedProducts.length > 0 && (
                        <button
                          onClick={selectAllOnPage}
                          className="px-3 sm:px-4 py-2 text-xs sm:text-sm border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition whitespace-nowrap"
                        >
                          Выбрать на странице
                        </button>
                      )}
                      {selectedIds.size > 0 && (
                        <button
                          onClick={clearSelection}
                          className="px-3 sm:px-4 py-2 text-xs sm:text-sm border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition whitespace-nowrap"
                        >
                          Снять выбор
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="p-8 sm:p-12 text-center">
              <Loader className="w-6 h-6 sm:w-8 sm:h-8 animate-spin text-blue-600 mx-auto" />
              <p className="text-sm sm:text-base text-gray-600 mt-3 sm:mt-4">Загрузка...</p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="p-8 sm:p-12 text-center">
              <Send className="w-10 h-10 sm:w-12 sm:h-12 text-gray-400 mx-auto mb-3 sm:mb-4" />
              <p className="text-sm sm:text-base text-gray-900 font-medium">
                {products.length === 0
                  ? 'В каталоге нет активных товаров'
                  : 'По заданным фильтрам товары не найдены'}
              </p>
              <p className="text-xs sm:text-sm text-gray-500 mt-1">
                {products.length === 0
                  ? 'Добавьте товары в каталог, чтобы публиковать их в Telegram'
                  : 'Попробуйте изменить поиск или фильтр'}
              </p>
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      {canPublish && channelConfigured && (
                        <th className="px-2 py-3 w-10">
                          <input
                            type="checkbox"
                            checked={paginatedProducts.length > 0 && paginatedProducts.every((p) => selectedIds.has(String(p.id)))}
                            onChange={(e) => (e.target.checked ? selectAllOnPage() : clearSelectionOnPage())}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                        </th>
                      )}
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Товар
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Артикул
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Цена
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Остаток
                      </th>
                      <th
                        className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-pointer hover:bg-gray-100 transition"
                        onClick={() => setSortByDate(sortByDate === 'desc' ? 'asc' : sortByDate === 'asc' ? null : 'desc')}
                      >
                        <div className="flex items-center gap-2">
                          Последняя публикация
                          {sortByDate && (
                            <span className="text-blue-600">
                              {sortByDate === 'desc' ? '↓' : '↑'}
                            </span>
                          )}
                        </div>
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                        Действия
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {paginatedProducts.map((product) => {
                      const productPubs = publications.filter((pub) => pub.product_id === product.id);
                      const lastPub = productPubs[0];
                      const isUpdated = lastPub && product.updated_at > lastPub.product_updated_at!;

                      return (
                        <tr key={product.id} className="hover:bg-gray-50">
                          {canPublish && channelConfigured && (
                            <td className="px-2 py-3">
                              <input
                                type="checkbox"
                                checked={isSelected(String(product.id))}
                                onChange={() => toggleSelect(String(product.id))}
                                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                              />
                            </td>
                          )}
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {product.image_url ? (
                                <img
                                  src={product.image_url}
                                  alt={product.name}
                                  className="w-10 h-10 object-cover rounded"
                                />
                              ) : (
                                <div className="w-10 h-10 bg-gray-100 rounded flex items-center justify-center">
                                  <Package className="w-5 h-5 text-gray-400" />
                                </div>
                              )}
                              <div>
                                <div className="font-medium text-gray-900">{product.name}</div>
                                {isUpdated && (
                                  <span className="inline-block px-2 py-0.5 text-xs bg-orange-100 text-orange-700 rounded mt-1">
                                    Обновлён
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600">{product.sku}</td>
                          <td className="px-4 py-3 text-sm text-gray-900">
                            {currency.format(Number(product.price))}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600">
                            {product.stock_quantity ?? 0} шт
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600">
                            {lastPub ? (
                              <div className="flex items-center gap-2">
                                <Calendar className="w-4 h-4" />
                                {formatPubDate(lastPub)}
                              </div>
                            ) : (
                              <span className="text-gray-400">Не публиковалось</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canPublish && channelConfigured && (
                              <button
                                onClick={() =>
                                  lastPub ? handleRepublish(product) : handlePublish(product.id)
                                }
                                className="inline-flex items-center gap-2 px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
                              >
                                <Send className="w-4 h-4" />
                                {lastPub ? 'Переопубликовать' : 'Опубликовать'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden divide-y divide-gray-200">
                {paginatedProducts.map((product) => {
                  const productPubs = publications.filter((pub) => pub.product_id === product.id);
                  const lastPub = productPubs[0];
                  const isUpdated = lastPub && product.updated_at > lastPub.product_updated_at!;

                  return (
                    <div key={product.id} className="p-3 sm:p-4 hover:bg-gray-50 transition">
                      <div className="flex gap-3">
                        {canPublish && channelConfigured && (
                          <div className="flex-shrink-0 pt-1">
                            <input
                              type="checkbox"
                              checked={isSelected(String(product.id))}
                              onChange={() => toggleSelect(String(product.id))}
                              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                          </div>
                        )}
                        {product.image_url ? (
                          <img
                            src={product.image_url}
                            alt={product.name}
                            className="w-16 h-16 sm:w-20 sm:h-20 object-cover rounded flex-shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-16 sm:w-20 sm:h-20 bg-gray-100 rounded flex items-center justify-center flex-shrink-0">
                            <Package className="w-8 h-8 sm:w-10 sm:h-10 text-gray-400" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div className="flex-1 min-w-0">
                              <h3 className="font-medium text-sm sm:text-base text-gray-900 break-words">
                                {product.name}
                              </h3>
                              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">Арт: {product.sku}</p>
                            </div>
                            {isUpdated && (
                              <span className="inline-block px-2 py-0.5 text-xs bg-orange-100 text-orange-700 rounded flex-shrink-0">
                                Обновлён
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-x-4 gap-y-1 mb-3 text-xs sm:text-sm">
                            <div>
                              <span className="text-gray-500">Цена:</span>
                              <span className="ml-1 font-medium text-gray-900">
                                {currency.format(Number(product.price))}
                              </span>
                            </div>
                            <div>
                              <span className="text-gray-500">Остаток:</span>
                              <span className="ml-1 text-gray-900">{product.stock_quantity ?? 0} шт</span>
                            </div>
                          </div>

                          {lastPub ? (
                            <div className="flex items-center gap-1.5 text-xs sm:text-sm text-gray-600 mb-3">
                              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                              <span>Опубликовано: {formatPubDate(lastPub)}</span>
                            </div>
                          ) : (
                            <p className="text-xs sm:text-sm text-gray-400 mb-3">Не публиковалось</p>
                          )}

                          {canPublish && channelConfigured && (
                            <button
                              onClick={() =>
                                lastPub ? handleRepublish(product) : handlePublish(product.id)
                              }
                              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 active:bg-blue-800 transition"
                            >
                              <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                              {lastPub ? 'Переопубликовать' : 'Опубликовать'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {!loading && filteredProducts.length > 0 && (
            <div className="p-3 sm:p-4 border-t border-gray-200">
              <div className="text-xs sm:text-sm text-gray-600 text-center sm:text-left mb-3 sm:mb-0">
                Показано {totalFilteredProducts > 0 ? ((currentPage - 1) * PRODUCTS_PER_PAGE) + 1 : 0} - {Math.min(currentPage * PRODUCTS_PER_PAGE, totalFilteredProducts)} из {totalFilteredProducts}
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-2 mt-3 sm:mt-0">
                <button
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  className="px-2 sm:px-3 py-1.5 text-xs sm:text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span className="hidden sm:inline">Назад</span>
                </button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter(page => {
                      if (totalPages <= 5) return true;
                      if (page === 1 || page === totalPages) return true;
                      if (page >= currentPage - 1 && page <= currentPage + 1) return true;
                      return false;
                    })
                    .map((page, idx, arr) => {
                      const showEllipsis = idx > 0 && page - arr[idx - 1] > 1;
                      return (
                        <React.Fragment key={`page-${page}`}>
                          {showEllipsis && (
                            <span key={`ellipsis-${page}`} className="px-1 sm:px-2 text-gray-500 text-xs sm:text-sm">...</span>
                          )}
                          <button
                            onClick={() => setCurrentPage(page)}
                            className={`px-2 sm:px-3 py-1.5 text-xs sm:text-sm rounded-lg ${
                              currentPage === page
                                ? 'bg-blue-600 text-white'
                                : 'border border-gray-300 hover:bg-gray-50'
                            }`}
                          >
                            {page}
                          </button>
                        </React.Fragment>
                      );
                    })}
                </div>
                <button
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage >= totalPages}
                  className="px-2 sm:px-3 py-1.5 text-xs sm:text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                >
                  <span className="hidden sm:inline">Вперёд</span>
                  <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedProduct && (
        <ProductPublishModal
          product={selectedProduct}
          variants={productVariants.get(selectedProduct.id) || []}
          isOpen={showPublishModal}
          onClose={() => {
            setShowPublishModal(false);
            setSelectedProduct(null);
          }}
          onPublish={handlePublishConfirm}
          templateSettings={templateSettings}
          brandName={selectedProduct.brand_id ? brands.find((b) => b.id === selectedProduct.brand_id)?.name ?? null : null}
        />
      )}
    </Layout>
  );
}
