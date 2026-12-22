import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { useToast } from '../components/ToastContainer';
import ConfirmModal from '../components/ConfirmModal';
import InventoryScanModal from '../components/InventoryScanModal';
import { ArrowLeft, Package, Calendar, User, Plus, CheckCircle, Trash2, Search, QrCode, X } from 'lucide-react';

type InventoryDocument = Database['public']['Tables']['inventory_documents']['Row'] & {
  created_by_profile?: { full_name: string };
};

type InventoryTransaction = {
  id?: string | number;
  store_id: string;
  product_id?: string | null;
  variant_id?: string | null;
  quantity: number;
  type: string;
  reference_type?: string | null;
  reference_id?: string | number | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
  product?: { id: string; name: string; sku: string; stock_quantity: number; image_url?: string | null };
  variant?: { id: string; name: string };
};

type Product = Database['public']['Tables']['products']['Row'];

interface InventoryItem {
  product_id: string;
  product_name: string;
  product_sku: string;
  expected_quantity: number;
  actual_quantity: number | '';  // '' позволяет очистить поле (backspace) перед вводом нового значения
  difference: number;
  notes: string;
}

const PLACEHOLDER_NEW_DOC: Partial<InventoryDocument> = {
  id: 'new',
  document_type: 'inventory',
  document_number: 'Новая',
  status: 'draft',
  created_at: new Date().toISOString(),
  completed_at: null,
  total_items: 0,
};

