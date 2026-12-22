import { useState } from 'react';
import { X, Plus, Trash2, Edit3, Save, XCircle } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import { Brand } from '../types';
import ConfirmModal from './ConfirmModal';

interface BrandModalProps {
  brands: Brand[];
  onClose: () => void;
  onSaved: () => void;
}

export default function BrandModal({
  brands,
  onClose,
  onSaved,
}: BrandModalProps) {
  const { store } = useStore();
  const [newBrandName, setNewBrandName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorModal, setErrorModal] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' });
  const [confirmDeleteModal, setConfirmDeleteModal] = useState<{ isOpen: boolean; brandId: string | null; productsCount: number }>({ isOpen: false, brandId: null, productsCount: 0 });
  const [editingBrand, setEditingBrand] = useState<{ id: string; name: string } | null>(null);

  async function handleAdd() {
    if (!store?.id || !newBrandName.trim()) return;

    setLoading(true);
    try {
      const { error } = await apiClient.from('brands').insert({
        store_id: store.id,
        name: newBrandName.trim(),
        sort_order: brands.length,
      }).execute();

      if (error) throw error;
      setNewBrandName('');
      onSaved();
    } catch (error) {
      console.error('Error adding brand:', error);
      setErrorModal({ isOpen: true, message: 'Ошибка при добавлении бренда' });
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(brandId: string) {
    // Проверяем количество товаров с этим брендом
    try {
      const { count, error } = await apiClient
        .from('products')
        .select('*', { count: 'exact', head: true })
        .eq('brand_id', brandId)
        .execute();

      const productsCount = count || 0;
      setConfirmDeleteModal({ isOpen: true, brandId, productsCount });
    } catch (error) {
      console.error('Error checking products count:', error);
      setConfirmDeleteModal({ isOpen: true, brandId, productsCount: 0 });
    }
  }

  function handleEdit(brand: Brand) {
    setEditingBrand({
      id: brand.id,
      name: brand.name,
    });
  }

  function cancelEdit() {
    setEditingBrand(null);
  }

  async function handleSaveEdit() {
    if (!editingBrand || !editingBrand.name.trim()) return;

    setLoading(true);
    try {
      const { error } = await apiClient
        .from('brands')
        .update({
          name: editingBrand.name.trim(),
        })
        .eq('id', editingBrand.id)
        .execute();

      if (error) throw error;
      
      setEditingBrand(null);
      onSaved();
    } catch (error: any) {
      console.error('Error updating brand:', error);
      const errorMessage = error?.message || error?.error?.message || 'Ошибка при обновлении бренда';
      setErrorModal({ isOpen: true, message: errorMessage });
    } finally {
      setLoading(false);
    }
  }

  async function confirmDelete() {
    if (!confirmDeleteModal.brandId) return;
    const brandId = confirmDeleteModal.brandId;
    setConfirmDeleteModal({ isOpen: false, brandId: null, productsCount: 0 });

    try {
      // Сначала обновляем товары, устанавливая brand_id = null
      if (confirmDeleteModal.productsCount > 0) {
        const { error: updateError } = await apiClient
          .from('products')
          .update({ brand_id: null })
          .eq('brand_id', brandId)
          .execute();

        if (updateError) {
          console.error('Error updating products:', updateError);
          setErrorModal({ isOpen: true, message: 'Ошибка при обновлении товаров бренда' });
          return;
        }
      }

      // Затем удаляем бренд
      const { error } = await apiClient.from('brands').delete().eq('id', brandId).execute();
      if (error) throw error;
      onSaved();
    } catch (error: any) {
      console.error('Error deleting brand:', error);
      setErrorModal({ isOpen: true, message: 'Ошибка при удалении бренда' });
    }
  }

  const sortedBrands = [...brands].sort((a, b) => a.sort_order - b.sort_order);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="border-b border-gray-200 px-6 py-4 flex items-center justify-between sticky top-0 bg-white">
          <h2 className="text-xl font-bold text-gray-900">Управление брендами</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h3 className="font-semibold text-blue-900 mb-3">Добавить бренд</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Название бренда
                </label>
                <input
                  type="text"
                  value={newBrandName}
                  onChange={(e) => setNewBrandName(e.target.value)}
                  placeholder="Например: Samsung"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                  onKeyPress={(e) => e.key === 'Enter' && handleAdd()}
                />
              </div>
              <button
                onClick={handleAdd}
                disabled={loading || !newBrandName.trim()}
                className="w-full px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50 flex items-center justify-center gap-2 font-medium"
              >
                <Plus className="w-5 h-5" />
                Добавить бренд
              </button>
            </div>
          </div>

          <div>
            <h3 className="font-semibold text-gray-900 mb-3">Существующие бренды</h3>
            {sortedBrands.length === 0 ? (
              <div className="text-center py-8 text-gray-500 border border-gray-200 rounded-lg">
                Бренды отсутствуют
              </div>
            ) : (
              <div className="space-y-2">
                {sortedBrands.map((brand) => (
                  editingBrand?.id === brand.id ? (
                    <div key={brand.id} className="p-3 border border-blue-300 rounded-lg bg-blue-50 space-y-3">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Название бренда
                        </label>
                        <input
                          type="text"
                          value={editingBrand.name}
                          onChange={(e) => setEditingBrand({ ...editingBrand, name: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                          onKeyPress={(e) => e.key === 'Enter' && handleSaveEdit()}
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={handleSaveEdit}
                          disabled={loading || !editingBrand.name.trim()}
                          className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50 flex items-center justify-center gap-2 font-medium"
                        >
                          <Save className="w-4 h-4" />
                          Сохранить
                        </button>
                        <button
                          onClick={cancelEdit}
                          disabled={loading}
                          className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition disabled:opacity-50 flex items-center justify-center gap-2 font-medium"
                        >
                          <XCircle className="w-4 h-4" />
                          Отмена
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      key={brand.id}
                      className="flex items-center justify-between p-3 border border-gray-200 rounded-lg hover:bg-gray-50"
                    >
                      <span className="font-medium text-gray-900">
                        {brand.name}
                      </span>
                      <div className="flex gap-1">
                        <button
                          onClick={() => handleEdit(brand)}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                          title="Редактировать бренд"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(brand.id)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                          title="Удалить бренд"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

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

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmDeleteModal.isOpen}
        onClose={() => setConfirmDeleteModal({ isOpen: false, brandId: null, productsCount: 0 })}
        onCancel={() => setConfirmDeleteModal({ isOpen: false, brandId: null, productsCount: 0 })}
        onConfirm={confirmDelete}
        title="Удаление бренда"
        message={
          confirmDeleteModal.productsCount > 0
            ? `У ${confirmDeleteModal.productsCount} ${confirmDeleteModal.productsCount === 1 ? 'товара' : confirmDeleteModal.productsCount < 5 ? 'товаров' : 'товаров'} указан этот бренд. После удаления бренда эти товары станут товарами без бренда.\n\nВы уверены, что хотите продолжить?`
            : 'Вы действительно хотите удалить этот бренд?'
        }
        confirmText="Да, удалить"
        cancelText="Отмена"
        type="warning"
      />
    </div>
  );
}

