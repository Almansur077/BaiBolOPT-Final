import { Fragment, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { useStore } from '../contexts/StoreContext';
import { useAuth } from '../contexts/AuthContext';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { Package, TrendingUp, TrendingDown, RefreshCw, AlertCircle, Search, Filter, X, BarChart3, Plus, ChevronLeft, ChevronRight, FileText, ClipboardList, Lock, ExternalLink } from 'lucide-react';
import InventoryAdjustmentModal from '../components/InventoryAdjustmentModal';
import InventoryReceiptModal from '../components/InventoryReceiptModal';
import ProductReservedOrdersModal from '../components/ProductReservedOrdersModal';
import { useToast } from '../components/ToastContainer';
import { sendStockNotification } from '../lib/telegram';

type Product = Database['public']['Tables']['products']['Row'];
type InventoryDocument = Database['public']['Tables']['inventory_documents']['Row'] & {
  created_by_profile?: { full_name: string };
};
type Order = Database['public']['Tables']['orders']['Row'] & {
  created_by_profile?: { full_name: string };
};

export default function InventoryPage() {
  const { store } = useStore();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [documents, setDocuments] = useState<InventoryDocument[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [selectedProductForOrders, setSelectedProductForOrders] = useState<Product | null>(null);
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [operationTypeFilter, setOperationTypeFilter] = useState<string>('all');
  const [productsPage, setProductsPage] = useState(1);
  const [operationsPage, setOperationsPage] = useState(1);
  const [productsTab, setProductsTab] = useState<'stock' | 'reserved'>('stock');
  const [operationsSort, setOperationsSort] = useState<'newest' | 'oldest'>('newest');
  const PRODUCTS_PER_PAGE = 20;
  const OPERATIONS_PER_PAGE = 20;

  useEffect(() => {
    if (store?.id) {
      loadData();
    }
  }, [store]);

  useEffect(() => {
    setProductsPage(1);
  }, [searchQuery, stockFilter]);

  useEffect(() => {
    setOperationsPage(1);
  }, [operationTypeFilter, operationsSort]);

  async function loadData() {
    setLoading(true);
    try {
      const [productsData, documentsData, ordersData] = await Promise.all([
        apiClient
          .from('products')
          .select('id, name, sku, stock_quantity, reserved_quantity, min_quantity, low_stock_threshold, price, store_id')
          .eq('store_id', store!.id)
          .order('name', { ascending: true }),
        apiClient
          .from('inventory_documents')
          .select('id, document_type, document_number, created_at, total_items, created_by')
          .eq('store_id', store!.id)
          .order('created_at', { ascending: false })
          .limit(50),
        apiClient
          .from('orders')
          .select('id, order_number, created_at, status')
          .eq('store_id', store!.id)
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      if (productsData.data) {
        // Убеждаемся, что reserved_quantity загружается
        const productsWithReserved = productsData.data.map(p => ({
          ...p,
          reserved_quantity: p.reserved_quantity ?? 0
        }));
        // Отладка: проверяем, есть ли товары с бронью
        const withReserved = productsWithReserved.filter(p => (p.reserved_quantity ?? 0) > 0);
        if (withReserved.length > 0) {
        }
        setProducts(productsWithReserved);
      }

      // Фильтруем отменённые заказы на клиенте
      if (documentsData.data) setDocuments(documentsData.data as any);
      if (ordersData.data) {
        const filteredOrders = ordersData.data.filter(o => o.status !== 'cancelled');
        setOrders(filteredOrders as any);
      }
    } catch (error) {
      console.error('Error loading inventory:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleAdjustment(
    adjustments: Array<{ product_id: string; variant_id?: string; quantity: number; notes: string }>
  ) {
    if (!profile || !store) return;

    try {
      const documentNumber = `КРК-${Date.now()}`;

      const insertResult = await apiClient
        .from('inventory_documents')
        .insert({
          store_id: store.id,
          document_type: 'adjustment',
          document_number: documentNumber,
          notes: adjustments[0]?.notes || `Корректировка остатков`,
          total_items: adjustments.length,
          created_by: profile.id,
        });

      if (insertResult.error) throw insertResult.error;

      const document = Array.isArray(insertResult.data) ? insertResult.data[0] : insertResult.data;
      if (!document) throw new Error('Failed to create inventory document');

      const sentStockKeys = new Set<string>();
      for (const adj of adjustments) {
        const product = products.find((p) => p.id === adj.product_id);
        if (!product) continue;

        const transactionData = {
          store_id: store.id,
          product_id: adj.product_id,
          variant_id: adj.variant_id || null,
          quantity: adj.quantity,
          type: 'adjustment',
          notes: adj.notes,
          reference_id: document.id,
          reference_type: 'document',
        };


        const transactionResult = await apiClient.from('inventory_transactions').insert(transactionData);
        const transactionError = transactionResult.error;

        if (transactionError) {
          console.error('Error creating inventory transaction:', transactionError);
          throw transactionError;
        }

        if (adj.variant_id) {
          const variantResult = await apiClient
            .from('product_variants')
            .select('*')
            .eq('id', adj.variant_id)
            .maybeSingle();
          const variant = variantResult.data;

          if (variant) {
            const newStock = variant.stock_quantity + adj.quantity;
            await apiClient
              .from('product_variants')
              .update({ stock_quantity: newStock })
              .eq('id', adj.variant_id);

            const key = `${adj.product_id}:${adj.variant_id}`;
            if (newStock <= 0) {
              if (!sentStockKeys.has(key)) {
                sentStockKeys.add(key);
                sendStockNotification('out_of_stock', product.name, product.sku, 0, 0).catch(err => console.error('Failed to send out_of_stock notification:', err));
              }
            } else if (newStock <= store.low_stock_threshold) {
              if (!sentStockKeys.has(key)) {
                sentStockKeys.add(key);
                sendStockNotification('low_stock', product.name, product.sku, newStock, store.low_stock_threshold).catch(err => console.error('Failed to send low_stock notification:', err));
              }
            }
          }
        } else {
          const newStock = product.stock_quantity + adj.quantity;

          await apiClient
            .from('products')
            .update({ stock_quantity: newStock })
            .eq('id', adj.product_id);

          const key = `${adj.product_id}:p`;
          if (newStock <= 0) {
            if (!sentStockKeys.has(key)) {
              sentStockKeys.add(key);
              sendStockNotification('out_of_stock', product.name, product.sku, 0, 0).catch(err => console.error('Failed to send out_of_stock notification:', err));
            }
          } else if (newStock <= store.low_stock_threshold) {
            if (!sentStockKeys.has(key)) {
              sentStockKeys.add(key);
              sendStockNotification('low_stock', product.name, product.sku, newStock, store.low_stock_threshold).catch(err => console.error('Failed to send low_stock notification:', err));
            }
          }
        }
      }

      await apiClient
        .from('inventory_documents')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
          total_items: adjustments.length,
        })
        .eq('id', document.id);

      setShowAdjustModal(false);
      showToast('Корректировка успешно создана', 'success');
      navigate(`/inventory/documents/${document.id}`);
    } catch (error) {
      console.error('Error adjusting inventory:', error);
      showToast('Ошибка при создании корректировки', 'error');
    }
  }

  const filteredProducts = products.filter((product) => {
    const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.sku.toLowerCase().includes(searchQuery.toLowerCase());

    const lowStockThreshold = store?.low_stock_threshold || 5;
    if (stockFilter === 'low') {
      return matchesSearch && product.stock_quantity <= lowStockThreshold && product.stock_quantity > 0;
    } else if (stockFilter === 'out') {
      return matchesSearch && product.stock_quantity === 0;
    }
    return matchesSearch;
  });

  type Operation = {
    id: string;
    type: 'order' | 'receipt' | 'adjustment';
    number: string;
    date: string;
    total_items: number;
    created_by?: string;
  };

  const allOperations: Operation[] = [
    ...orders.map(o => ({
      id: o.id,
      type: 'order' as const,
      number: o.order_number,
      date: o.created_at,
      total_items: 0,
      created_by: (o as any).manager?.full_name,
    })),
    ...documents.map(d => ({
      id: d.id,
      type: d.document_type === 'receipt' ? 'receipt' as const : 'adjustment' as const,
      number: d.document_number,
      date: d.created_at,
      total_items: d.total_items,
      created_by: d.created_by_profile?.full_name,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const filteredOperations = allOperations
    .filter((op) => {
      if (operationTypeFilter === 'all') return true;
      if (operationTypeFilter === 'sale') return op.type === 'order';
      if (operationTypeFilter === 'restock') return op.type === 'receipt';
      if (operationTypeFilter === 'adjustment') return op.type === 'adjustment';
      return true;
    })
    .sort((a, b) => {
      const tA = new Date(a.date).getTime();
      const tB = new Date(b.date).getTime();
      return operationsSort === 'newest' ? tB - tA : tA - tB;
    });

  const totalProductsPages = Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE);
  const paginatedProducts = filteredProducts.slice(
    (productsPage - 1) * PRODUCTS_PER_PAGE,
    productsPage * PRODUCTS_PER_PAGE
  );

  const totalOperationsPages = Math.ceil(filteredOperations.length / OPERATIONS_PER_PAGE);
  const paginatedOperations = filteredOperations.slice(
    (operationsPage - 1) * OPERATIONS_PER_PAGE,
    operationsPage * OPERATIONS_PER_PAGE
  );

  const lowStockThreshold = store?.low_stock_threshold || 5;
  const lowStockProducts = products.filter((p) => p.stock_quantity <= lowStockThreshold && p.stock_quantity > 0);
  const outOfStockProducts = products.filter((p) => p.stock_quantity === 0);
  const totalStockValue = products.reduce((sum, p) => sum + (p.stock_quantity * p.price), 0);
  const reservedProducts = products.filter((p) => (p.reserved_quantity ?? 0) > 0);

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Складской учет</h1>
            <p className="text-sm sm:text-base text-gray-600 mt-1">Управление остатками товаров</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => navigate('/inventory/documents')}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2 justify-center"
            >
              <ClipboardList className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-sm sm:text-base hidden sm:inline">Инвентаризация</span>
            </button>
            <button
              onClick={() => setShowReceiptModal(true)}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center gap-2 justify-center"
            >
              <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-sm sm:text-base">Поступление</span>
            </button>
            <button
              onClick={() => setShowAdjustModal(true)}
              className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition flex items-center gap-2 justify-center"
            >
              <RefreshCw className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-sm sm:text-base">Корректировка</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-4 text-white shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-blue-100 text-sm font-medium">Всего товаров</p>
                <p className="text-3xl font-bold mt-1">{products.length}</p>
              </div>
              <Package className="w-10 h-10 text-blue-200" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-xl p-4 text-white shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-orange-100 text-sm font-medium">Низкий остаток</p>
                <p className="text-3xl font-bold mt-1">{lowStockProducts.length}</p>
              </div>
              <AlertCircle className="w-10 h-10 text-orange-200" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-red-500 to-red-600 rounded-xl p-4 text-white shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-red-100 text-sm font-medium">Нет на складе</p>
                <p className="text-3xl font-bold mt-1">{outOfStockProducts.length}</p>
              </div>
              <TrendingDown className="w-10 h-10 text-red-200" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:gap-6">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
              <div className="flex rounded-lg border border-gray-200 p-0.5 bg-gray-100">
                <button
                  onClick={() => setProductsTab('stock')}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition ${
                    productsTab === 'stock' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Package className="w-4 h-4" />
                    Остатки товаров
                  </span>
                </button>
                <button
                  onClick={() => setProductsTab('reserved')}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition ${
                    productsTab === 'reserved' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Lock className="w-4 h-4" />
                    Забронированные
                    {reservedProducts.length > 0 && (
                      <span className="bg-blue-100 text-blue-700 text-xs px-1.5 py-0.5 rounded">{reservedProducts.length}</span>
                    )}
                  </span>
                </button>
              </div>
            </div>

            {productsTab === 'reserved' ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <p className="text-sm text-gray-600">
                    Товары в заказах (новый, в работе, сборка). Нажмите на товар — список заказов.
                  </p>
                  <button
                    onClick={() => navigate('/orders?reserved=1')}
                    className="inline-flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm font-medium shrink-0"
                  >
                    <ExternalLink className="w-4 h-4" />
                    К заказам с бронированием
                  </button>
                </div>
                <div className="space-y-2 max-h-[400px] overflow-y-auto scrollbar-thin">
                  {reservedProducts.length === 0 ? (
                    <div className="text-center py-12 text-gray-500">
                      <Lock className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                      <p className="text-sm">Нет товаров на брони</p>
                      <p className="text-xs mt-1">Заказы со статусами «Новый», «В работе», «Сборка» резервируют товары</p>
                    </div>
                  ) : (
                    reservedProducts.map((product) => (
                      <div
                        key={product.id}
                        onClick={() => setSelectedProductForOrders(product)}
                        className="p-3 rounded-lg border border-blue-200 bg-blue-50/50 hover:bg-blue-100/50 hover:shadow-md transition cursor-pointer flex items-center justify-between gap-3"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-gray-900 text-sm truncate">{product.name}</div>
                          <div className="text-xs text-gray-500 mt-0.5">Арт: {product.sku}</div>
                          <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 bg-blue-200 text-blue-800 rounded text-xs font-semibold">
                            На брони: {product.reserved_quantity} шт
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <div className="text-lg font-bold text-blue-700">{product.reserved_quantity}</div>
                          <div className="text-xs text-gray-500">шт</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <Fragment>
            <div className="space-y-3 mb-4">
              <div className="relative">
                <Search className="w-4 h-4 sm:w-5 sm:h-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Поиск товаров..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 sm:pl-10 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                />
              </div>

              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={() => setStockFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                    stockFilter === 'all'
                      ? 'bg-primary-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  Все ({products.length})
                </button>
                <button
                  onClick={() => setStockFilter('low')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                    stockFilter === 'low'
                      ? 'bg-orange-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  Низкий остаток ({lowStockProducts.length})
                </button>
                <button
                  onClick={() => setStockFilter('out')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                    stockFilter === 'out'
                      ? 'bg-red-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  Нет на складе ({outOfStockProducts.length})
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-[400px] overflow-y-auto scrollbar-thin">
              {filteredProducts.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <Package className="w-12 h-12 mx-auto mb-2" />
                  <p className="text-sm">Товары не найдены</p>
                </div>
              ) : (
                paginatedProducts.map((product) => {
                  const stockPercentage = lowStockThreshold > 0
                    ? Math.round((product.stock_quantity / lowStockThreshold) * 100)
                    : 100;
                  const isLowStock = product.stock_quantity <= lowStockThreshold && product.stock_quantity > 0;
                  const isOutOfStock = product.stock_quantity === 0;

                  return (
                    <div
                      key={product.id}
                      className={`p-3 rounded-lg border transition ${
                        isOutOfStock ? 'bg-red-50 border-red-200' :
                        isLowStock ? 'bg-orange-50 border-orange-200' : 'border-gray-200'
                      } ${(product.reserved_quantity || 0) > 0 ? 'cursor-pointer hover:shadow-md' : ''}`}
                      onClick={() => {
                        if ((product.reserved_quantity || 0) > 0) {
                          setSelectedProductForOrders(product);
                        }
                      }}
                    >
                      <div className="flex justify-between items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-gray-900 text-sm truncate">{product.name}</div>
                          <div className="text-xs text-gray-500 mt-0.5">Арт: {product.sku}</div>
                          {(product.reserved_quantity || 0) > 0 && (
                            <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium">
                              <span>На брони:</span>
                              <span className="font-bold">{product.reserved_quantity} шт</span>
                            </div>
                          )}
                          {product.min_quantity > 0 && (
                            <div className="mt-2">
                              <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                                <span>Остаток</span>
                                <span className="font-medium">{product.stock_quantity} шт</span>
                              </div>
                              <div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    isOutOfStock ? 'bg-red-600' :
                                    isLowStock ? 'bg-orange-500' : 'bg-green-500'
                                  }`}
                                  style={{ width: `${Math.min(stockPercentage, 100)}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="text-right flex-shrink-0">
                          <div className={`text-lg font-bold ${
                            isOutOfStock ? 'text-red-600' :
                            isLowStock ? 'text-orange-600' : 'text-gray-900'
                          }`}>
                            {product.stock_quantity}
                          </div>
                          <div className="text-xs text-gray-500">шт</div>
                          {(product.reserved_quantity || 0) > 0 && (
                            <div className="text-[10px] text-blue-600 font-semibold mt-1 bg-blue-100 px-2 py-0.5 rounded">
                              БРОНЬ: {product.reserved_quantity}
                            </div>
                          )}
                          {isOutOfStock && (
                            <div className="text-[10px] text-red-600 font-semibold mt-1 bg-red-100 px-2 py-0.5 rounded">НЕТ</div>
                          )}
                          {isLowStock && (
                            <div className="text-[10px] text-orange-600 font-semibold mt-1 bg-orange-100 px-2 py-0.5 rounded">МАЛО</div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {totalProductsPages > 1 && (
              <div className="mt-4 flex items-center justify-between border-t pt-4">
                <div className="text-sm text-gray-600">
                  Показано {((productsPage - 1) * PRODUCTS_PER_PAGE) + 1}-{Math.min(productsPage * PRODUCTS_PER_PAGE, filteredProducts.length)} из {filteredProducts.length}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setProductsPage(p => Math.max(1, p - 1))}
                    disabled={productsPage === 1}
                    className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="px-4 py-2 text-sm font-medium">
                    {productsPage} / {totalProductsPages}
                  </div>
                  <button
                    onClick={() => setProductsPage(p => Math.min(totalProductsPages, p + 1))}
                    disabled={productsPage === totalProductsPages}
                    className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
              </Fragment>
            )}
          </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-gray-600" />
            История операций
          </h2>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => setOperationTypeFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  operationTypeFilter === 'all'
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Все
              </button>
              <button
                onClick={() => setOperationTypeFilter('sale')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  operationTypeFilter === 'sale'
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Продажи
              </button>
              <button
                onClick={() => setOperationTypeFilter('restock')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  operationTypeFilter === 'restock'
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Поступления
              </button>
              <button
                onClick={() => setOperationTypeFilter('adjustment')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  operationTypeFilter === 'adjustment'
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Корректировки
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">Сортировка:</span>
              <button
                onClick={() => setOperationsSort('newest')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  operationsSort === 'newest' ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Сначала новые
              </button>
              <button
                onClick={() => setOperationsSort('oldest')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  operationsSort === 'oldest' ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Сначала старые
              </button>
            </div>
          </div>

          <div className="space-y-2 max-h-[420px] overflow-y-auto scrollbar-thin">
              {filteredOperations.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <BarChart3 className="w-12 h-12 mx-auto mb-2" />
                  <p className="text-sm">Нет операций</p>
                </div>
              ) : (
                paginatedOperations.map((operation) => {
                  const typeInfo = {
                    order: { label: 'Продажа', icon: TrendingDown, color: 'bg-red-100 text-red-700' },
                    receipt: { label: 'Поступление', icon: TrendingUp, color: 'bg-green-100 text-green-700' },
                    adjustment: { label: 'Корректировка', icon: RefreshCw, color: 'bg-purple-100 text-purple-700' },
                  }[operation.type];

                  const Icon = typeInfo.icon;

                  return (
                    <div
                      key={`${operation.type}-${operation.id}`}
                      onClick={() => {
                        if (operation.type === 'order') {
                          navigate(`/orders/${operation.id}`);
                        } else {
                          navigate(`/inventory/documents/${operation.id}`);
                        }
                      }}
                      className="p-3 border border-gray-200 rounded-lg hover:shadow-md hover:border-primary-300 transition cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <FileText className="w-4 h-4 text-gray-500" />
                            <div className="font-medium text-gray-900 text-sm">
                              {typeInfo.label} №{operation.number}
                            </div>
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${typeInfo.color} whitespace-nowrap`}>
                              {typeInfo.label}
                            </span>
                          </div>
                          <div className="text-[10px] text-gray-400 mt-1.5 flex items-center gap-1">
                            <span>{new Date(operation.date).toLocaleDateString('ru-RU')}</span>
                            <span>{new Date(operation.date).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
                            {operation.created_by && (
                              <>
                                <span>•</span>
                                <span>{operation.created_by}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <Icon className={`w-5 h-5 ${operation.type === 'order' ? 'text-red-600' : operation.type === 'receipt' ? 'text-green-600' : 'text-purple-600'}`} />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {totalOperationsPages > 1 && (
              <div className="mt-4 flex items-center justify-between border-t pt-4">
                <div className="text-sm text-gray-600">
                  Показано {((operationsPage - 1) * OPERATIONS_PER_PAGE) + 1}-{Math.min(operationsPage * OPERATIONS_PER_PAGE, filteredOperations.length)} из {filteredOperations.length}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setOperationsPage(p => Math.max(1, p - 1))}
                    disabled={operationsPage === 1}
                    className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="px-4 py-2 text-sm font-medium">
                    {operationsPage} / {totalOperationsPages}
                  </div>
                  <button
                    onClick={() => setOperationsPage(p => Math.min(totalOperationsPages, p + 1))}
                    disabled={operationsPage === totalOperationsPages}
                    className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

        {showAdjustModal && store && (
          <InventoryAdjustmentModal
            storeId={store.id}
            onClose={() => setShowAdjustModal(false)}
            onSubmit={handleAdjustment}
          />
        )}

        {showReceiptModal && (
          <InventoryReceiptModal
            onClose={() => setShowReceiptModal(false)}
            onSaved={loadData}
          />
        )}

        {selectedProductForOrders && (
          <ProductReservedOrdersModal
            isOpen={!!selectedProductForOrders}
            onClose={() => setSelectedProductForOrders(null)}
            product={selectedProductForOrders}
            onOrderClick={(orderId) => {
              navigate(`/orders/${orderId}`);
            }}
          />
        )}
    </Layout>
  );
}