export default function InventoryDocumentDetailPage() {
  const { id: documentId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { store } = useStore();
  const isNewDocument = documentId === 'new';
  const { showToast } = useToast();
  const [document, setDocument] = useState<InventoryDocument | null>(null);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [showScanModal, setShowScanModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showDeleteDocModal, setShowDeleteDocModal] = useState(false);
  const [showDeleteTransModal, setShowDeleteTransModal] = useState<{ transaction: InventoryTransaction | null }>({ transaction: null });
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (documentId) {
      loadDocument();
    }
  }, [documentId]);

  async function loadDocument() {
    setLoading(true);
    try {
      if (isNewDocument) {
        let docNumber = 'ИНВ-00001';
        const { data: allDocs } = await apiClient
          .from('inventory_documents')
          .select('document_number')
          .eq('store_id', store?.id)
          .eq('document_type', 'inventory')
          .order('document_number', { ascending: false })
          .limit(1)
          .execute();
        const lastDoc = allDocs?.[0];
        if (lastDoc?.document_number) {
          const match = lastDoc.document_number.match(/\d+/);
          const nextNum = match ? parseInt(match[0], 10) + 1 : 1;
          docNumber = `ИНВ-${String(nextNum).padStart(5, '0')}`;
        }
        setDocument({
          ...PLACEHOLDER_NEW_DOC,
          document_number: docNumber,
        } as InventoryDocument);
        setTransactions([]);
        setInventoryItems([]);
        const { data: productsData, error: productsError } = await apiClient
          .from('products')
          .select('*')
          .eq('store_id', store?.id)
          .eq('is_active', true)
          .order('name', { ascending: true })
          .execute();
        if (productsError) console.error('Error loading products:', productsError);
        if (productsData) setProducts(productsData);
        setLoading(false);
        return;
      }

      const { data: docData, error: docError } = await apiClient
        .from('inventory_documents')
        .select('*, created_by_profile:profiles(full_name)')
        .eq('id', documentId)
        .single()
        .execute();

      if (docError) {
        console.error('Error loading document:', docError);
      }

      const { data: transData, error: transError } = await apiClient
        .from('inventory_transactions')
        .select('*')
        .eq('reference_id', documentId)
        .eq('reference_type', 'document')
        .order('created_at', { ascending: true })
        .execute();


      if (transError) {
        console.error('Error loading transactions:', transError);
      } else {
      }

      // Загружаем данные о товарах и вариантах отдельно
      let transactionsWithProducts: InventoryTransaction[] = [];
      if (transData && transData.length > 0) {
        const productIds = [...new Set(transData.map((t: any) => t.product_id).filter(Boolean))];
        const variantIds = [...new Set(transData.map((t: any) => t.variant_id).filter(Boolean))];

        const [productsResult, variantsResult] = await Promise.all([
          productIds.length > 0
            ? apiClient
                .from('products')
                .select('id, name, sku, stock_quantity, image_url')
                .in('id', productIds)
                .execute()
            : Promise.resolve({ data: [], error: null }),
          variantIds.length > 0
            ? apiClient
                .from('product_variants')
                .select('id, name')
                .in('id', variantIds)
                .execute()
            : Promise.resolve({ data: [], error: null }),
        ]);

        const productsMap = new Map((productsResult.data || []).map((p: any) => [p.id, p]));
        const variantsMap = new Map((variantsResult.data || []).map((v: any) => [v.id, v]));

        transactionsWithProducts = transData.map((transaction: any) => ({
          ...transaction,
          product: transaction.product_id ? productsMap.get(transaction.product_id) : undefined,
          variant: transaction.variant_id ? variantsMap.get(transaction.variant_id) : undefined,
        }));
      }

      const { data: productsData, error: productsError } = await apiClient
        .from('products')
        .select('*')
        .eq('store_id', profile?.store_id)
        .eq('is_active', true)
        .order('name', { ascending: true })
        .execute();

      if (productsError) {
        console.error('Error loading products:', productsError);
      }

      if (docData) {
        setDocument(docData as any);
      }

      setTransactions(transactionsWithProducts);

      if (productsData) setProducts(productsData);
    } catch (error) {
      console.error('Error loading document:', error);
    } finally {
      setLoading(false);
    }
  }

  function addProductToInventory(product: Product) {
    const existingItem = inventoryItems.find(item => item.product_id === product.id);
    if (existingItem) {
      showToast('Товар уже добавлен в инвентаризацию', 'error');
      return;
    }

    const newItem: InventoryItem = {
      product_id: product.id,
      product_name: product.name,
      product_sku: product.sku,
      expected_quantity: product.stock_quantity,
      actual_quantity: product.stock_quantity,
      difference: 0,
      notes: '',
    };

    setInventoryItems([...inventoryItems, newItem]);
    setShowAddProduct(false);
    setSearchQuery('');
  }

  function updateInventoryItem(productId: string, field: keyof InventoryItem, value: any) {
    setInventoryItems(items =>
      items.map(item => {
        if (item.product_id === productId) {
          const updated = { ...item, [field]: value };
          if (field === 'actual_quantity') {
            const numVal = value === '' ? 0 : Number(value);
            updated.difference = (typeof numVal === 'number' && !isNaN(numVal) ? numVal : 0) - updated.expected_quantity;
          }
          return updated;
        }
        return item;
      })
    );
  }

  function removeInventoryItem(productId: string) {
    setInventoryItems(items => items.filter(item => item.product_id !== productId));
  }

  function handleInventoryClick() {
    if (inventoryItems.length === 0) {
      showToast('Добавьте хотя бы один товар', 'error');
      return;
    }
    const withEmptyActual = inventoryItems.filter(i => i.actual_quantity === '');
    if (withEmptyActual.length > 0) {
      showToast('Укажите фактическое количество для всех товаров', 'error');
      return;
    }
    setShowConfirmModal(true);
  }

  async function handleSubmitInventory() {
    if (!store?.id || !profile?.id) {
      showToast('Ошибка: магазин или пользователь не определён', 'error');
      return;
    }
    setSubmitting(true);
    try {
      let docId = documentId;

      if (isNewDocument) {
        const { data: allDocs } = await apiClient
          .from('inventory_documents')
          .select('*')
          .eq('store_id', store.id)
          .order('document_number', { ascending: false })
          .execute();
        const existingDocs = allDocs?.filter((d: any) => d.document_type === 'inventory').slice(0, 1) || [];
        let nextNumber = 1;
        if (existingDocs?.length > 0) {
          const match = existingDocs[0].document_number?.match(/\d+/);
          if (match) nextNumber = parseInt(match[0]) + 1;
        }
        const docNumber = `ИНВ-${String(nextNumber).padStart(5, '0')}`;
        const { data: createdDoc, error: createError } = await apiClient
          .from('inventory_documents')
          .insert({
            store_id: store.id,
            document_type: 'inventory',
            document_number: docNumber,
            status: 'completed',
            created_by: profile.id,
            total_items: inventoryItems.length,
            completed_at: new Date().toISOString(),
          })
          .execute();
        if (createError) throw createError;
        const created = Array.isArray(createdDoc) ? createdDoc[0] : createdDoc;
        docId = created?.id;
        if (!docId) throw new Error('Не удалось получить ID созданного документа');
      }

      const transactionsToCreate = inventoryItems
        .filter(item => item.difference !== 0)
        .map(item => ({
          store_id: store.id,
          reference_id: docId,
          reference_type: 'document' as const,
          product_id: item.product_id,
          type: 'adjustment' as const,
          quantity: item.difference,
          notes: item.notes || `Инвентаризация: было ${item.expected_quantity}, стало ${item.actual_quantity === '' ? 0 : item.actual_quantity}`,
        }));

      if (transactionsToCreate.length > 0) {
        const { error: transError } = await apiClient
          .from('inventory_transactions')
          .insert(transactionsToCreate)
          .execute();

        if (transError) throw transError;

        for (const item of inventoryItems.filter(i => i.difference !== 0)) {
          const actualQty = item.actual_quantity === '' ? 0 : item.actual_quantity;
          const { error: updateError } = await apiClient
            .from('products')
            .update({ stock_quantity: actualQty })
            .eq('id', item.product_id)
            .execute();

          if (updateError) throw updateError;
        }
      }

      if (!isNewDocument) {
        const { error: docError } = await apiClient
          .from('inventory_documents')
          .update({
            total_items: inventoryItems.length,
            status: 'completed',
            completed_at: new Date().toISOString(),
          })
          .eq('id', documentId)
          .execute();

        if (docError) throw docError;
      }

      showToast('Инвентаризация успешно проведена', 'success');
      if (isNewDocument && docId) {
        navigate(`/inventory/documents/${docId}`);
      } else {
        loadDocument();
        setInventoryItems([]);
      }
    } catch (error) {
      console.error('Error submitting inventory:', error);
      showToast('Ошибка при проведении инвентаризации', 'error');
    } finally {
      setSubmitting(false);
      setShowConfirmModal(false);
    }
  }

  async function handleDeleteDocument() {
    if (!document) return;
    if (isNewDocument) {
      setShowDeleteDocModal(false);
      navigate('/inventory/documents');
      return;
    }
    if (!documentId) return;

    setDeleting(true);
    try {
      // Откатываем все транзакции документа
      for (const transaction of transactions) {
        // Откатываем изменения в остатках
        if (transaction.product_id) {
          if (transaction.variant_id) {
            // Работа с вариантом товара
            const variantResult = await apiClient
              .from('product_variants')
              .select('stock_quantity')
              .eq('id', transaction.variant_id)
              .maybeSingle();
            const variant = variantResult.data;

            if (variant) {
              const newStock = variant.stock_quantity - transaction.quantity; // Откатываем изменение
              await apiClient
                .from('product_variants')
                .update({ stock_quantity: newStock })
                .eq('id', transaction.variant_id)
                .execute();
            }
          } else {
            // Работа с основным товаром
            const productResult = await apiClient
              .from('products')
              .select('stock_quantity')
              .eq('id', transaction.product_id)
              .maybeSingle();
            const product = productResult.data;

            if (product) {
              const newStock = product.stock_quantity - transaction.quantity; // Откатываем изменение
              await apiClient
                .from('products')
                .update({ stock_quantity: newStock })
                .eq('id', transaction.product_id)
                .execute();
            }
          }
        }
      }

      // Удаляем все транзакции документа
      await apiClient
        .from('inventory_transactions')
        .delete()
        .eq('reference_id', documentId)
        .eq('reference_type', 'document')
        .execute();

      // Удаляем документ
      await apiClient
        .from('inventory_documents')
        .delete()
        .eq('id', documentId)
        .execute();

      showToast('Документ успешно удален', 'success');
      navigate('/inventory');
    } catch (error) {
      console.error('Error deleting document:', error);
      showToast('Ошибка при удалении документа', 'error');
    } finally {
      setDeleting(false);
      setShowDeleteDocModal(false);
    }
  }

  async function handleDeleteTransaction(transaction: InventoryTransaction) {
    if (!transaction.id) return;

    setDeleting(true);
    try {
      // Откатываем изменения в остатках
      if (transaction.product_id) {
        if (transaction.variant_id) {
          const variantResult = await apiClient
            .from('product_variants')
            .select('stock_quantity')
            .eq('id', transaction.variant_id)
            .maybeSingle();
          const variant = variantResult.data;

          if (variant) {
            const newStock = variant.stock_quantity - transaction.quantity; // Откатываем изменение
            await apiClient
              .from('product_variants')
              .update({ stock_quantity: newStock })
              .eq('id', transaction.variant_id)
              .execute();
          }
        } else {
          const productResult = await apiClient
            .from('products')
            .select('stock_quantity')
            .eq('id', transaction.product_id)
            .maybeSingle();
          const product = productResult.data;

          if (product) {
            const newStock = product.stock_quantity - transaction.quantity; // Откатываем изменение
            await apiClient
              .from('products')
              .update({ stock_quantity: newStock })
              .eq('id', transaction.product_id)
              .execute();
          }
        }
      }

      // Удаляем транзакцию
      await apiClient
        .from('inventory_transactions')
        .delete()
        .eq('id', transaction.id)
        .execute();

      showToast('Проводка успешно удалена', 'success');
      loadDocument(); // Перезагружаем документ и транзакции
    } catch (error) {
      console.error('Error deleting transaction:', error);
      showToast('Ошибка при удалении проводки', 'error');
    } finally {
      setDeleting(false);
      setShowDeleteTransModal({ transaction: null });
    }
  }

  const filteredProducts = products.filter(
    product =>
      product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.sku.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const typeLabels = {
    inventory: 'Инвентаризация',
    receipt: 'Поступление',
    adjustment: 'Корректировка',
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </Layout>
    );
  }

  if (!document) {
    return (
      <Layout>
        <div className="text-center py-12">
          <p className="text-gray-500">Документ не найден</p>
        </div>
      </Layout>
    );
  }

  const isInventory = document.document_type === 'inventory';
  const isAdjustment = document.document_type === 'adjustment';
  const isReceipt = document.document_type === 'receipt';

  const isCompleted = isAdjustment || isReceipt
    ? (document.status === 'completed' || (document.completed_at != null))
    : (document.status === 'completed' || (document.completed_at != null) || transactions.length > 0);

  return (
    <Layout>
      <div className="space-y-6">
        <button
          onClick={() => navigate(isNewDocument ? '/inventory/documents' : '/inventory')}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition"
        >
          <ArrowLeft className="w-5 h-5" />
          {isNewDocument ? 'Назад к списку' : 'Назад к складскому учету'}
        </button>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-start justify-between mb-6">
            <div className="flex-1">
              <h1 className="text-2xl font-bold text-gray-900">
                {typeLabels[document.document_type as keyof typeof typeLabels]} №{document.document_number}
              </h1>
              <div className="flex items-center gap-4 mt-3 text-sm text-gray-600">
                <div className="flex items-center gap-1">
                  <Calendar className="w-4 h-4" />
                  <span>{new Date(document.created_at).toLocaleString('ru-RU')}</span>
                </div>
                {document.created_by_profile?.full_name && (
                  <div className="flex items-center gap-1">
                    <User className="w-4 h-4" />
                    <span>{document.created_by_profile.full_name}</span>
                  </div>
                )}
              </div>
              {isCompleted && (
                <div className="mt-2 inline-flex items-center gap-1 px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-medium">
                  <CheckCircle className="w-4 h-4" />
                  {isInventory ? 'Инвентаризация завершена' : 'Проведен'}
                </div>
              )}
              {isCompleted && document.completed_at && (
                <div className="mt-2 text-sm text-gray-600">
                  Завершено: {new Date(document.completed_at).toLocaleString('ru-RU')}
                </div>
              )}
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-sm text-gray-500">Всего позиций</div>
                <div className="text-3xl font-bold text-gray-900">
                  {isAdjustment || isReceipt
                    ? Math.max(transactions.length, document.total_items ?? 0)
                    : isCompleted
                      ? (document.total_items ?? 0)
                      : inventoryItems.length}
                </div>
              </div>
              {/* Кнопка удаления документа - для корректировки/поступления (завершённых) и для инвентаризации (черновик/в процессе) */}
              {((isAdjustment || isReceipt) && isCompleted) || (isInventory && !isCompleted) ? (
                <button
                  onClick={() => setShowDeleteDocModal(true)}
                  disabled={deleting}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  Удалить документ
                </button>
              ) : null}
            </div>
          </div>

          {document.notes && (
            <div className="bg-gray-50 rounded-lg p-4 mb-6">
              <div className="text-sm font-medium text-gray-700 mb-1">Примечания</div>
              <div className="text-gray-900">{document.notes}</div>
            </div>
          )}

          <div className="border-t border-gray-200 pt-6">
            {isAdjustment || isReceipt ? (
              <div>
                <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-4">
                  <Package className="w-5 h-5" />
                  Изменения остатков
                </h2>
                {(() => {
                  return null;
                })()}
                {transactions.length === 0 ? (
                  <div className="text-center py-8 text-gray-400">
                    <Package className="w-12 h-12 mx-auto mb-2" />
                    <p className="font-medium">Нет данных о транзакциях</p>
                    <p className="text-xs mt-2">Debug: {JSON.stringify({ count: transactions?.length, isArray: Array.isArray(transactions) })}</p>
                  </div>
                ) : (
                  <div>
                    <div className="border border-gray-200 rounded-lg overflow-hidden">
                      <table className="w-full">
                        <thead className="bg-gray-50 border-b border-gray-200">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Товар</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Артикул</th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Изменение</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Примечание</th>
                            {isCompleted && (
                              <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase w-32">Действия</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {transactions.map((transaction, index) => (
                            <tr key={transaction.id || `transaction-${index}`} className="hover:bg-gray-50">
                              <td className="px-4 py-3">
                                <div className="text-sm font-medium text-gray-900">
                                  {transaction.product?.name || 'Неизвестный товар'}
                                </div>
                                {transaction.variant && (
                                  <div className="text-xs text-gray-500 mt-1">
                                    {transaction.variant.name}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-600">
                                {transaction.product?.sku || '-'}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <span
                                  className={`text-sm font-bold ${
                                    transaction.quantity > 0 ? 'text-green-600' : 'text-red-600'
                                  }`}
                                >
                                  {transaction.quantity > 0 ? '+' : ''}
                                  {transaction.quantity} шт
                                </span>
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-600">
                                {transaction.notes || '-'}
                              </td>
                              {isCompleted && (
                                <td className="px-4 py-3 text-center">
                                  <button
                                    onClick={() => setShowDeleteTransModal({ transaction })}
                                    disabled={deleting}
                                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition disabled:opacity-50"
                                    title="Удалить проводку (откатить изменения)"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="mt-4 p-4 bg-blue-50 rounded-lg">
                      <div className="text-sm font-medium text-gray-700 mb-2">Сводка по корректировке</div>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="text-gray-600">Всего товаров изменено:</span>
                          <span className="ml-2 font-bold text-gray-900">{transactions.length}</span>
                        </div>
                        <div>
                          <span className="text-gray-600">Общее изменение:</span>
                          <span className={`ml-2 font-bold ${
                            transactions.reduce((sum, t) => sum + t.quantity, 0) > 0
                              ? 'text-green-600'
                              : 'text-red-600'
                          }`}>
                            {transactions.reduce((sum, t) => sum + t.quantity, 0) > 0 ? '+' : ''}
                            {transactions.reduce((sum, t) => sum + t.quantity, 0)} шт
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <Package className="w-5 h-5" />
                    {isCompleted ? 'Результаты инвентаризации' : 'Проведение инвентаризации'}
                  </h2>
                  {!isCompleted && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setShowScanModal(true)}
                        className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center gap-2"
                      >
                        <QrCode className="w-4 h-4" />
                        Сканировать QR
                      </button>
                      <button
                        onClick={() => setShowAddProduct(!showAddProduct)}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
                      >
                        <Plus className="w-4 h-4" />
                        Добавить товар
                      </button>
                    </div>
                  )}
                </div>

                {!isCompleted && showAddProduct && (
                  <div className="mb-6 bg-gray-50 rounded-lg p-4">
                    <div className="relative mb-3">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Поиск по названию или артикулу..."
                        className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                    <div className="max-h-64 overflow-y-auto space-y-1">
                      {filteredProducts.map((product) => (
                        <button
                          key={product.id}
                          onClick={() => addProductToInventory(product)}
                          className="w-full flex items-center justify-between px-3 py-2 hover:bg-white rounded-lg transition text-left"
                        >
                          <div className="flex-1">
                            <div className="font-medium text-gray-900">{product.name}</div>
                            <div className="text-sm text-gray-500">Артикул: {product.sku}</div>
                          </div>
                          <div className="text-sm text-gray-600">На складе: {product.stock_quantity} шт</div>
                        </button>
                      ))}
                      {filteredProducts.length === 0 && (
                        <div className="text-center py-4 text-gray-500">Товары не найдены</div>
                      )}
                    </div>
                  </div>
                )}

                {!isCompleted && inventoryItems.length > 0 && (
                  <div className="space-y-4 mb-6">
                    <div className="border border-gray-200 rounded-lg overflow-hidden">
                      <table className="w-full">
                        <thead className="bg-gray-50 border-b border-gray-200">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Товар</th>
                            <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Ожидается</th>
                            <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Факт</th>
                            <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Разница</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Примечание</th>
                            <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase w-20"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {inventoryItems.map((item) => (
                            <tr key={item.product_id} className="hover:bg-gray-50">
                              <td className="px-4 py-3">
                                <div className="font-medium text-gray-900">{item.product_name}</div>
                                <div className="text-sm text-gray-500">{item.product_sku}</div>
                              </td>
                              <td className="px-4 py-3 text-center">
                                <span className="font-medium text-gray-900">{item.expected_quantity}</span>
                              </td>
                              <td className="px-4 py-3">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  value={item.actual_quantity === '' ? '' : item.actual_quantity}
                                  onChange={(e) => {
                                    const v = e.target.value;
                                    if (v === '' || /^\d+$/.test(v)) {
                                      updateInventoryItem(item.product_id, 'actual_quantity', v === '' ? '' : parseInt(v, 10));
                                    }
                                  }}
                                  className="w-24 px-3 py-1 border border-gray-300 rounded-lg text-center focus:ring-2 focus:ring-blue-500"
                                />
                              </td>
                              <td className="px-4 py-3 text-center">
                                <span
                                  className={`font-bold ${
                                    item.difference > 0
                                      ? 'text-green-600'
                                      : item.difference < 0
                                      ? 'text-red-600'
                                      : 'text-gray-600'
                                  }`}
                                >
                                  {item.difference > 0 ? '+' : ''}
                                  {item.difference}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <input
                                  type="text"
                                  value={item.notes}
                                  onChange={(e) => updateInventoryItem(item.product_id, 'notes', e.target.value)}
                                  placeholder="Комментарий..."
                                  className="w-full px-3 py-1 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                                />
                              </td>
                              <td className="px-4 py-3 text-center">
                                <button
                                  onClick={() => removeInventoryItem(item.product_id)}
                                  className="text-red-600 hover:text-red-700 transition"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex justify-end">
                      <button
                        onClick={handleInventoryClick}
                        disabled={submitting}
                        className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 font-medium"
                      >
                        <CheckCircle className="w-5 h-5" />
                        {submitting ? 'Проведение...' : 'Провести инвентаризацию'}
                      </button>
                    </div>
                  </div>
                )}

                {!isCompleted && inventoryItems.length === 0 && (
                  <div className="text-center py-12 text-gray-400">
                    <Package className="w-16 h-16 mx-auto mb-3" />
                    <p className="text-lg font-medium">Добавьте товары для инвентаризации</p>
                    <p className="text-sm mt-1">Нажмите "Добавить товар" чтобы начать</p>
                  </div>
                )}

                {isCompleted && (
                  <div className="space-y-2">
                    {transactions.length === 0 ? (
                      <div className="text-center py-8 bg-green-50 rounded-lg">
                        <CheckCircle className="w-12 h-12 mx-auto mb-2 text-green-600" />
                        <p className="text-green-800 font-medium">Расхождений не обнаружено</p>
                        <p className="text-sm text-green-600 mt-1">Все товары соответствуют учетным данным</p>
                      </div>
                    ) : (
                      <div className="border border-gray-200 rounded-lg overflow-hidden">
                        <table className="w-full">
                          <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Товар</th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Артикул</th>
                              <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Изменение</th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Примечание</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-200">
                            {transactions.map((transaction, index) => (
                              <tr key={transaction.id || `transaction-${index}`} className="hover:bg-gray-50">
                                <td className="px-4 py-3">
                                  <div className="text-sm font-medium text-gray-900">
                                    {transaction.product?.name || 'Неизвестный товар'}
                                  </div>
                                  {transaction.variant && (
                                    <div className="text-xs text-gray-500 mt-1">
                                      {transaction.variant.name}
                                    </div>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-600">
                                  {transaction.product?.sku || '-'}
                                </td>
                                <td className="px-4 py-3 text-right">
                                    <span
                                      className={`text-sm font-bold ${
                                        transaction.quantity > 0 ? 'text-green-600' : 'text-red-600'
                                      }`}
                                    >
                                      {transaction.quantity > 0 ? '+' : ''}
                                      {transaction.quantity} шт
                                    </span>
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-600">
                                  {transaction.notes || '-'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {showScanModal && documentId && (
        <InventoryScanModal
          documentId={documentId}
          onClose={() => setShowScanModal(false)}
          onProductAdded={(product, actualQty, notes) => {
            const newItem = {
              product_id: product.id,
              product_name: product.name,
              product_sku: product.sku,
              expected_quantity: product.stock_quantity,
              actual_quantity: actualQty,
              difference: actualQty - product.stock_quantity,
              notes: notes || '',
            };
            setInventoryItems([...inventoryItems, newItem]);
          }}
          existingItems={inventoryItems.map(item => ({ product_id: item.product_id }))}
        />
      )}

      <ConfirmModal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        onConfirm={handleSubmitInventory}
        title="Завершение инвентаризации"
        message="После завершения будет создан документ корректировки, и остатки товаров будут обновлены в соответствии с фактическими данными. Продолжить?"
        confirmText="Да, завершить"
        cancelText="Отменить"
        type="warning"
      />

      {/* Модальное окно подтверждения удаления документа */}
      <ConfirmModal
        isOpen={showDeleteDocModal}
        onClose={() => setShowDeleteDocModal(false)}
        onConfirm={handleDeleteDocument}
        title={isNewDocument ? 'Отменить инвентаризацию?' : 'Удалить документ?'}
        message={isNewDocument
          ? 'Несохранённые данные будут потеряны. Вернуться к списку?'
          : 'Все проводки будут удалены, а изменения в остатках откатятся. Это действие нельзя отменить.'}
        confirmText={isNewDocument ? 'Да, отменить' : 'Да, удалить'}
        cancelText="Отменить"
        type="danger"
      />

      {/* Модальное окно подтверждения удаления транзакции */}
      <ConfirmModal
        isOpen={showDeleteTransModal.transaction !== null}
        onClose={() => setShowDeleteTransModal({ transaction: null })}
        onConfirm={() => showDeleteTransModal.transaction && handleDeleteTransaction(showDeleteTransModal.transaction)}
        title="Удалить проводку?"
        message={`Изменение остатков для товара "${showDeleteTransModal.transaction?.product?.name || 'неизвестный'}" будет откачено. Это действие нельзя отменить.`}
        confirmText="Да, удалить"
        cancelText="Отменить"
        type="danger"
      />
    </Layout>
  );
}
