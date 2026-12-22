import { useEffect, useState } from 'react';
import Layout from '../components/Layout';
import { useStore } from '../contexts/StoreContext';
import { useCurrency } from '../hooks/useCurrency';
import { useAuth } from '../contexts/AuthContext';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { Plus, Edit, Trash2, Search, Package, Folder, FileText, Download, ChevronRight, ChevronDown, Menu, X, Upload, QrCode, ChevronLeft, ArrowUpDown, Filter, Calendar } from 'lucide-react';
import ProductModal from '../components/ProductModal';
import CategoryModal from '../components/CategoryModal';
import BrandModal from '../components/BrandModal';
import ImportProductsModal from '../components/ImportProductsModal';
import ConfirmModal from '../components/ConfirmModal';
import { exportProductsToExcel } from '../lib/export';
import { generatePriceListHTML, openDocumentInNewTab } from '../lib/documents';
import { Product, Category, Brand } from '../types';

const ITEMS_PER_PAGE = 20;

export default function CatalogPage() {
  const { store } = useStore();
  const currency = useCurrency();
  const { profile } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialLoad, setInitialLoad] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('active');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');
  const [badgeFilter, setBadgeFilter] = useState<'all' | 'hit' | 'new' | 'sale'>('all');
  const [priceMin, setPriceMin] = useState<string>('');
  const [priceMax, setPriceMax] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [dateFilterType, setDateFilterType] = useState<'created' | 'updated'>('updated');
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [sortField, setSortField] = useState<'name' | 'price' | 'stock_quantity' | 'updated_at' | 'min_quantity' | 'package_type' | 'is_active'>('updated_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [packageFilter, setPackageFilter] = useState<'all' | 'unit' | 'package' | 'line' | 'box'>('all');
  const [minOrderFilter, setMinOrderFilter] = useState<string>('');
  const [generatingPriceList, setGeneratingPriceList] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showExportConfirmModal, setShowExportConfirmModal] = useState(false);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [pendingDeleteProductId, setPendingDeleteProductId] = useState<string | null>(null);
  const [showBulkDeactivateConfirmModal, setShowBulkDeactivateConfirmModal] = useState(false);
  const [bulkDeactivating, setBulkDeactivating] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [errorModal, setErrorModal] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' });

  useEffect(() => {
    if (store?.id || profile?.role === 'customer') {
      loadCategories();
      loadBrands();
    }
  }, [store?.id, profile?.role]);

  useEffect(() => {
    if (store?.id || profile?.role === 'customer') {
      loadProducts();
    }
  }, [store?.id, profile?.role, searchQuery, selectedCategory, activeFilter, stockFilter, badgeFilter, priceMin, priceMax, dateFrom, dateTo, dateFilterType, currentPage, sortField, sortOrder, packageFilter, minOrderFilter]);

  async function loadCategories() {
    const storeId = store?.id || profile?.store_id;
    if (!storeId) return;

    try {
      const result = await apiClient
        .from('categories')
        .select('*')
        .eq('store_id', storeId)
        .order('sort_order', { ascending: true });

      if (result.data) {
        setCategories(result.data);
      }
    } catch (error) {
      console.error('Error loading categories:', error);
    }
  }

  async function loadBrands() {
    const storeId = store?.id || profile?.store_id;
    if (!storeId) return;

    try {
      const result = await apiClient
        .from('brands')
        .select('*')
        .eq('store_id', storeId)
        .order('sort_order', { ascending: true });

      if (result.data) {
        setBrands(result.data);
      }
    } catch (error) {
      console.error('Error loading brands:', error);
    }
  }

  const formatDate = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const handleQuickDateSelect = (period: 'yesterday' | 'today' | 'week' | 'month') => {
    const today = new Date();
    let fromDate: Date;
    let toDate: Date = new Date(today);

    switch (period) {
      case 'yesterday':
        fromDate = new Date(today);
        fromDate.setDate(today.getDate() - 1);
        toDate = new Date(fromDate);
        break;
      case 'today':
        fromDate = new Date(today);
        break;
      case 'week':
        fromDate = new Date(today);
        fromDate.setDate(today.getDate() - 7);
        break;
      case 'month':
        fromDate = new Date(today);
        fromDate.setMonth(today.getMonth() - 1);
        break;
    }

    setDateFrom(formatDate(fromDate));
    setDateTo(formatDate(toDate));
    setCurrentPage(1);
  };

  async function loadProducts() {
    const storeId = store?.id || profile?.store_id;
    if (!storeId) return;

    if (initialLoad) {
      setLoading(true);
    }
    try {
      const from = (currentPage - 1) * ITEMS_PER_PAGE;
      const to = from + ITEMS_PER_PAGE - 1;

      let query = apiClient
        .from('products')
        .select('id, name, sku, description, price, cost_price, discount_percent, stock_quantity, min_quantity, package_type, package_quantity, line_quantity, box_quantity, is_active, has_variants, badge, image_url, category_id, brand_id, updated_at, created_at', { count: 'exact' })
        .eq('store_id', storeId)
        .order(sortField, { ascending: sortOrder === 'asc' })
        .range(from, to);

      if (searchQuery.trim()) {
        query = query.or(
          `name.ilike.%${searchQuery}%,sku.ilike.%${searchQuery}%`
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

      if (profile?.role === 'customer') {
        query = query.eq('is_active', true);
      } else {
        if (activeFilter === 'active') {
          query = query.eq('is_active', true);
        } else if (activeFilter === 'inactive') {
          query = query.eq('is_active', false);
        }
      }

      if (stockFilter === 'in_stock') {
        query = query.gt('stock_quantity', 10);
      } else if (stockFilter === 'low_stock') {
        query = query.gt('stock_quantity', 0).lte('stock_quantity', 10);
      } else if (stockFilter === 'out_of_stock') {
        query = query.eq('stock_quantity', 0);
      }

      if (badgeFilter !== 'all') {
        query = query.eq('badge', badgeFilter);
      }

      if (priceMin && !isNaN(parseFloat(priceMin))) {
        query = query.gte('price', parseFloat(priceMin));
      }

      if (priceMax && !isNaN(parseFloat(priceMax))) {
        query = query.lte('price', parseFloat(priceMax));
      }

      if (dateFrom) {
        const dateField = dateFilterType === 'created' ? 'created_at' : 'updated_at';
        query = query.gte(dateField, new Date(dateFrom).toISOString());
      }

      if (dateTo) {
        const dateField = dateFilterType === 'created' ? 'created_at' : 'updated_at';
        const endDate = new Date(dateTo);
        endDate.setHours(23, 59, 59, 999);
        query = query.lte(dateField, endDate.toISOString());
      }

      if (packageFilter !== 'all') {
        query = query.eq('package_type', packageFilter);
      }

      if (minOrderFilter && !isNaN(parseInt(minOrderFilter))) {
        query = query.eq('min_quantity', parseInt(minOrderFilter));
      }

      const result = await query;
      if (result.error) throw result.error;
      setProducts(result.data || []);
      setTotalCount(result.count || result.data?.length || 0);
      if (initialLoad) {
        setInitialLoad(false);
      }
    } catch (error) {
      console.error('Error loading products:', error);
    } finally {
      if (initialLoad) {
        setLoading(false);
      }
    }
  }

  async function handleExport() {
    if (!store?.id) return;

    const hasFilters = searchQuery.trim() || selectedCategory || activeFilter !== 'all' ||
                      stockFilter !== 'all' || badgeFilter !== 'all' || priceMin || priceMax ||
                      dateFrom || dateTo || packageFilter !== 'all' || minOrderFilter;

    if (hasFilters) {
      setShowExportConfirmModal(true);
      return;
    }

    await performExport(false);
  }

  async function performExport(exportAll: boolean) {
    if (!store?.id) return;

    try {
      let query = apiClient
        .from('products')
        .select(`
          *,
          category:categories(
            id,
            name,
            parent_id
          ),
          brand:brands(
            id,
            name
          ),
          variants:product_variants(
            id,
            name,
            sku,
            price_adjustment,
            stock_quantity,
            sort_order
          )
        `)
        .eq('store_id', store.id)
        .order('name', { ascending: true });

      if (!exportAll) {
        if (searchQuery.trim()) {
          query = query.or(
            `name.ilike.%${searchQuery}%,sku.ilike.%${searchQuery}%`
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

        if (activeFilter === 'active') {
          query = query.eq('is_active', true);
        } else if (activeFilter === 'inactive') {
          query = query.eq('is_active', false);
        }

        if (stockFilter === 'in_stock') {
          query = query.gt('stock_quantity', 10);
        } else if (stockFilter === 'low_stock') {
          query = query.gt('stock_quantity', 0).lte('stock_quantity', 10);
        } else if (stockFilter === 'out_of_stock') {
          query = query.eq('stock_quantity', 0);
        }

        if (badgeFilter !== 'all') {
          query = query.eq('badge', badgeFilter);
        }

        if (priceMin && !isNaN(parseFloat(priceMin))) {
          query = query.gte('price', parseFloat(priceMin));
        }

        if (priceMax && !isNaN(parseFloat(priceMax))) {
          query = query.lte('price', parseFloat(priceMax));
        }

        if (dateFrom) {
          const dateField = dateFilterType === 'created' ? 'created_at' : 'updated_at';
          query = query.gte(dateField, new Date(dateFrom).toISOString());
        }

        if (dateTo) {
          const dateField = dateFilterType === 'created' ? 'created_at' : 'updated_at';
          const endDate = new Date(dateTo);
          endDate.setHours(23, 59, 59, 999);
          query = query.lte(dateField, endDate.toISOString());
        }
      }

      const result = await query;
      if (result.error) throw result.error;
      const data = result.data || [];

      if (data && data.length > 0) {
        const productsWithFullCategories = data.map((product: any) => {
          const category = product.category_id
            ? categories.find((c: Category) => c.id === product.category_id)
            : product.category;
          const parentCategory =
            category?.parent_id != null
              ? categories.find((c: Category) => c.id === category.parent_id)
              : null;
          const brand = product.brand_id
            ? brands.find((b: Brand) => b.id === product.brand_id)
            : product.brand;
          return {
            ...product,
            category: category
              ? {
                  name: category.name,
                  parent: parentCategory ? { name: parentCategory.name } : null
                }
              : null,
            brand: brand ? { name: brand.name } : null
          };
        });

        await exportProductsToExcel(productsWithFullCategories as any, (store?.currency as import('../lib/localization').CurrencyCode) || 'KZT');
      } else {
        setErrorModal({ isOpen: true, message: 'Нет товаров для экспорта' });
      }
    } catch (error) {
      console.error('Error exporting products:', error);
      setErrorModal({ isOpen: true, message: 'Ошибка при экспорте товаров' });
    }
  }

  function handleDeleteProduct(productId: string) {
    setPendingDeleteProductId(productId);
    setShowDeleteConfirmModal(true);
  }

  async function handleConfirmDelete() {
    setShowDeleteConfirmModal(false);
    if (!pendingDeleteProductId) return;

    try {
      const result = await apiClient
        .from('products')
        .update({ is_active: false })
        .eq('id', pendingDeleteProductId);
      if (result.error) throw result.error;
      setPendingDeleteProductId(null);
      loadProducts();
    } catch (error) {
      console.error('Error deactivating product:', error);
      setErrorModal({ isOpen: true, message: 'Ошибка при деактивации товара' });
    }
  }

  function handleEditProduct(product: Product) {
    setEditingProduct(product);
    setProductModalOpen(true);
  }

  const showBulkSelection = profile?.role !== 'customer';
  const allOnPageSelected = products.length > 0 && products.every((p) => selectedIds.has(p.id));

  function toggleSelectAllOnPage() {
    if (allOnPageSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        products.forEach((p) => next.delete(p.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        products.forEach((p) => next.add(p.id));
        return next;
      });
    }
  }

  function toggleProductSelection(productId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  function handleBulkDeactivateClick() {
    if (selectedIds.size === 0) return;
    setShowBulkDeactivateConfirmModal(true);
  }

  async function handleConfirmBulkDeactivate() {
    setShowBulkDeactivateConfirmModal(false);
    if (selectedIds.size === 0 || !store?.id) return;
    const ids = Array.from(selectedIds);
    setBulkDeactivating(true);
    try {
      const { data, error } = await apiClient.rpc('bulk-deactivate-products', {
        ids,
        store_id: store.id,
      });
      if (error) throw new Error(error.message);
      setSelectedIds(new Set());
      loadProducts();
    } catch (error) {
      console.error('Error bulk deactivating products:', error);
      setErrorModal({ isOpen: true, message: error instanceof Error ? error.message : 'Ошибка при деактивации товаров' });
    } finally {
      setBulkDeactivating(false);
    }
  }

  function clearSelection() {
    setSelectedIds(new Set());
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

  function handleSort(field: typeof sortField) {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  }

  function generateQRCode(product: Product) {
    if (!store?.id) return;

    const productUrl = `${window.location.origin}/?product=${product.id}`;

    const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(productUrl)}`;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>QR код - ${product.name}</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              min-height: 100vh;
              margin: 0;
              padding: 20px;
            }
            .qr-container {
              text-align: center;
              border: 2px solid #000;
              padding: 20px;
              border-radius: 10px;
              background: white;
            }
            .qr-code {
              margin: 20px 0;
            }
            .product-info {
              margin-top: 15px;
            }
            .product-name {
              font-size: 18px;
              font-weight: bold;
              margin: 10px 0;
            }
            .product-sku {
              font-size: 14px;
              color: #666;
              margin: 5px 0;
            }
            .product-price {
              font-size: 24px;
              font-weight: bold;
              color: #2563eb;
              margin: 10px 0;
            }
            @media print {
              body {
                padding: 0;
              }
              .no-print {
                display: none;
              }
            }
          </style>
        </head>
        <body>
          <div class="qr-container">
            <div class="qr-code">
              <img src="${qrCodeUrl}" alt="QR код" />
            </div>
            <div class="product-info">
              <div class="product-name">${product.name}</div>
              <div class="product-sku">Артикул: ${product.sku}</div>
              <div class="product-price">${currency.format(product.price)}</div>
            </div>
          </div>
          <script>
            window.onload = function() {
              setTimeout(function() {
                window.print();
              }, 500);
            }
          </script>
        </body>
        </html>
      `);
      printWindow.document.close();
    }
  }

  const parentCategories = categories.filter((cat) => !cat.parent_id);
  const getSubcategories = (parentId: string) =>
    categories.filter((cat) => cat.parent_id === parentId);

  const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE);

  async function handleDownloadPriceList() {
    if (!store) return;

    setGeneratingPriceList(true);
    try {
      const result = await apiClient
        .from('products')
        .select('*')
        .eq('store_id', store.id)
        .eq('is_active', true)
        .order('name', { ascending: true });
      const allStoreProducts = result.data || [];

      if (!allStoreProducts || allStoreProducts.length === 0) {
        setErrorModal({ isOpen: true, message: 'Нет активных товаров для формирования прайс-листа' });
        setGeneratingPriceList(false);
        return;
      }

      // Функция для получения полного пути категории
      const getCategoryPath = (categoryId: string | null): string => {
        if (!categoryId) return 'Без категории';
        const category = categories.find((c) => c.id === categoryId);
        if (!category) return 'Без категории';
        if (category.parent_id) {
          const parentCategory = categories.find((c) => c.id === category.parent_id);
          return parentCategory ? `${parentCategory.name} > ${category.name}` : category.name;
        }
        return category.name;
      };

      const productsWithVariants = await Promise.all(
        allStoreProducts.map(async (product) => {
          const category = categories.find((c) => c.id === product.category_id);
          const brand = brands.find((b) => b.id === product.brand_id);
          const categoryPath = getCategoryPath(product.category_id);
          const baseProduct = {
            name: product.name,
            sku: product.sku,
            price: product.price,
            discount_percent: product.discount_percent,
            category_name: categoryPath,
            brand_name: brand?.name || null,
            image_url: product.image_url,
            stock_quantity: product.stock_quantity,
            min_quantity: product.min_quantity,
            is_sold_in_packages: product.is_sold_in_packages,
            package_quantity: product.package_quantity,
            package_type: product.package_type,
            line_quantity: product.line_quantity,
            box_quantity: product.box_quantity,
            badge: product.badge,
          };

          if (product.has_variants) {
            const variantsResult = await apiClient
              .from('product_variants')
              .select('*')
              .eq('product_id', product.id)
              .order('sort_order', { ascending: true });
            const variants = variantsResult.data || [];

            if (variants && variants.length > 0) {
              return [
                baseProduct,
                ...variants.map((variant) => ({
                  name: `${product.name} - ${variant.name}`,
                  sku: variant.sku,
                  price: product.price + variant.price_adjustment,
                  discount_percent: product.discount_percent,
                  category_name: categoryPath,
                  brand_name: brand?.name || null,
                  image_url: product.image_url,
                  stock_quantity: product.track_inventory_by_variant 
                    ? (variant.stock_quantity || 0)
                    : product.stock_quantity,
                  min_quantity: product.min_quantity,
                  is_sold_in_packages: product.is_sold_in_packages,
                  package_quantity: product.package_quantity,
                  package_type: product.package_type,
                  line_quantity: product.line_quantity,
                  box_quantity: product.box_quantity,
                  badge: product.badge,
                  isVariant: true,
                })),
              ];
            }
          }

          return [baseProduct];
        })
      );

      const flatProducts = productsWithVariants.flat();
      const siteUrl = typeof window !== 'undefined' ? window.location.origin : '';
      const html = generatePriceListHTML(flatProducts, store, { siteUrl });
      openDocumentInNewTab(html);
    } catch (error) {
      console.error('Error generating price list:', error);
      setErrorModal({ isOpen: true, message: 'Ошибка при формировании прайс-листа' });
    } finally {
      setGeneratingPriceList(false);
    }
  }

  if (loading && products.length === 0) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </Layout>
    );
  }

  const CategorySidebar = () => (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-3">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold text-gray-900 flex items-center gap-2 text-sm">
          <Folder className="w-4 h-4 text-blue-600" />
          Категории
        </h3>
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1 hover:bg-gray-100 rounded"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <button
        onClick={() => {
          setSelectedCategory('');
          setCurrentPage(1);
          setSidebarOpen(false);
        }}
        className={`w-full text-left px-2 py-1.5 rounded-lg transition mb-1 text-sm ${
          selectedCategory === ''
            ? 'bg-blue-50 text-blue-700 font-medium'
            : 'hover:bg-gray-50 text-gray-700'
        }`}
      >
        Все товары
      </button>

      <div className="space-y-0.5">
        {parentCategories.map((parent) => {
          const subcats = getSubcategories(parent.id);
          const isExpanded = expandedCategories.has(parent.id);
          const isSelected = selectedCategory === parent.id;

          return (
            <div key={parent.id}>
              <div className="flex items-center gap-0.5">
                {subcats.length > 0 && (
                  <button
                    onClick={() => toggleCategory(parent.id)}
                    className="p-0.5 hover:bg-gray-100 rounded"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                    )}
                  </button>
                )}
                <button
                  onClick={() => {
                    setSelectedCategory(parent.id);
                    setCurrentPage(1);
                    setSidebarOpen(false);
                  }}
                  className={`flex-1 text-left px-2 py-1.5 rounded-lg transition text-sm ${
                    isSelected
                      ? 'bg-blue-50 text-blue-700 font-medium'
                      : 'hover:bg-gray-50 text-gray-700'
                  } ${subcats.length === 0 ? 'ml-5' : ''}`}
                >
                  {parent.name}
                </button>
              </div>

              {isExpanded && subcats.length > 0 && (
                <div className="ml-6 mt-0.5 space-y-0.5">
                  {subcats.map((subcat) => (
                    <button
                      key={subcat.id}
                      onClick={() => {
                        setSelectedCategory(subcat.id);
                        setCurrentPage(1);
                        setSidebarOpen(false);
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded-lg transition text-xs ${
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
    </div>
  );

  return (
    <Layout>
      <div className="space-y-6">
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Каталог товаров</h1>
            <p className="text-gray-600 mt-1 md:mt-2 text-sm md:text-base">Управление товарами и категориями</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleDownloadPriceList}
              disabled={generatingPriceList}
              className="px-2 sm:px-3 py-1.5 sm:py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition flex items-center gap-1.5 sm:gap-2 disabled:opacity-50 disabled:cursor-not-allowed text-xs sm:text-sm"
            >
              {generatingPriceList ? (
                <>
                  <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 border-2 border-gray-300 border-t-gray-700 rounded-full animate-spin" />
                  <span className="whitespace-nowrap">Формируется...</span>
                </>
              ) : (
                <>
                  <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
                  <span className="whitespace-nowrap">Прайс-лист</span>
                </>
              )}
            </button>
            <button
              onClick={() => setImportModalOpen(true)}
              className="p-1.5 sm:p-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center justify-center"
              title="Импорт товаров"
            >
              <Upload className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              onClick={handleExport}
              className="p-1.5 sm:p-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition flex items-center justify-center"
              title="Экспорт товаров"
            >
              <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              onClick={() => setCategoryModalOpen(true)}
              className="px-2 sm:px-3 py-1.5 sm:py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm"
            >
              <Folder className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
              <span className="whitespace-nowrap">Категории</span>
            </button>
            <button
              onClick={() => setBrandModalOpen(true)}
              className="px-2 sm:px-3 py-1.5 sm:py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm"
            >
              <Package className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
              <span className="whitespace-nowrap">Бренды</span>
            </button>
            <button
              onClick={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              className="px-2 sm:px-3 py-1.5 sm:py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium"
            >
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
              <span className="whitespace-nowrap">Добавить товар</span>
            </button>
          </div>
        </div>

        {sidebarOpen && (
          <div className="fixed inset-0 z-50 bg-black bg-opacity-50" onClick={() => setSidebarOpen(false)}>
            <div className="absolute left-0 top-0 bottom-0 w-80 max-w-[80vw] bg-gray-50 p-4 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              <CategorySidebar />
            </div>
          </div>
        )}

        <div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="mb-6 space-y-3">
                <div className="flex gap-2">
                  <button
                    onClick={() => setSidebarOpen(true)}
                    className={`px-4 py-2.5 border rounded-lg flex items-center gap-2 text-sm transition flex-shrink-0 ${
                      selectedCategory
                        ? 'bg-blue-50 border-blue-500 text-blue-700'
                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <Folder className="w-5 h-5" />
                    <span className="hidden sm:inline">
                      {selectedCategory
                        ? (categories.find(c => c.id === selectedCategory)?.name || 'Категории')
                        : 'Категории'
                      }
                    </span>
                  </button>
                  <div className="relative flex-1">
                    <Search className="w-5 h-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Поиск по названию или артикулу..."
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-sm"
                    />
                  </div>
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`px-4 py-2.5 border rounded-lg flex items-center gap-2 text-sm transition flex-shrink-0 ${
                      showFilters
                        ? 'bg-blue-50 border-blue-500 text-blue-700'
                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <Filter className="w-5 h-5" />
                    <span className="hidden sm:inline">Фильтр</span>
                  </button>
                </div>

                <div>
                  <select
                    value={activeFilter}
                    onChange={(e) => {
                      setActiveFilter(e.target.value as typeof activeFilter);
                      setCurrentPage(1);
                    }}
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-sm"
                  >
                    <option value="all">Все товары</option>
                    <option value="active">Только активные</option>
                    <option value="inactive">Только неактивные</option>
                  </select>
                </div>

                {showFilters && (
                  <div className="bg-gray-50 rounded-lg p-3 border border-gray-200 mt-2">
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Остаток</label>
                          <select
                            value={stockFilter}
                            onChange={(e) => {
                              setStockFilter(e.target.value as typeof stockFilter);
                              setCurrentPage(1);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs text-gray-900"
                          >
                            <option value="all">Любой остаток</option>
                            <option value="in_stock">В наличии (&gt;10)</option>
                            <option value="low_stock">Мало (1-10)</option>
                            <option value="out_of_stock">Закончились (0)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Метки</label>
                          <select
                            value={badgeFilter}
                            onChange={(e) => {
                              setBadgeFilter(e.target.value as typeof badgeFilter);
                              setCurrentPage(1);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs text-gray-900"
                          >
                            <option value="all">Все метки</option>
                            <option value="hit">Хит</option>
                            <option value="new">Новинка</option>
                            <option value="sale">Акция</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Упаковка</label>
                          <select
                            value={packageFilter}
                            onChange={(e) => {
                              setPackageFilter(e.target.value as typeof packageFilter);
                              setCurrentPage(1);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs text-gray-900"
                          >
                            <option value="all">Все упаковки</option>
                            <option value="unit">Поштучно</option>
                            <option value="package">Упаковка</option>
                            <option value="line">Линия</option>
                            <option value="box">Короб</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Мин. заказ</label>
                          <input
                            type="number"
                            placeholder="Мин. заказ..."
                            value={minOrderFilter}
                            onChange={(e) => {
                              setMinOrderFilter(e.target.value);
                              setCurrentPage(1);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs text-gray-900 placeholder-gray-400"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Цена от</label>
                          <input
                            type="number"
                            placeholder="Цена от..."
                            value={priceMin}
                            onChange={(e) => {
                              setPriceMin(e.target.value);
                              setCurrentPage(1);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs text-gray-900 placeholder-gray-400"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Цена до</label>
                          <input
                            type="number"
                            placeholder="Цена до..."
                            value={priceMax}
                            onChange={(e) => {
                              setPriceMax(e.target.value);
                              setCurrentPage(1);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs text-gray-900 placeholder-gray-400"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2">
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Тип даты</label>
                          <select
                            value={dateFilterType}
                            onChange={(e) => {
                              setDateFilterType(e.target.value as typeof dateFilterType);
                              setCurrentPage(1);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs text-gray-900"
                          >
                            <option value="updated">По дате обновления</option>
                            <option value="created">По дате создания</option>
                          </select>
                        </div>

                        <div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleQuickDateSelect('yesterday')}
                              className="px-2 py-1 text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition"
                            >
                              вч
                            </button>
                            <span className="text-gray-400">·</span>
                            <button
                              type="button"
                              onClick={() => handleQuickDateSelect('today')}
                              className="px-2 py-1 text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition"
                            >
                              сег
                            </button>
                            <span className="text-gray-400">·</span>
                            <button
                              type="button"
                              onClick={() => handleQuickDateSelect('week')}
                              className="px-2 py-1 text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition"
                            >
                              нед
                            </button>
                            <span className="text-gray-400">·</span>
                            <button
                              type="button"
                              onClick={() => handleQuickDateSelect('month')}
                              className="px-2 py-1 text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition"
                            >
                              мес
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">Дата от</label>
                            <div className="relative">
                              <input
                                type="date"
                                value={dateFrom}
                                onChange={(e) => {
                                  setDateFrom(e.target.value);
                                  setCurrentPage(1);
                                }}
                                className="w-full px-2.5 py-1.5 pl-9 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs text-gray-900"
                              />
                              <Calendar className="absolute left-2.5 top-1/2 transform -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">Дата до</label>
                            <div className="relative">
                              <input
                                type="date"
                                value={dateTo}
                                onChange={(e) => {
                                  setDateTo(e.target.value);
                                  setCurrentPage(1);
                                }}
                                className="w-full px-2.5 py-1.5 pl-9 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs text-gray-900"
                              />
                              <Calendar className="absolute left-2.5 top-1/2 transform -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {(selectedCategory || stockFilter !== 'all' || badgeFilter !== 'all' || packageFilter !== 'all' || minOrderFilter || priceMin || priceMax || dateFrom || dateTo) && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm text-gray-600">Активные фильтры:</span>
                    {selectedCategory && (
                      <button
                        onClick={() => {
                          setSelectedCategory('');
                          setCurrentPage(1);
                        }}
                        className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs hover:bg-blue-200 transition"
                      >
                        {categories.find(c => c.id === selectedCategory)?.name}
                        <span className="ml-1">×</span>
                      </button>
                    )}
                    {stockFilter !== 'all' && (
                      <button
                        onClick={() => {
                          setStockFilter('all');
                          setCurrentPage(1);
                        }}
                        className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs hover:bg-blue-200 transition"
                      >
                        {stockFilter === 'in_stock' && 'В наличии'}
                        {stockFilter === 'low_stock' && 'Мало'}
                        {stockFilter === 'out_of_stock' && 'Закончились'}
                        <span className="ml-1">×</span>
                      </button>
                    )}
                    {badgeFilter !== 'all' && (
                      <button
                        onClick={() => {
                          setBadgeFilter('all');
                          setCurrentPage(1);
                        }}
                        className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs hover:bg-blue-200 transition"
                      >
                        {badgeFilter === 'hit' && 'Хит'}
                        {badgeFilter === 'new' && 'Новинка'}
                        {badgeFilter === 'sale' && 'Акция'}
                        <span className="ml-1">×</span>
                      </button>
                    )}
                    {packageFilter !== 'all' && (
                      <button
                        onClick={() => {
                          setPackageFilter('all');
                          setCurrentPage(1);
                        }}
                        className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs hover:bg-blue-200 transition"
                      >
                        {packageFilter === 'unit' && 'Поштучно'}
                        {packageFilter === 'package' && 'Упаковка'}
                        {packageFilter === 'line' && 'Линия'}
                        {packageFilter === 'box' && 'Короб'}
                        <span className="ml-1">×</span>
                      </button>
                    )}
                    {minOrderFilter && (
                      <button
                        onClick={() => {
                          setMinOrderFilter('');
                          setCurrentPage(1);
                        }}
                        className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs hover:bg-blue-200 transition"
                      >
                        Мин. заказ: {minOrderFilter}
                        <span className="ml-1">×</span>
                      </button>
                    )}
                    {(priceMin || priceMax) && (
                      <button
                        onClick={() => {
                          setPriceMin('');
                          setPriceMax('');
                          setCurrentPage(1);
                        }}
                        className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs hover:bg-blue-200 transition"
                      >
                        Цена: {priceMin || '0'} - {priceMax || '∞'}
                        <span className="ml-1">×</span>
                      </button>
                    )}
                    {(dateFrom || dateTo) && (
                      <button
                        onClick={() => {
                          setDateFrom('');
                          setDateTo('');
                          setCurrentPage(1);
                        }}
                        className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs hover:bg-blue-200 transition"
                      >
                        {dateFilterType === 'created' ? 'Создано' : 'Обновлено'}: {dateFrom || '...'} - {dateTo || '...'}
                        <span className="ml-1">×</span>
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setSelectedCategory('');
                        setStockFilter('all');
                        setBadgeFilter('all');
                        setPackageFilter('all');
                        setMinOrderFilter('');
                        setPriceMin('');
                        setPriceMax('');
                        setDateFrom('');
                        setDateTo('');
                        setCurrentPage(1);
                      }}
                      className="px-3 py-1 text-xs text-gray-600 hover:text-gray-900 underline"
                    >
                      Сбросить все
                    </button>
                  </div>
                )}
              </div>

              {showBulkSelection && selectedIds.size > 0 && (
                <div className="flex flex-wrap items-center gap-2 py-2 px-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <span className="text-sm font-medium text-blue-900">Выбрано: {selectedIds.size}</span>
                  <button
                    onClick={handleBulkDeactivateClick}
                    disabled={bulkDeactivating}
                    className="px-3 py-1.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {bulkDeactivating ? 'Деактивация...' : 'Деактивировать выбранные'}
                  </button>
                  <button
                    onClick={clearSelection}
                    className="px-3 py-1.5 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition text-sm"
                  >
                    Снять выбор
                  </button>
                </div>
              )}

              {products.length === 0 ? (
                <div className="text-center py-12">
                  <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">Нет товаров</h3>
                  <p className="text-gray-600">Начните с добавления первого товара в каталог</p>
                </div>
              ) : (
                <>
                  {/* Mobile view - карточки */}
                  <div className="md:hidden space-y-3">
                    {products.map((product) => (
                      <div key={product.id} className="bg-white border border-gray-200 rounded-lg p-4">
                        <div className="flex gap-3">
                          {showBulkSelection && (
                            <div className="flex-shrink-0 pt-0.5">
                              <input
                                type="checkbox"
                                checked={selectedIds.has(product.id)}
                                onChange={() => toggleProductSelection(product.id)}
                                className="w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-primary-500"
                                aria-label={`Выбрать ${product.name}`}
                              />
                            </div>
                          )}
                          {product.image_url && (
                            <img
                              src={product.image_url}
                              alt={product.name}
                              className="w-16 h-16 object-cover rounded-lg flex-shrink-0"
                              onError={(e) => {
                                e.currentTarget.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="64" height="64"%3E%3Crect fill="%23f0f0f0" width="64" height="64"/%3E%3Ctext fill="%23999" x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle" font-size="10"%3EНет фото%3C/text%3E%3C/svg%3E';
                              }}
                            />
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <h3 className="font-medium text-gray-900 text-sm truncate">{product.name}</h3>
                                <p className="text-xs text-gray-500 mt-0.5">Арт: {product.sku}</p>
                              </div>
                              {product.badge && (
                                <span className={`px-2 py-0.5 rounded text-xs font-medium flex-shrink-0 ${
                                  product.badge === 'hit' ? 'bg-orange-100 text-orange-700' :
                                  product.badge === 'new' ? 'bg-blue-100 text-blue-700' :
                                  'bg-purple-100 text-purple-700'
                                }`}>
                                  {product.badge === 'hit' ? 'Хит' : product.badge === 'new' ? 'Новинка' : 'Акция'}
                                </span>
                              )}
                            </div>

                            <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <span className="text-gray-500">Цена:</span>
                                <span className="ml-1 font-semibold text-gray-900">
                                  {currency.format(product.price)}/шт
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-500">Остаток:</span>
                                <span className={`ml-1 font-semibold ${
                                  product.stock_quantity === 0 ? 'text-red-600' :
                                  product.stock_quantity <= 10 ? 'text-orange-600' :
                                  'text-green-600'
                                }`}>
                                  {product.stock_quantity} шт
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-500">Мин:</span>
                                <span className="ml-1 text-gray-900">
                                  {product.min_quantity} шт
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-500">Статус:</span>
                                <span className={`ml-1 font-medium ${product.is_active ? 'text-green-600' : 'text-gray-400'}`}>
                                  {product.is_active ? 'Активен' : 'Неактивен'}
                                </span>
                              </div>
                            </div>

                            <div className="mt-3 flex items-center gap-2">
                              <button
                                onClick={() => generateQRCode(product)}
                                className="flex-1 px-3 py-1.5 text-xs bg-gray-100 text-gray-700 rounded hover:bg-gray-200 transition flex items-center justify-center gap-1"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                QR
                              </button>
                              <button
                                onClick={() => handleEditProduct(product)}
                                className="flex-1 px-3 py-1.5 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition flex items-center justify-center gap-1"
                              >
                                <Edit className="w-3.5 h-3.5" />
                                Изменить
                              </button>
                              <button
                                onClick={() => handleDeleteProduct(product.id)}
                                className="px-3 py-1.5 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop view - таблица */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full table-fixed" style={{ tableLayout: 'auto' }}>
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                          {showBulkSelection && (
                            <th className="px-2 py-2 w-10">
                              <input
                                type="checkbox"
                                checked={allOnPageSelected}
                                onChange={toggleSelectAllOnPage}
                                className="w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-primary-500"
                                aria-label="Выбрать все на странице"
                                title="Выбрать все на странице"
                              />
                            </th>
                          )}
                          <th className="px-2 py-2 text-left w-[25%]">
                            <button
                              onClick={() => handleSort('name')}
                              className="flex items-center gap-1 text-xs font-semibold text-gray-700 hover:text-gray-900"
                            >
                              Товар
                              <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="px-2 py-2 text-left text-xs font-semibold text-gray-700 w-[10%]">
                            Артикул
                          </th>
                          <th className="px-2 py-2 text-left w-[9%]">
                            <button
                              onClick={() => handleSort('price')}
                              className="flex items-center gap-1 text-xs font-semibold text-gray-700 hover:text-gray-900"
                            >
                              Цена
                              <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="px-2 py-2 text-left w-[8%]">
                            <button
                              onClick={() => handleSort('stock_quantity')}
                              className="flex items-center gap-1 text-xs font-semibold text-gray-700 hover:text-gray-900"
                            >
                              Остаток
                              <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="px-2 py-2 text-left w-[8%]">
                            <button
                              onClick={() => handleSort('min_quantity')}
                              className="flex items-center gap-1 text-xs font-semibold text-gray-700 hover:text-gray-900"
                            >
                              Мин. заказ
                              <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="px-2 py-2 text-left w-[8%]">
                            <button
                              onClick={() => handleSort('package_type')}
                              className="flex items-center gap-1 text-xs font-semibold text-gray-700 hover:text-gray-900"
                            >
                              Упаковка
                              <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="px-2 py-2 text-left w-[8%]">
                            <button
                              onClick={() => handleSort('is_active')}
                              className="flex items-center gap-1 text-xs font-semibold text-gray-700 hover:text-gray-900"
                            >
                              Статус
                              <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="px-2 py-2 text-left w-[9%]">
                            <button
                              onClick={() => handleSort('updated_at')}
                              className="flex items-center gap-1 text-xs font-semibold text-gray-700 hover:text-gray-900"
                            >
                              Обновлён
                              <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="px-2 py-2 text-right text-xs font-semibold text-gray-700 w-[15%]">
                            Действия
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {products.map((product) => (
                          <tr key={product.id} className="hover:bg-gray-50">
                            {showBulkSelection && (
                              <td className="px-2 py-2 align-top">
                                <input
                                  type="checkbox"
                                  checked={selectedIds.has(product.id)}
                                  onChange={() => toggleProductSelection(product.id)}
                                  className="w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-primary-500"
                                  aria-label={`Выбрать ${product.name}`}
                                />
                              </td>
                            )}
                            <td className="px-2 py-2 align-top">
                              <div className="flex items-start gap-2">
                                {product.image_url ? (
                                  <img
                                    src={product.image_url}
                                    alt={product.name}
                                    className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
                                  />
                                ) : (
                                  <div className="w-10 h-10 bg-gray-200 rounded-lg flex items-center justify-center flex-shrink-0">
                                    <Package className="w-5 h-5 text-gray-400" />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-medium text-gray-900 break-words">{product.name}</div>
                                  <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                    {product.badge ? (
                                      <span className="text-[10px] px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded">
                                        {product.badge === 'hit' ? 'Хит' : product.badge === 'new' ? 'Новинка' : product.badge === 'sale' ? 'Акция' : ''}
                                      </span>
                                    ) : null}
                                    {Number(product.has_variants) !== 0 ? (
                                      <span className="text-[10px] px-1.5 py-0.5 bg-purple-100 text-purple-700 rounded">
                                        Модификации
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-2 py-2 text-xs text-gray-600 break-words align-top">{product.sku}</td>
                            <td className="px-2 py-2 text-xs font-medium text-gray-900 break-words align-top">
                              {currency.format(product.price)}/шт
                            </td>
                            <td className="px-2 py-2 text-xs break-words align-top">
                              <span className={`font-medium ${product.stock_quantity > 10 ? 'text-green-600' : product.stock_quantity > 0 ? 'text-yellow-600' : 'text-red-600'}`}>
                                {product.stock_quantity} шт
                              </span>
                            </td>
                            <td className="px-2 py-2 text-xs text-gray-900 break-words font-medium align-top">
                              {product.min_quantity} шт
                            </td>
                            <td className="px-2 py-2 text-xs text-gray-600 break-words align-top">
                              {(() => {
                                const type = product.package_type || 'unit';
                                if (type === 'unit') return '—';
                                if (type === 'package') return `${product.package_quantity || 1} шт/уп`;
                                if (type === 'line') return `${(product.package_quantity || 1) * (product.line_quantity || 1)} шт/л`;
                                if (type === 'box') return `${(product.package_quantity || 1) * (product.line_quantity || 1) * (product.box_quantity || 1)} шт/кор`;
                                return '—';
                              })()}
                            </td>
                            <td className="px-2 py-2 align-top">
                              <span
                                className={`px-1.5 py-0.5 text-[10px] font-medium rounded-full break-words ${
                                  product.is_active
                                    ? 'bg-green-100 text-green-700'
                                    : 'bg-gray-100 text-gray-700'
                                }`}
                              >
                                {product.is_active ? 'Активен' : 'Неактивен'}
                              </span>
                            </td>
                            <td className="px-2 py-2 text-xs text-gray-600 break-words align-top">
                              {(() => {
                                const dateStr = product.updated_at || product.created_at;
                                if (!dateStr) return 'Дата неизвестна';
                                const date = new Date(dateStr);
                                if (isNaN(date.getTime())) return 'Дата неизвестна';
                                return date.toLocaleDateString('ru-RU');
                              })()}
                            </td>
                            <td className="px-2 py-2 text-right align-top">
                              <button
                                onClick={() => generateQRCode(product)}
                                className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg transition inline-flex items-center"
                                title="Печать QR-кода"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleEditProduct(product)}
                                className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition inline-flex items-center ml-1"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteProduct(product.id)}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition inline-flex items-center ml-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {totalPages > 1 && (
                    <div className="mt-6 flex items-center justify-between">
                      <div className="text-sm text-gray-600">
                        Показано {((currentPage - 1) * ITEMS_PER_PAGE) + 1} - {Math.min(currentPage * ITEMS_PER_PAGE, totalCount)} из {totalCount}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                          disabled={currentPage === 1}
                          className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <span className="text-sm text-gray-600">
                          Страница {currentPage} из {totalPages}
                        </span>
                        <button
                          onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                          disabled={currentPage === totalPages}
                          className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
        </div>
      </div>

      {productModalOpen && (
        <ProductModal
          product={editingProduct}
          categories={categories}
          brands={brands}
          onClose={() => {
            setProductModalOpen(false);
            setEditingProduct(null);
          }}
          onSaved={() => {
            loadProducts();
            setProductModalOpen(false);
            setEditingProduct(null);
          }}
        />
      )}

      {categoryModalOpen && (
        <CategoryModal
          categories={categories}
          onClose={() => setCategoryModalOpen(false)}
          onSaved={() => {
            loadCategories();
          }}
        />
      )}

      {brandModalOpen && (
        <BrandModal
          brands={brands}
          onClose={() => setBrandModalOpen(false)}
          onSaved={() => {
            loadBrands();
          }}
        />
      )}

      <ImportProductsModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onSuccess={() => {
          loadProducts();
          setImportModalOpen(false);
        }}
      />

      {generatingPriceList && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-8 max-w-sm w-full mx-4 text-center">
            <div className="w-16 h-16 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mx-auto mb-4" />
            <h3 className="text-lg font-bold text-gray-900 mb-2">Формируется прайс-лист</h3>
            <p className="text-gray-600 text-sm">Пожалуйста, подождите...</p>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={showExportConfirmModal}
        onClose={() => setShowExportConfirmModal(false)}
        onCancel={() => {
          setShowExportConfirmModal(false);
          performExport(false);
        }}
        onConfirm={() => {
          setShowExportConfirmModal(false);
          performExport(true);
        }}
        title="Экспорт товаров"
        message={'Экспортировать все товары магазина?\n\n«Да, экспортировать все» — экспорт всех товаров.\n«Только отфильтрованные» — экспорт только отображаемых по фильтрам.'}
        confirmText="Да, экспортировать все"
        cancelText="Только отфильтрованные"
        type="info"
      />

      <ConfirmModal
        isOpen={showDeleteConfirmModal}
        onClose={() => {
          setShowDeleteConfirmModal(false);
          setPendingDeleteProductId(null);
        }}
        onCancel={() => {
          setShowDeleteConfirmModal(false);
          setPendingDeleteProductId(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Деактивация товара"
        message="Вы действительно хотите деактивировать этот товар? Он будет скрыт из каталога."
        confirmText="Да, деактивировать"
        cancelText="Отмена"
        type="warning"
      />

      <ConfirmModal
        isOpen={showBulkDeactivateConfirmModal}
        onClose={() => setShowBulkDeactivateConfirmModal(false)}
        onCancel={() => setShowBulkDeactivateConfirmModal(false)}
        onConfirm={handleConfirmBulkDeactivate}
        title="Массовая деактивация"
        message={`Деактивировать выбранные товары (${selectedIds.size})? Они будут скрыты из каталога.`}
        confirmText="Да, деактивировать"
        cancelText="Отмена"
        type="warning"
      />

      {/* Error Modal */}
      <ConfirmModal
        isOpen={errorModal.isOpen}
        onClose={() => setErrorModal({ isOpen: false, message: '' })}
        onConfirm={() => setErrorModal({ isOpen: false, message: '' })}
        title="Ошибка"
        message={errorModal.message}
        confirmText="ОК"
        type="danger"
      />
    </Layout>
  );
}
