import { useState } from 'react';
import { X, Plus, Trash2, ChevronRight, ChevronDown, Edit3, Save, XCircle } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import { Database } from '../lib/database.types';
import ConfirmModal from './ConfirmModal';

type Category = Database['public']['Tables']['categories']['Row'];

interface CategoryModalProps {
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}

export default function CategoryModal({
  categories,
  onClose,
  onSaved,
}: CategoryModalProps) {
  const { store } = useStore();
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryPrefix, setNewCategoryPrefix] = useState('');
  const [parentCategory, setParentCategory] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [errorModal, setErrorModal] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' });
  const [confirmDeleteModal, setConfirmDeleteModal] = useState<{ isOpen: boolean; categoryId: string | null; productsCount: number }>({ isOpen: false, categoryId: null, productsCount: 0 });
  const [editingCategory, setEditingCategory] = useState<{ id: string; name: string; prefix: string; parent_id: string | null } | null>(null);

  const parentCategories = categories.filter((cat) => !cat.parent_id);
  const getSubcategories = (parentId: string) =>
    categories.filter((cat) => cat.parent_id === parentId);

  async function handleAdd() {
    if (!store?.id || !newCategoryName.trim()) return;

    // Валидация префикса: только заглавные латинские буквы, максимум 10 символов
    const prefix = newCategoryPrefix.trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (prefix.length > 10) {
      setErrorModal({ isOpen: true, message: 'Префикс не должен превышать 10 символов' });
      return;
    }

    setLoading(true);
    try {
      const { error } = await apiClient.from('categories').insert({
        store_id: store.id,
        name: newCategoryName.trim(),
        prefix: prefix || null,
        parent_id: parentCategory || null,
        sort_order: categories.length,
      }).execute();

      if (error) throw error;
      setNewCategoryName('');
      setNewCategoryPrefix('');
      setParentCategory('');
      onSaved();
    } catch (error) {
      console.error('Error adding category:', error);
      setErrorModal({ isOpen: true, message: 'Ошибка при добавлении категории' });
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(categoryId: string) {
    const hasSubcategories = categories.some(cat => cat.parent_id === categoryId);

    if (hasSubcategories) {
      setErrorModal({ isOpen: true, message: 'Невозможно удалить категорию с подкатегориями. Сначала удалите подкатегории.' });
      return;
    }

    // Проверяем количество товаров в категории
    try {
      const { count, error } = await apiClient
        .from('products')
        .select('*', { count: 'exact', head: true })
        .eq('category_id', categoryId)
        .execute();

      const productsCount = count || 0;
      setConfirmDeleteModal({ isOpen: true, categoryId, productsCount });
    } catch (error) {
      console.error('Error checking products count:', error);
      setConfirmDeleteModal({ isOpen: true, categoryId, productsCount: 0 });
    }
  }

  function handleEdit(category: Category) {
    setEditingCategory({
      id: category.id,
      name: category.name,
      prefix: category.prefix || '',
      parent_id: category.parent_id,
    });
  }

  function cancelEdit() {
    setEditingCategory(null);
  }

  async function handleSaveEdit() {
    if (!editingCategory || !editingCategory.name.trim()) return;

    // Валидация префикса: только заглавные латинские буквы, максимум 10 символов
    const prefix = editingCategory.prefix.trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (prefix.length > 10) {
      setErrorModal({ isOpen: true, message: 'Префикс не должен превышать 10 символов' });
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await apiClient
        .from('categories')
        .update({
          name: editingCategory.name.trim(),
          prefix: prefix || null,
          parent_id: editingCategory.parent_id || null,
        })
        .eq('id', editingCategory.id)
        .execute();

      if (error) throw error;
      
      setEditingCategory(null);
      onSaved();
    } catch (error: any) {
      console.error('Error updating category:', error);
      const errorMessage = error?.message || error?.error?.message || 'Ошибка при обновлении категории';
      setErrorModal({ isOpen: true, message: errorMessage });
    } finally {
      setLoading(false);
    }
  }

  async function confirmDelete() {
    if (!confirmDeleteModal.categoryId) return;
    const categoryId = confirmDeleteModal.categoryId;
    setConfirmDeleteModal({ isOpen: false, categoryId: null, productsCount: 0 });

    try {
      // Сначала обновляем товары, устанавливая category_id = null
      if (confirmDeleteModal.productsCount > 0) {
        const { error: updateError } = await apiClient
          .from('products')
          .update({ category_id: null })
          .eq('category_id', categoryId)
          .execute();

        if (updateError) {
          console.error('Error updating products:', updateError);
          setErrorModal({ isOpen: true, message: 'Ошибка при обновлении товаров категории' });
          return;
        }
      }

      // Затем удаляем категорию
      const { error } = await apiClient.from('categories').delete().eq('id', categoryId).execute();
      if (error) {
        // Проверяем, не связана ли ошибка с наличием подкатегорий
        const errorMessage = error.message || String(error);
        if (errorMessage.includes('foreign key') || errorMessage.includes('constraint') || errorMessage.includes('подкатегори')) {
          setErrorModal({ isOpen: true, message: 'Невозможно удалить категорию с подкатегориями. Сначала удалите подкатегории.' });
        } else {
          throw error;
        }
        return;
      }
      onSaved();
    } catch (error: any) {
      console.error('Error deleting category:', error);
      const errorMessage = error?.message || String(error);
      if (errorMessage.includes('подкатегори') || errorMessage.includes('subcategor')) {
        setErrorModal({ isOpen: true, message: 'Невозможно удалить категорию с подкатегориями. Сначала удалите подкатегории.' });
      } else {
        setErrorModal({ isOpen: true, message: 'Ошибка при удалении категории' });
      }
    }
  }

  function toggleExpanded(categoryId: string) {
    const newExpanded = new Set(expandedCategories);
    if (newExpanded.has(categoryId)) {
      newExpanded.delete(categoryId);
    } else {
      newExpanded.add(categoryId);
    }
    setExpandedCategories(newExpanded);
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="border-b border-gray-200 px-6 py-4 flex items-center justify-between sticky top-0 bg-white">
          <h2 className="text-xl font-bold text-gray-900">Управление категориями</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h3 className="font-semibold text-blue-900 mb-3">Добавить категорию</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Название категории
                </label>
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Например: Электроника"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                  onKeyPress={(e) => e.key === 'Enter' && handleAdd()}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Префикс артикула (латинские заглавные буквы, до 10 символов)
                </label>
                <input
                  type="text"
                  value={newCategoryPrefix}
                  onChange={(e) => {
                    // Разрешаем только латинские буквы, автоматически преобразуем в заглавные
                    const value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '');
                    setNewCategoryPrefix(value);
                  }}
                  placeholder="Например: ELEC"
                  maxLength={10}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Префикс будет использоваться для генерации артикулов товаров этой категории (например: ELEC001, ELEC002)
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Родительская категория (необязательно)
                </label>
                <select
                  value={parentCategory}
                  onChange={(e) => setParentCategory(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                >
                  <option value="">Создать основную категорию</option>
                  {parentCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  {parentCategory ? 'Будет создана подкатегория' : 'Будет создана основная категория'}
                </p>
              </div>
              <button
                onClick={handleAdd}
                disabled={loading || !newCategoryName.trim()}
                className="w-full px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50 flex items-center justify-center gap-2 font-medium"
              >
                <Plus className="w-5 h-5" />
                Добавить категорию
              </button>
            </div>
          </div>

          <div>
            <h3 className="font-semibold text-gray-900 mb-3">Существующие категории</h3>
            {categories.length === 0 ? (
              <div className="text-center py-8 text-gray-500 border border-gray-200 rounded-lg">
                Категории отсутствуют
              </div>
            ) : (
              <div className="space-y-1">
                {parentCategories.map((parent) => {
                  const subcats = getSubcategories(parent.id);
                  const isExpanded = expandedCategories.has(parent.id);

                  return (
                    <div key={parent.id}>
                      {editingCategory?.id === parent.id ? (
                        <div className="p-3 border border-blue-300 rounded-lg bg-blue-50 space-y-3">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Название категории
                            </label>
                            <input
                              type="text"
                              value={editingCategory.name}
                              onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                              onKeyPress={(e) => e.key === 'Enter' && handleSaveEdit()}
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Префикс артикула
                            </label>
                            <input
                              type="text"
                              value={editingCategory.prefix}
                              onChange={(e) => {
                                const value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '');
                                setEditingCategory({ ...editingCategory, prefix: value });
                              }}
                              maxLength={10}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Родительская категория
                            </label>
                            <select
                              value={editingCategory.parent_id || ''}
                              onChange={(e) => setEditingCategory({ ...editingCategory, parent_id: e.target.value || null })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                            >
                              <option value="">Основная категория</option>
                              {parentCategories
                                .filter(cat => {
                                  // Исключаем саму категорию и все её подкатегории
                                  if (cat.id === parent.id) return false;
                                  // Исключаем все подкатегории текущей категории
                                  const subcatIds = getSubcategories(parent.id).map(sc => sc.id);
                                  return !subcatIds.includes(cat.id);
                                })
                                .map((cat) => (
                                  <option key={cat.id} value={cat.id}>
                                    {cat.name}
                                  </option>
                                ))}
                            </select>
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={handleSaveEdit}
                              disabled={loading || !editingCategory.name.trim()}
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
                        <div className="flex items-center gap-2 p-3 border border-gray-200 rounded-lg hover:bg-gray-50">
                          {subcats.length > 0 && (
                            <button
                              onClick={() => toggleExpanded(parent.id)}
                              className="p-1 hover:bg-gray-200 rounded"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-gray-600" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-gray-600" />
                              )}
                            </button>
                          )}
                          <span className="flex-1 font-semibold text-gray-900 ml-1">
                            {parent.name}
                          </span>
                          {subcats.length > 0 && (
                            <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">
                              {subcats.length} {subcats.length === 1 ? 'подкатегория' : 'подкатегорий'}
                            </span>
                          )}
                          <button
                            onClick={() => handleEdit(parent)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                            title="Редактировать категорию"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(parent.id)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                            title="Удалить категорию"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      {isExpanded && subcats.length > 0 && (
                        <div className="ml-8 mt-1 space-y-1">
                          {subcats.map((subcat) => (
                            editingCategory?.id === subcat.id ? (
                              <div key={subcat.id} className="p-3 border border-blue-300 rounded-lg bg-blue-50 space-y-3">
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Название категории
                                  </label>
                                  <input
                                    type="text"
                                    value={editingCategory.name}
                                    onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                                    onKeyPress={(e) => e.key === 'Enter' && handleSaveEdit()}
                                  />
                                </div>
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Префикс артикула
                                  </label>
                                  <input
                                    type="text"
                                    value={editingCategory.prefix}
                                    onChange={(e) => {
                                      const value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '');
                                      setEditingCategory({ ...editingCategory, prefix: value });
                                    }}
                                    maxLength={10}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Родительская категория
                                  </label>
                                  <select
                                    value={editingCategory.parent_id || ''}
                                    onChange={(e) => setEditingCategory({ ...editingCategory, parent_id: e.target.value || null })}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                                  >
                                    <option value="">Основная категория</option>
                                    {parentCategories.map((cat) => (
                                      <option key={cat.id} value={cat.id}>
                                        {cat.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="flex gap-2">
                                  <button
                                    onClick={handleSaveEdit}
                                    disabled={loading || !editingCategory.name.trim()}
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
                                key={subcat.id}
                                className="flex items-center justify-between p-3 border border-gray-200 rounded-lg hover:bg-gray-50 bg-gray-50"
                              >
                                <span className="text-gray-800">
                                  {subcat.name}
                                </span>
                                <div className="flex gap-1">
                                  <button
                                    onClick={() => handleEdit(subcat)}
                                    className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition"
                                    title="Редактировать подкатегорию"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDelete(subcat.id)}
                                    className="p-2 text-red-600 hover:bg-red-100 rounded-lg transition"
                                    title="Удалить подкатегорию"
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
                  );
                })}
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
        onClose={() => setConfirmDeleteModal({ isOpen: false, categoryId: null, productsCount: 0 })}
        onCancel={() => setConfirmDeleteModal({ isOpen: false, categoryId: null, productsCount: 0 })}
        onConfirm={confirmDelete}
        title="Удаление категории"
        message={
          confirmDeleteModal.productsCount > 0
            ? `В этой категории находится ${confirmDeleteModal.productsCount} ${confirmDeleteModal.productsCount === 1 ? 'товар' : confirmDeleteModal.productsCount < 5 ? 'товара' : 'товаров'}. После удаления категории эти товары станут товарами без категории.\n\nВы уверены, что хотите продолжить?`
            : 'Вы действительно хотите удалить эту категорию?'
        }
        confirmText="Да, удалить"
        cancelText="Отмена"
        type="warning"
      />
    </div>
  );
}
