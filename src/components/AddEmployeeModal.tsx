import { useState } from 'react';
import { X } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import PhoneInput from './PhoneInput';

interface AddEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function AddEmployeeModal({ isOpen, onClose, onSuccess }: AddEmployeeModalProps) {
  const { store } = useStore();
  const [formData, setFormData] = useState({
    full_name: '',
    phone: '',
    role: 'manager' as 'manager' | 'picker',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!store) return;

    setLoading(true);
    setError('');

    try {
      // Get current session token
      const sessionData = localStorage.getItem('session');
      const session = sessionData ? JSON.parse(sessionData) : null;

      // Create user account using API endpoint
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/functions/create-employee`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session?.access_token}`,
          },
          body: JSON.stringify({
            phone: formData.phone,
            password: formData.password,
            full_name: formData.full_name,
            role: formData.role,
            store_id: store.id,
          }),
        }
      );

      const result = await response.json();

      if (!result.success) {
        throw new Error(result.message || 'Не удалось создать сотрудника');
      }

      handleClose();

      setTimeout(() => {
        onSuccess();
        alert(`Сотрудник ${formData.full_name} успешно добавлен!`);
      }, 300);
    } catch (err: any) {
      console.error('Error creating employee:', err);
      setError(err.message || 'Ошибка при создании сотрудника');
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setFormData({
      full_name: '',
      phone: '',
      role: 'manager',
      password: '',
    });
    setError('');
    onClose();
  }

  function generateRandomPassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    let password = '';
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData({ ...formData, password });
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-2 sm:p-4 z-50">
      <div className="bg-white rounded-lg sm:rounded-xl max-w-md w-full p-4 sm:p-6 max-h-[95vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4 sm:mb-6">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900">Добавить сотрудника</h2>
          <button
            onClick={handleClose}
            className="p-2 hover:bg-gray-100 active:bg-gray-200 rounded-lg transition min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Имя *
            </label>
            <input
              type="text"
              required
              value={formData.full_name}
              onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
              placeholder="Almansur Baidildanov"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Телефон *
            </label>
            <PhoneInput
              value={formData.phone}
              onChange={(value) => setFormData({ ...formData, phone: value })}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
            />
            <p className="text-xs text-gray-500 mt-1">
              Будет использоваться для входа в систему
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Роль *
            </label>
            <select
              required
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value as 'manager' | 'picker' })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
            >
              <option value="manager">Менеджер</option>
              <option value="picker">Сборщик</option>
            </select>
            <p className="text-xs text-gray-500 mt-1">
              Менеджер - полный доступ. Сборщик - только сборка заказов
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Пароль *
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                placeholder="Минимум 6 символов"
                minLength={6}
              />
              <button
                type="button"
                onClick={generateRandomPassword}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition text-sm"
              >
                Сгенерировать
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Сообщите пароль сотруднику после создания аккаунта
            </p>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-800">{error}</p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 pt-3 sm:pt-4">
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:flex-1 px-4 py-3 sm:py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 active:bg-blue-800 transition disabled:opacity-50 text-sm sm:text-base font-medium min-h-[44px] sm:min-h-0"
            >
              {loading ? 'Создание...' : 'Создать сотрудника'}
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="w-full sm:flex-1 px-4 py-3 sm:py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 active:bg-gray-400 transition text-sm sm:text-base min-h-[44px] sm:min-h-0"
            >
              Отмена
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
