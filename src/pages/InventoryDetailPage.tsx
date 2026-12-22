import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, Search, Edit, Trash2, CheckCircle, Save, X, AlertCircle } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import { useAuth } from '../contexts/AuthContext';
import Layout from '../components/Layout';
import InventoryScanModal from '../components/InventoryScanModal';
import ConfirmModal from '../components/ConfirmModal';

interface InventoryDocument {
  id: string;
  document_number: string;
  status: string;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  notes: string | null;
  related_document_id: string | null;
}

interface InventoryItem {
  id: string;
  product_id: string;
  expected_quantity: number;
  actual_quantity: number | null;
  difference: number | null;
  notes: string | null;
  products: {
    name: string;
    sku: string;
  };
}

export default function InventoryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { store } = useStore();
  const { profile } = useAuth();
  const [document, setDocument] = useState<InventoryDocument | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showScanModal, setShowScanModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'diff' | 'shortage' | 'surplus'>('all');
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editQuantity, setEditQuantity] = useState('');
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    if (id) {
      loadDocument();
      loadItems();
    }
  }, [id]);

  const loadDocument = async () => {
    if (!id) return;

    try {
      const { data, error } = await apiClient
        .from('inventory_documents')
        .select('*')
        .eq('id', id)
        .single()
        .execute();

      if (error) throw error;
      setDocument(data);
    } catch (error) {
      console.error('Error loading document:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadItems = async () => {
    if (!id) return;

    try {
      const { data, error } = await apiClient
        .from('inventory_document_items')
        .select(`
          *,
          products (name, sku)
        `)
        .eq('document_id', id)
        .order('scanned_at', { ascending: false })
        .execute();

      if (error) throw error;
      setItems(data || []);

      await apiClient
        .from('inventory_documents')
        .update({ total_items: data?.length || 0 })
        .eq('id', id)
        .execute();
    } catch (error) {
      console.error('Error loading items:', error);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!confirm('Удалить товар из документа?')) return;

    try {
      const { error } = await apiClient
        .from('inventory_document_items')
        .delete()
        .eq('id', itemId)
        .execute();

      if (error) throw error;
      await loadItems();
    } catch (error) {
      console.error('Error deleting item:', error);
      alert('Ошибка при удалении');
    }
  };

  const handleEditItem = (item: InventoryItem) => {
    setEditingItem(item.id);
    setEditQuantity(String(item.actual_quantity || ''));
  };

  const handleSaveEdit = async (itemId: string) => {
    const qty = parseFloat(editQuantity);
    if (isNaN(qty) || qty < 0) {
      alert('Введите корректное количество');
      return;
    }

    try {
      const { error } = await apiClient
        .from('inventory_document_items')
        .update({ actual_quantity: qty })
        .eq('id', itemId)
        .execute();

      if (error) throw error;

      setEditingItem(null);
      setEditQuantity('');
      await loadItems();
    } catch (error) {
      console.error('Error updating item:', error);
      alert('Ошибка при сохранении');
    }
  };

  const handleComplete = async () => {
    if (!document || !id || !store) return;

    const itemsWithoutQty = items.filter(item => item.actual_quantity === null);
    if (itemsWithoutQty.length > 0) {
      alert(`Есть товары без фактического количества (${itemsWithoutQty.length} шт). Пожалуйста, укажите фактическое количество для всех товаров.`);
      setShowCompleteModal(false);
      return;
    }

    setCompleting(true);

    try {
      const itemsWithDifference = items.filter(item =>
        item.difference !== null && item.difference !== 0
      );

      const adjustmentNumber = `КОР-${String(Date.now()).slice(-5)}`;

      const { data: adjustmentDoc, error: docError } = await apiClient
        .from('inventory_documents')
        .insert({
          store_id: store.id,
          document_type: 'adjustment',
          document_number: adjustmentNumber,
          status: 'completed',
          notes: `Основание: Инвентаризация ${document.document_number}`,
          total_items: itemsWithDifference.length,
          created_by: profile?.id,
        })
        .select('*')
        .single()
        .execute();

      if (docError) throw docError;

      const adjustmentItems = itemsWithDifference.map(item => ({
        document_id: adjustmentDoc.id,
        product_id: item.product_id,
        expected_quantity: item.expected_quantity,
        actual_quantity: item.actual_quantity,
      }));

      const { error: itemsError } = await apiClient
        .from('inventory_document_items')
        .insert(adjustmentItems)
        .execute();

      if (itemsError) throw itemsError;

      for (const item of itemsWithDifference) {
        const { error: updateError } = await apiClient
          .from('products')
          .update({ stock_quantity: item.actual_quantity })
          .eq('id', item.product_id)
          .execute();

        if (updateError) throw updateError;

        const { error: transError } = await apiClient
          .from('inventory_transactions')
          .insert({
            store_id: store.id,
            product_id: item.product_id,
            quantity: item.difference,
            type: 'adjustment',
            notes: `Инвентаризация ${document.document_number}`,
            reference_id: adjustmentDoc.id,
            reference_type: 'document',
          })
          .execute();

        if (transError) throw transError;
      }

      const { error: updateDocError } = await apiClient
        .from('inventory_documents')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
          related_document_id: adjustmentDoc.id,
        })
        .eq('id', id)
        .execute();

      if (updateDocError) throw updateDocError;

      navigate('/inventory/documents');
    } catch (error) {
      console.error('Error completing inventory:', error);
      alert('Ошибка при завершении инвентаризации');
    } finally {
      setCompleting(false);
      setShowCompleteModal(false);
    }
  };

  const filteredItems = items.filter(item => {
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      if (!item.products.name.toLowerCase().includes(query) &&
          !item.products.sku.toLowerCase().includes(query)) {
        return false;
      }
    }

    if (filter === 'diff') return item.difference !== null && item.difference !== 0;
    if (filter === 'shortage') return item.difference !== null && item.difference < 0;
    if (filter === 'surplus') return item.difference !== null && item.difference > 0;

    return true;
  });

  const stats = {
    total: items.length,
    withDifference: items.filter(i => i.difference !== null && i.difference !== 0).length,
    shortage: items.filter(i => i.difference !== null && i.difference < 0).length,
    surplus: items.filter(i => i.difference !== null && i.difference > 0).length,
  };

  const canEdit = document?.status !== 'completed' && document?.status !== 'cancelled';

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
        <div className="p-6 text-center">
          <p className="text-gray-600">Документ не найден</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-4 md:p-6 max-w-7xl mx-auto">
        <div className="mb-6">
          <button
            onClick={() => navigate('/inventory/documents')}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-4"
          >
            <ArrowLeft className="w-5 h-5" />
            Назад к списку
          </button>

          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900 mb-1">
                {document.document_number}
              </h1>
              <p className="text-gray-600">
                {new Date(document.created_at).toLocaleDateString('ru-RU', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>

            {canEdit && (
              <button
                onClick={() => setShowScanModal(true)}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium"
              >
                <Camera className="w-5 h-5" />
                <span>Сканировать</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <p className="text-sm text-gray-600 mb-1">Всего товаров</p>
            <p className="text-2xl font-bold text-gray-900">{stats.total}</p>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <p className="text-sm text-gray-600 mb-1">Расхождений</p>
            <p className="text-2xl font-bold text-blue-600">{stats.withDifference}</p>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <p className="text-sm text-gray-600 mb-1">Недостача</p>
            <p className="text-2xl font-bold text-red-600">{stats.shortage}</p>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <p className="text-sm text-gray-600 mb-1">Излишки</p>
            <p className="text-2xl font-bold text-green-600">{stats.surplus}</p>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-6 p-4">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                type="text"
                placeholder="Поиск по названию или артикулу..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto">
              <button
                onClick={() => setFilter('all')}
                className={`px-4 py-2 rounded-lg font-medium whitespace-nowrap transition ${
                  filter === 'all'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Все
              </button>
              <button
                onClick={() => setFilter('diff')}
                className={`px-4 py-2 rounded-lg font-medium whitespace-nowrap transition ${
                  filter === 'diff'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Расхождения
              </button>
              <button
                onClick={() => setFilter('shortage')}
                className={`px-4 py-2 rounded-lg font-medium whitespace-nowrap transition ${
                  filter === 'shortage'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Недостача
              </button>
              <button
                onClick={() => setFilter('surplus')}
                className={`px-4 py-2 rounded-lg font-medium whitespace-nowrap transition ${
                  filter === 'surplus'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Излишки
              </button>
            </div>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <p className="text-gray-600">
              {items.length === 0 ? 'Начните сканирование товаров' : 'Товары не найдены'}
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left p-4 text-sm font-semibold text-gray-900">Артикул</th>
                    <th className="text-left p-4 text-sm font-semibold text-gray-900">Наименование</th>
                    <th className="text-center p-4 text-sm font-semibold text-gray-900">Учёт</th>
                    <th className="text-center p-4 text-sm font-semibold text-gray-900">Факт</th>
                    <th className="text-center p-4 text-sm font-semibold text-gray-900">Разница</th>
                    {canEdit && <th className="text-center p-4 text-sm font-semibold text-gray-900">Действия</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredItems.map((item) => (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="p-4 text-sm text-gray-900 font-mono">{item.products.sku}</td>
                      <td className="p-4 text-sm text-gray-900">{item.products.name}</td>
                      <td className="p-4 text-sm text-center text-gray-900">{item.expected_quantity}</td>
                      <td className="p-4 text-sm text-center">
                        {editingItem === item.id ? (
                          <input
                            type="number"
                            value={editQuantity}
                            onChange={(e) => setEditQuantity(e.target.value)}
                            className="w-20 px-2 py-1 border border-blue-500 rounded text-center"
                            autoFocus
                          />
                        ) : (
                          <span className="text-gray-900">{item.actual_quantity ?? '-'}</span>
                        )}
                      </td>
                      <td className="p-4 text-sm text-center">
                        {item.difference !== null && item.difference !== 0 ? (
                          <span className={`inline-flex items-center gap-1 font-semibold ${
                            item.difference > 0 ? 'text-green-600' : 'text-red-600'
                          }`}>
                            {item.difference > 0 ? '+' : ''}{item.difference}
                            {item.difference > 0 ? ' 🟢' : ' 🔴'}
                          </span>
                        ) : (
                          <span className="text-gray-500">-</span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="p-4">
                          <div className="flex items-center justify-center gap-2">
                            {editingItem === item.id ? (
                              <>
                                <button
                                  onClick={() => handleSaveEdit(item.id)}
                                  className="p-1.5 text-green-600 hover:bg-green-50 rounded transition"
                                  title="Сохранить"
                                >
                                  <CheckCircle className="w-5 h-5" />
                                </button>
                                <button
                                  onClick={() => {
                                    setEditingItem(null);
                                    setEditQuantity('');
                                  }}
                                  className="p-1.5 text-gray-600 hover:bg-gray-100 rounded transition"
                                  title="Отмена"
                                >
                                  <X className="w-5 h-5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  onClick={() => handleEditItem(item)}
                                  className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition"
                                  title="Редактировать"
                                >
                                  <Edit className="w-5 h-5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteItem(item.id)}
                                  className="p-1.5 text-red-600 hover:bg-red-50 rounded transition"
                                  title="Удалить"
                                >
                                  <Trash2 className="w-5 h-5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {canEdit && items.length > 0 && (
          <div className="flex justify-end gap-3 mt-6">
            <button
              onClick={() => navigate('/inventory/documents')}
              className="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition font-medium"
            >
              Сохранить черновик
            </button>
            <button
              onClick={() => {
                setShowCompleteModal(true);
              }}
              className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-medium flex items-center gap-2"
            >
              <CheckCircle className="w-5 h-5" />
              Завершить инвентаризацию
            </button>
          </div>
        )}

        {!canEdit && document.status === 'completed' && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 mt-6">
            <div className="flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-semibold text-green-900 mb-1">Инвентаризация завершена</h3>
                <p className="text-sm text-green-800">
                  {document.completed_at && `Завершено: ${new Date(document.completed_at).toLocaleString('ru-RU')}`}
                </p>
                {document.related_document_id && (
                  <button
                    onClick={() => navigate(`/inventory/documents/${document.related_document_id}`)}
                    className="mt-2 text-sm text-green-700 hover:text-green-900 underline"
                  >
                    Посмотреть документ корректировки →
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {showScanModal && (
        <InventoryScanModal
          documentId={document.id}
          onClose={() => setShowScanModal(false)}
          onProductAdded={() => {
            loadItems();
            setShowScanModal(true);
          }}
          existingItems={items}
        />
      )}

      {showCompleteModal && (
        <ConfirmModal
          title="Завершить инвентаризацию?"
          message={
            <div className="space-y-2">
              <p>Будет создан документ корректировки остатков:</p>
              <ul className="list-disc list-inside text-sm space-y-1 mt-2">
                <li>Товаров с расхождениями: {stats.withDifference}</li>
                <li>Недостача: {stats.shortage} товаров</li>
                <li>Излишки: {stats.surplus} товаров</li>
              </ul>
              {stats.withDifference === 0 && (
                <div className="bg-blue-50 border border-blue-200 rounded p-3 mt-3">
                  <p className="text-sm text-blue-900">Расхождений не обнаружено</p>
                </div>
              )}
            </div>
          }
          type="success"
          onConfirm={handleComplete}
          onCancel={() => setShowCompleteModal(false)}
          confirmText="Завершить"
          cancelText="Отмена"
          loading={completing}
        />
      )}
    </Layout>
  );
}
