import { useEffect, useState, useRef } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { useToast } from '../components/ToastContainer';
import {
  CheckSquare2,
  Plus,
  Calendar,
  User,
  Clock,
  Flag,
  Filter,
  MoreVertical,
  Edit2,
  Trash2,
  CheckCircle2,
  Circle,
  X,
  Sun,
  CalendarDays,
  CalendarRange,
  List,
  History,
  StickyNote,
  Save,
} from 'lucide-react';

type Task = Database['public']['Tables']['tasks']['Row'] & {
  creator?: Database['public']['Tables']['profiles']['Row'];
  assignee?: Database['public']['Tables']['profiles']['Row'];
};

type Profile = Database['public']['Tables']['profiles']['Row'];
type StoreNote = Database['public']['Tables']['store_notes']['Row'];

type DateFilter = 'today' | 'tomorrow' | 'week' | 'all' | 'history' | 'notes';

export default function TasksPage() {
  const { profile } = useAuth();
  const { store } = useStore();
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [team, setTeam] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  
  // Notes state
  const [notes, setNotes] = useState<StoreNote[]>([]);
  const [noteContent, setNoteContent] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);

  // Form state
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formDueDate, setFormDueDate] = useState('');
  const [formPriority, setFormPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [formAssignedTo, setFormAssignedTo] = useState<string>('');

  useEffect(() => {
    if (store?.id) {
      loadAll();
    }
  }, [store?.id, dateFilter]);

  /** Загрузка задач, команды и заметок одним параллельным блоком; профили creator/assignee берутся из team, при необходимости — доп. запрос. */
  async function loadAll() {
    if (!store?.id) return;

    setLoading(true);
    try {
      const [tasksData, teamData, notesData] = await Promise.all([
        fetchTasksData(),
        fetchTeamData(),
        fetchNotesData(),
      ]);

      setTeam(teamData);
      setNotes(notesData.notes);
      setNoteContent(notesData.content);

      const profileIds = new Set<string>();
      (tasksData || []).forEach((task: Task) => {
        profileIds.add(task.created_by);
        if (task.assigned_to) profileIds.add(task.assigned_to);
      });

      const teamMap = new Map<string, Profile>((teamData || []).map((p: Profile) => [p.id, p]));
      const missingIds = Array.from(profileIds).filter((id) => !teamMap.has(id));

      if (missingIds.length > 0) {
        const profilesResult = await apiClient
          .from('profiles')
          .select('*')
          .in('id', missingIds)
          .execute();
        if (!profilesResult.error && profilesResult.data) {
          profilesResult.data.forEach((p: Profile) => teamMap.set(p.id, p));
        }
      }

      const enrichedTasks = (tasksData || []).map((task: Task) => ({
        ...task,
        creator: teamMap.get(task.created_by),
        assignee: task.assigned_to ? teamMap.get(task.assigned_to) : undefined,
      }));
      setTasks(enrichedTasks);
    } catch (error) {
      console.error('Error loading tasks page:', error);
    } finally {
      setLoading(false);
    }
  }

  async function fetchTasksData(): Promise<Task[]> {
    if (!store?.id) return [];

    let query = apiClient
      .from('tasks')
      .select('*')
      .eq('store_id', store.id);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const weekLater = new Date(today);
    weekLater.setDate(weekLater.getDate() + 7);

    if (dateFilter === 'history') {
      query = query.eq('status', 'completed').order('completed_at', { ascending: false });
    } else {
      query = query.neq('status', 'completed').order('created_at', { ascending: false });
      if (dateFilter === 'today') {
        query = query.eq('due_date', today.toISOString().split('T')[0]);
      } else if (dateFilter === 'tomorrow') {
        query = query.eq('due_date', tomorrow.toISOString().split('T')[0]);
      } else if (dateFilter === 'week') {
        query = query
          .gte('due_date', today.toISOString().split('T')[0])
          .lte('due_date', weekLater.toISOString().split('T')[0]);
      }
    }

    const result = await query.execute();
    if (result.error) throw result.error;
    return (result.data || []) as Task[];
  }

  async function fetchTeamData(): Promise<Profile[]> {
    if (!store?.id) return [];

    const result = await apiClient
      .from('profiles')
      .select('*')
      .eq('store_id', store.id)
      .in('role', ['seller', 'manager', 'picker', 'owner'])
      .order('full_name', { ascending: true })
      .execute();
    if (result.error) throw result.error;
    return (result.data || []) as Profile[];
  }

  async function fetchNotesData(): Promise<{ notes: StoreNote[]; content: string }> {
    if (!store?.id || !profile?.id) return { notes: [], content: '' };

    const result = await apiClient
      .from('store_notes')
      .select('*')
      .eq('store_id', store.id)
      .eq('created_by', profile.id)
      .order('updated_at', { ascending: false })
      .limit(1)
      .execute();
    if (result.error) throw result.error;
    const note = Array.isArray(result.data) ? result.data[0] : result.data;
    if (note) {
      return { notes: [note as StoreNote], content: (note as StoreNote).content };
    }
    return { notes: [], content: '' };
  }

  async function loadNotes() {
    if (!store?.id || !profile?.id) return;
    try {
      const { notes, content } = await fetchNotesData();
      setNotes(notes);
      setNoteContent(content);
    } catch (error) {
      console.error('Error loading notes:', error);
    }
  }

  async function saveNote() {
    if (!store?.id || !profile?.id) {
      showToast('Магазин не выбран или вы не авторизованы', 'error');
      return;
    }

    if (!noteContent.trim()) {
      showToast('Заметка не может быть пустой', 'warning');
      return;
    }

    try {
      setIsSavingNote(true);

      const noteData = {
        store_id: store.id,
        created_by: profile.id,
        content: noteContent.trim(),
      };

      const existingNoteResult = await apiClient
        .from('store_notes')
        .select('id')
        .eq('store_id', store.id)
        .eq('created_by', profile.id)
        .order('updated_at', { ascending: false })
        .limit(1)
        .execute();

      if (existingNoteResult.error) throw existingNoteResult.error;

      const existing = Array.isArray(existingNoteResult.data) ? existingNoteResult.data[0] : existingNoteResult.data;

      if (existing?.id) {
        const updateResult = await apiClient
          .from('store_notes')
          .update(noteData)
          .eq('id', existing.id)
          .execute();

        if (updateResult.error) throw updateResult.error;
        showToast('Заметка обновлена', 'success');
      } else {
        const insertResult = await apiClient
          .from('store_notes')
          .insert(noteData)
          .execute();

        if (insertResult.error) throw insertResult.error;
        showToast('Заметка сохранена', 'success');
      }

      await loadNotes();
    } catch (error: any) {
      console.error('Error saving note:', error);
      const errorMessage = error?.message || error?.error?.message || 'Неизвестная ошибка';
      showToast(`Ошибка при сохранении: ${errorMessage}`, 'error');
    } finally {
      setIsSavingNote(false);
    }
  }

  /** Обновить список задач (после создания/редактирования/удаления). Использует общую параллельную загрузку. */
  function loadTasks() {
    loadAll();
  }

  function resetForm() {
    setFormTitle('');
    setFormDescription('');
    // По умолчанию устанавливаем сегодняшнюю дату
    const today = new Date().toISOString().split('T')[0];
    setFormDueDate(today);
    setFormPriority('medium');
    setFormAssignedTo('');
    setEditingTask(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!store?.id || !profile?.id) return;

    try {
      // Если дата не выбрана, устанавливаем сегодняшнюю дату по умолчанию
      const dueDate = formDueDate || new Date().toISOString().split('T')[0];
      
      const taskData: any = {
        store_id: store.id,
        created_by: profile.id,
        title: formTitle.trim(),
        description: formDescription.trim() || null,
        priority: formPriority,
        due_date: dueDate,
        assigned_to: formAssignedTo || null,
      };

      if (editingTask) {
        const result = await apiClient
          .from('tasks')
          .update(taskData)
          .eq('id', editingTask.id)
          .execute();

        if (result.error) throw result.error;
      } else {
        const result = await apiClient.from('tasks').insert(taskData).execute();
        if (result.error) throw result.error;
      }

      resetForm();
      setShowCreateModal(false);
      loadTasks();
    } catch (error) {
      console.error('Error saving task:', error);
      alert('Ошибка при сохранении задачи');
    }
  }

  async function toggleTaskStatus(task: Task) {
    if (!store?.id) return;

    try {
      const newStatus = task.status === 'completed' ? 'pending' : 'completed';
      const updateData: any = {
        status: newStatus,
      };

      // Для completed_at используем правильный формат для Laravel
      if (newStatus === 'completed') {
        // Используем ISO формат, Laravel должен его правильно обработать
        updateData.completed_at = new Date().toISOString();
      } else {
        // Если задача не завершена, устанавливаем null явно
        updateData.completed_at = null;
      }

      const result = await apiClient
        .from('tasks')
        .update(updateData)
        .eq('id', task.id)
        .execute();

      if (result.error) throw result.error;
      loadTasks();
    } catch (error) {
      console.error('Error updating task:', error);
      alert('Ошибка при обновлении задачи');
    }
  }

  async function deleteTask(taskId: string) {
    if (!confirm('Удалить эту задачу?')) return;

    try {
      const result = await apiClient.from('tasks').delete().eq('id', taskId).execute();
      if (result.error) throw result.error;
      loadTasks();
    } catch (error) {
      console.error('Error deleting task:', error);
      alert('Ошибка при удалении задачи');
    }
  }

  function startEdit(task: Task) {
    setEditingTask(task);
    setFormTitle(task.title);
    setFormDescription(task.description || '');
    setFormDueDate(task.due_date ? task.due_date.split('T')[0] : '');
    setFormPriority(task.priority);
    setFormAssignedTo(task.assigned_to || '');
    setShowCreateModal(true);
  }

  // Фильтрация уже происходит на уровне запроса, tasks уже содержат нужные данные
  const activeTasks = tasks.filter((t) => t.status !== 'completed');
  const completedTasks = tasks.filter((t) => t.status === 'completed');

  const priorityColors = {
    high: 'bg-red-100 text-red-700 border-red-300',
    medium: 'bg-yellow-100 text-yellow-700 border-yellow-300',
    low: 'bg-blue-100 text-blue-700 border-blue-300',
  };

  const priorityIcons = {
    high: '🔴',
    medium: '🟡',
    low: '🔵',
  };

  function formatDate(dateStr: string | null) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    if (dateStr === today.toISOString().split('T')[0]) {
      return 'Сегодня';
    } else if (dateStr === tomorrow.toISOString().split('T')[0]) {
      return 'Завтра';
    } else {
      return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
    }
  }

  function formatDateTime(dateStr: string | null) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  if (loading && tasks.length === 0) {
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
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Задачи</h1>
            <p className="text-sm sm:text-base text-gray-600 mt-1">
              Управление задачами и делегирование
            </p>
          </div>
          <button
            onClick={() => {
              resetForm();
              setShowCreateModal(true);
            }}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium"
          >
            <Plus className="w-5 h-5" />
            <span>Новая задача</span>
          </button>
        </div>

        {/* Date Filter */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          <Filter className="w-5 h-5 text-gray-500 flex-shrink-0" />
          <button
            onClick={() => setDateFilter('today')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm whitespace-nowrap transition ${
              dateFilter === 'today'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
            }`}
          >
            <Sun className="w-4 h-4" />
            Сегодня
          </button>
          <button
            onClick={() => setDateFilter('tomorrow')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm whitespace-nowrap transition ${
              dateFilter === 'tomorrow'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
            }`}
          >
            <Calendar className="w-4 h-4" />
            Завтра
          </button>
          <button
            onClick={() => setDateFilter('week')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm whitespace-nowrap transition ${
              dateFilter === 'week'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
            }`}
          >
            <CalendarRange className="w-4 h-4" />
            Неделя
          </button>
          <button
            onClick={() => setDateFilter('all')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm whitespace-nowrap transition ${
              dateFilter === 'all'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
            }`}
          >
            <List className="w-4 h-4" />
            Все
          </button>
          <button
            onClick={() => setDateFilter('history')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm whitespace-nowrap transition ${
              dateFilter === 'history'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
            }`}
          >
            <History className="w-4 h-4" />
            История
          </button>
          <button
            onClick={() => setDateFilter('notes')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm whitespace-nowrap transition ${
              dateFilter === 'notes'
                ? 'bg-yellow-500 text-white'
                : 'bg-yellow-50 text-gray-700 hover:bg-yellow-100 border border-yellow-200'
            }`}
          >
            <StickyNote className="w-4 h-4" />
            Заметки
          </button>
        </div>

        {/* Content Sections */}
        <div className="space-y-6">
          {dateFilter === 'notes' ? (
            /* Notes Section */
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center gap-3 mb-4">
                <StickyNote className="w-5 h-5 text-yellow-600" />
                <h2 className="text-lg font-bold text-gray-900">Заметки</h2>
              </div>
              <div className="space-y-3">
                <textarea
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Заметка самому себе..."
                  rows={8}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-500 focus:border-transparent resize-none"
                />
                <div className="flex justify-end">
                  <button
                    onClick={saveNote}
                    disabled={isSavingNote}
                    className="flex items-center gap-2 px-4 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 transition font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSavingNote ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        <span>Сохранение...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" />
                        <span>Сохранить</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : dateFilter === 'history' ? (
            /* History Section */
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <CheckSquare2 className="w-5 h-5 text-blue-600" />
                  <h2 className="text-lg font-bold text-gray-900">История задач</h2>
                  <span className="text-sm text-gray-500">
                    {completedTasks.length} завершено
                  </span>
                </div>
              </div>

              {completedTasks.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <CheckSquare2 className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>Нет завершенных задач</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {completedTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onToggleStatus={() => toggleTaskStatus(task)}
                      onEdit={() => startEdit(task)}
                      onDelete={() => deleteTask(task.id)}
                      priorityColors={priorityColors}
                      priorityIcons={priorityIcons}
                      formatDate={formatDate}
                      formatDateTime={formatDateTime}
                      showHistory={true}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* Active Tasks Section */
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <CheckSquare2 className="w-5 h-5 text-blue-600" />
                  <h2 className="text-lg font-bold text-gray-900">
                    {dateFilter === 'today'
                      ? 'Задачи на сегодня'
                      : dateFilter === 'tomorrow'
                      ? 'Задачи на завтра'
                      : dateFilter === 'week'
                      ? 'Задачи на неделю'
                      : 'Все задачи'}
                  </h2>
                  <span className="text-sm text-gray-500">
                    {activeTasks.length} активных
                  </span>
                </div>
                <button
                  onClick={() => {
                    resetForm();
                    if (dateFilter === 'tomorrow') {
                      const tomorrow = new Date();
                      tomorrow.setDate(tomorrow.getDate() + 1);
                      setFormDueDate(tomorrow.toISOString().split('T')[0]);
                    }
                    setShowCreateModal(true);
                  }}
                  className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>

              {activeTasks.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <CheckSquare2 className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>Нет задач</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onToggleStatus={() => toggleTaskStatus(task)}
                      onEdit={() => startEdit(task)}
                      onDelete={() => deleteTask(task.id)}
                      priorityColors={priorityColors}
                      priorityIcons={priorityIcons}
                      formatDate={formatDate}
                      formatDateTime={formatDateTime}
                      showHistory={false}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create/Edit Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">
                {editingTask ? 'Редактировать задачу' : 'Новая задача'}
              </h2>
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  resetForm();
                }}
                className="p-2 hover:bg-gray-100 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Название задачи *
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  required
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Введите название задачи"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Описание
                </label>
                <textarea
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  rows={3}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Добавьте описание задачи"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Срок выполнения
                  </label>
                  <input
                    type="date"
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Приоритет
                  </label>
                  <select
                    value={formPriority}
                    onChange={(e) =>
                      setFormPriority(e.target.value as 'low' | 'medium' | 'high')
                    }
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="low">Низкий</option>
                    <option value="medium">Средний</option>
                    <option value="high">Высокий</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Назначить на
                </label>
                <select
                  value={formAssignedTo}
                  onChange={(e) => setFormAssignedTo(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">Не назначено</option>
                  {team
                    .filter((member) => member.id !== profile?.id)
                    .map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.full_name} ({member.role === 'seller' ? 'Продавец' : member.role === 'manager' ? 'Менеджер' : member.role === 'picker' ? 'Сборщик' : 'Владелец'})
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium"
                >
                  {editingTask ? 'Сохранить' : 'Создать'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    resetForm();
                  }}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition font-medium"
                >
                  Отмена
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}

interface TaskCardProps {
  task: Task;
  onToggleStatus: () => void;
  onEdit: () => void;
  onDelete: () => void;
  priorityColors: Record<string, string>;
  priorityIcons: Record<string, string>;
  formatDate: (date: string | null) => string;
  formatDateTime: (date: string | null) => string;
  showHistory?: boolean;
}

function TaskCard({
  task,
  onToggleStatus,
  onEdit,
  onDelete,
  priorityColors,
  priorityIcons,
  formatDate,
  formatDateTime,
  showHistory = false,
}: TaskCardProps) {
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const isCompleted = task.status === 'completed';

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
    }

    if (showMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showMenu]);

  return (
    <div
      className={`flex items-start gap-3 p-4 rounded-lg border transition ${
        isCompleted
          ? 'bg-gray-50 border-gray-200 opacity-75'
          : 'bg-white border-gray-200 hover:border-blue-300 hover:shadow-sm'
      }`}
    >
      <button
        onClick={onToggleStatus}
        className="mt-0.5 flex-shrink-0"
        aria-label={isCompleted ? 'Отметить как невыполненную' : 'Отметить как выполненную'}
      >
        {isCompleted ? (
          <CheckCircle2 className="w-5 h-5 text-green-600" />
        ) : (
          <Circle className="w-5 h-5 text-gray-400 hover:text-blue-600" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <h3
              className={`font-medium text-gray-900 ${
                isCompleted ? 'line-through text-gray-500' : ''
              }`}
            >
              {task.title}
            </h3>
            {task.description && (
              <p className="text-sm text-gray-600 mt-1 line-clamp-2">{task.description}</p>
            )}
          </div>

          <div className="relative flex-shrink-0" ref={menuRef}>
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="p-1 hover:bg-gray-100 rounded transition"
            >
              <MoreVertical className="w-4 h-4 text-gray-500" />
            </button>

            {showMenu && (
              <div className="absolute right-0 mt-1 w-40 bg-white rounded-lg shadow-lg border border-gray-200 z-20">
                <button
                  onClick={() => {
                    onEdit();
                    setShowMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-t-lg"
                >
                  <Edit2 className="w-4 h-4" />
                  Редактировать
                </button>
                <button
                  onClick={() => {
                    onDelete();
                    setShowMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded-b-lg"
                >
                  <Trash2 className="w-4 h-4" />
                  Удалить
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 mt-3 flex-wrap">
          {showHistory && task.completed_at && (
            <div className="flex items-center gap-1 text-xs text-gray-600 bg-gray-100 px-2 py-1 rounded">
              <Clock className="w-3.5 h-3.5" />
              <span className="font-medium">Закрыто: {formatDateTime(task.completed_at)}</span>
            </div>
          )}

          {task.due_date && (
            <div className="flex items-center gap-1 text-xs text-gray-500">
              <Calendar className="w-3.5 h-3.5" />
              <span>{formatDate(task.due_date)}</span>
            </div>
          )}

          <div
            className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${priorityColors[task.priority]}`}
          >
            <span>{priorityIcons[task.priority]}</span>
            <span>
              {task.priority === 'high'
                ? 'Высокий'
                : task.priority === 'medium'
                ? 'Средний'
                : 'Низкий'}
            </span>
          </div>

          {task.assignee && (
            <div className="flex items-center gap-1 text-xs text-gray-500">
              <User className="w-3.5 h-3.5" />
              <span>{task.assignee.full_name}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

