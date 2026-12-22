// StoreContext - updated at 2025-01-28 - fixed export
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { useAuth } from './AuthContext';

type Store = Database['public']['Tables']['stores']['Row'];

interface StoreContextType {
  store: Store | null;
  loading: boolean;
  refreshStore: () => Promise<void>;
  updateStore: (updates: Database['public']['Tables']['stores']['Update']) => Promise<void>;
}

export const StoreContext = createContext<StoreContextType | undefined>(undefined);

const USE_LOCAL_API = import.meta.env.VITE_USE_LOCAL_API === 'true';
const API_URL = import.meta.env.VITE_API_URL || '';

// StoreProvider component
export const StoreProvider = ({ children }: { children: ReactNode }) => {
  // Хуки должны вызываться на верхнем уровне без условий
  // StoreProvider всегда находится внутри AuthProvider, поэтому useAuth() должен быть доступен
  const authContext = useAuth();
  const profile = authContext?.profile || null;
  const session = authContext?.session || null;
  const bootstrapStore = authContext?.bootstrapStore ?? null;

  const [store, setStore] = useState<Store | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Покупатель: если в ответе auth есть store (bootstrapStore), используем его даже без store_id в профиле
    const isCustomer = profile?.role === 'customer';
    if (isCustomer && bootstrapStore) {
      setStore(bootstrapStore);
      setLoading(false);
      return;
    }
    if (!profile?.store_id) {
      setStore(null);
      setLoading(false);
      return;
    }
    const storeId = String(profile.store_id);
    if (bootstrapStore && String(bootstrapStore.id) === storeId) {
      setStore(bootstrapStore);
      setLoading(false);
      return;
    }
    loadStore(storeId);
  }, [profile?.store_id, profile?.role, bootstrapStore]);

  useEffect(() => {
    if (store?.primary_color) {
      const root = document.documentElement;
      const color = store.primary_color;

      root.style.setProperty('--color-primary', color);

      const hexToRgb = (hex: string) => {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result
          ? `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}`
          : '59, 130, 246';
      };

      const darkenColor = (hex: string) => {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        if (!result) return '#2563eb';

        const r = Math.floor(parseInt(result[1], 16) * 0.8);
        const g = Math.floor(parseInt(result[2], 16) * 0.8);
        const b = Math.floor(parseInt(result[3], 16) * 0.8);

        return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
      };

      root.style.setProperty('--color-primary-rgb', hexToRgb(color));
      root.style.setProperty('--color-primary-dark', darkenColor(color));
    }
  }, [store?.primary_color]);

  async function loadStore(storeId: string) {
    try {
      if (USE_LOCAL_API) {
        const response = await fetch(
          `${API_URL}/api/stores?id.eq=${storeId}`,
          {
            headers: session ? {
              'Authorization': `Bearer ${session.access_token}`,
            } : {},
          }
        );

        if (!response.ok) throw new Error('Failed to load store');

        const data = await response.json();
        setStore(data[0] || null);
      } else {
        const { data, error } = await apiClient
          .from('stores')
          .select('*')
          .eq('id', storeId)
          .maybeSingle()
          .execute();

        if (error) throw error;
        setStore(data);
      }
    } catch (error) {
      console.error('Error loading store:', error);
    } finally {
      setLoading(false);
    }
  }

  async function refreshStore() {
    if (profile?.store_id) {
      await loadStore(profile.store_id);
    }
  }

  async function updateStore(updates: Database['public']['Tables']['stores']['Update']) {
    if (!store) return;

    try {
      if (USE_LOCAL_API) {
        const response = await fetch(
          `${API_URL}/api/stores/${store.id}`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              ...(session ? { 'Authorization': `Bearer ${session.access_token}` } : {}),
            },
            body: JSON.stringify(updates),
          }
        );

        if (!response.ok) {
          if (response.status === 401) {
            localStorage.removeItem('session');
            localStorage.removeItem('user_profile');
            throw new Error('Сессия истекла. Войдите снова.');
          }
          throw new Error('Failed to update store');
        }

        const data = await response.json();
        setStore(data || store);
      } else {
        const { data, error } = await apiClient
          .from('stores')
          .update(updates)
          .eq('id', store.id)
          .select('*')
          .single()
          .execute();

        if (error) throw error;
        setStore(data);
      }
    } catch (error) {
      console.error('Error updating store:', error);
      throw error;
    }
  }

  const value = {
    store,
    loading,
    refreshStore,
    updateStore,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore() {
  // Безопасное использование useContext с проверкой на доступность React
  try {
    const context = useContext(StoreContext);
    if (context === undefined) {
      // В режиме разработки выбрасываем ошибку для отладки
      if (process.env.NODE_ENV === 'development') {
        console.warn('useStore must be used within a StoreProvider');
      }
      // Возвращаем fallback значение вместо выброса ошибки
      // Это позволяет компонентам работать даже если контекст еще не готов
      return {
        store: null,
        loading: true,
        refreshStore: async () => {},
        updateStore: async () => {},
      };
    }
    return context;
  } catch (error) {
    // Если React еще не инициализирован (например, при lazy loading),
    // возвращаем fallback значение
    console.warn('Store context not available, using fallback', error);
    return {
      store: null,
      loading: true,
      refreshStore: async () => {},
      updateStore: async () => {},
    };
  }
}
