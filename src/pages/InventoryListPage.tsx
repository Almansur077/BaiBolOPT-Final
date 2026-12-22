import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, Plus, Search, Calendar, Clock, CheckCircle, FileText, Pause } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import { useAuth } from '../contexts/AuthContext';
import Layout from '../components/Layout';

interface InventoryDocument {
  id: string;
  document_number: string;
  status: 'draft' | 'in_progress' | 'completed' | 'cancelled';
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  paused_at: string | null;
  total_items: number;
  created_by: string;
  notes: string | null;
}

export default function InventoryListPage() {
  const navigate = useNavigate();
  const { store } = useStore();
  const { profile } = useAuth();
  const [documents, setDocuments] = useState<InventoryDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  useEffect(() => {
    if (store) {
      loadDocuments();
    }
  }, [store, statusFilter]);

  const loadDocuments = async () => {
    if (!store) return;

    setLoading(true);
    try {
      const { data, error } = await apiClient
        .from('inventory_documents')
        .select('*')
        .eq('store_id', store.id)
        .order('created_at', { ascending: false })
        .execute();

      if (error) throw error;

      // Фильтруем на клиенте
      let filtered = data?.filter(doc => doc.document_type === 'inventory') || [];

      if (statusFilter !== 'all') {
        filtered = filtered.filter(doc => doc.status === statusFilter);
      }

      setDocuments(filtered);
    } catch (error) {
      console.error('Error loading documents:', error);
    } finally {
      setLoading(false);
    }
  };

  const createInventory = () => {
    if (!store) return;
    navigate('/inventory/documents/new');
  };

  const getStatusBadge = (status: string) => {
    const badges: Record<string, { color: string; label: string; icon: any }> = {
      draft: { color: 'bg-gray-100 text-gray-800', label: 'Черновик', icon: FileText },
      in_progress: { color: 'bg-blue-100 text-blue-800', label: 'В процессе', icon: Clock },
      completed: { color: 'bg-green-100 text-green-800', label: 'Завершено', icon: CheckCircle },
      cancelled: { color: 'bg-red-100 text-red-800', label: 'Отменено', icon: null },
    };
    const badge = badges[status] || badges.draft;
    const Icon = badge.icon;

    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${badge.color}`}>
        {Icon && <Icon className="w-3.5 h-3.5" />}
        {badge.label}
      </span>
    );
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getTimeSince = (date: string) => {
    const now = new Date().getTime();
    const past = new Date(date).getTime();
    const diff = now - past;

    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days} дн. назад`;
    if (hours > 0) return `${hours} ч. назад`;
    return 'недавно';
  };

  const filteredDocuments = documents.filter(doc => {
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return doc.document_number.toLowerCase().includes(query) ||
             doc.notes?.toLowerCase().includes(query);
    }
    return true;
  });

  return (
    <Layout>
      <div className="p-4 md:p-6 max-w-7xl mx-auto">
        <div className="mb-6">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-3">
              <ClipboardList className="w-8 h-8 text-blue-600" />
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Инвентаризация</h1>
                <p className="text-gray-600 text-sm md:text-base">Учёт и контроль товарных остатков</p>
              </div>
            </div>
            <button
              onClick={createInventory}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium whitespace-nowrap"
            >
              <Plus className="w-5 h-5" />
              <span className="hidden sm:inline">Создать</span>
            </button>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-6 p-4">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                type="text"
                placeholder="Поиск по номеру или примечанию..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="all">Все статусы</option>
              <option value="draft">Черновик</option>
              <option value="in_progress">В процессе</option>
              <option value="completed">Завершено</option>
              <option value="cancelled">Отменено</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <ClipboardList className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              {searchQuery || statusFilter !== 'all' ? 'Ничего не найдено' : 'Нет инвентаризаций'}
            </h3>
            <p className="text-gray-600 mb-6">
              {searchQuery || statusFilter !== 'all'
                ? 'Попробуйте изменить параметры поиска'
                : 'Создайте первую инвентаризацию для учёта товарных остатков'
              }
            </p>
            {!searchQuery && statusFilter === 'all' && (
              <button
                onClick={createInventory}
                className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium"
              >
                <Plus className="w-5 h-5" />
                Создать инвентаризацию
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredDocuments.map((doc) => (
              <div
                key={doc.id}
                onClick={() => navigate(`/inventory/documents/${doc.id}`)}
                className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 md:p-6 hover:shadow-md transition cursor-pointer"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-lg font-bold text-gray-900">
                        {doc.document_number}
                      </h3>
                      {getStatusBadge(doc.status)}
                      {doc.status === 'in_progress' && doc.paused_at && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 text-amber-800 rounded text-xs font-medium">
                          <Pause className="w-3 h-3" />
                          На паузе
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-600">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-4 h-4" />
                        <span>{formatDate(doc.created_at)}</span>
                      </div>

                      {doc.total_items > 0 && (
                        <div className="flex items-center gap-1.5">
                          <ClipboardList className="w-4 h-4" />
                          <span>Товаров: {doc.total_items}</span>
                        </div>
                      )}

                      {doc.status === 'in_progress' && doc.paused_at && (
                        <div className="flex items-center gap-1.5 text-amber-600">
                          <Clock className="w-4 h-4" />
                          <span>Обновлено {getTimeSince(doc.paused_at)}</span>
                        </div>
                      )}

                      {doc.status === 'completed' && doc.completed_at && (
                        <div className="flex items-center gap-1.5 text-green-600">
                          <CheckCircle className="w-4 h-4" />
                          <span>Завершено {formatDate(doc.completed_at)}</span>
                        </div>
                      )}
                    </div>

                    {doc.notes && (
                      <p className="mt-2 text-sm text-gray-600 line-clamp-2">{doc.notes}</p>
                    )}
                  </div>

                  <button className="text-blue-600 hover:text-blue-700 font-medium text-sm whitespace-nowrap">
                    {doc.status === 'completed' ? 'Открыть →' : 'Продолжить →'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
