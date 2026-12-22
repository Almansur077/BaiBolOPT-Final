import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { Database } from '../lib/database.types';
import { apiClient } from '../lib/api-client';

type Profile = Database['public']['Tables']['profiles']['Row'];
type Store = Database['public']['Tables']['stores']['Row'];

interface User {
  id: string;
  email: string;
  full_name?: string;
  phone?: string;
  store_id?: string;
  role?: string;
}

interface Session {
  access_token: string;
  user: User;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  /** Магазин из ответа /api/auth/user — чтобы не делать отдельный запрос stores */
  bootstrapStore: Store | null;
  loading: boolean;
  signIn: (phone: string, password: string, options?: { website?: string; page_loaded_at?: number }) => Promise<void>;
  signUp: (phone: string, password: string, fullName: string, role: Profile['role'], storeId?: string, city?: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Обновить профиль с сервера (после редактирования и т.д.) */
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_URL = import.meta.env.VITE_API_URL || '';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(() => {
    const cached = localStorage.getItem('session');
    return cached ? JSON.parse(cached) : null;
  });
  const [profile, setProfile] = useState<Profile | null>(() => {
    const cached = localStorage.getItem('user_profile');
    return cached ? JSON.parse(cached) : null;
  });
  const [bootstrapStore, setBootstrapStore] = useState<Store | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkSession();
  }, []);

  async function checkSession() {
    try {
      const cachedSession = localStorage.getItem('session');
      if (!cachedSession) {
        setLoading(false);
        return;
      }

      const parsedSession: Session = JSON.parse(cachedSession);

      const response = await fetch(`${API_URL}/api/auth/user`, {
        headers: {
          'Authorization': `Bearer ${parsedSession.access_token}`,
        },
      });

      if (!response.ok) {
        localStorage.removeItem('session');
        localStorage.removeItem('user_profile');
        setSession(null);
        setUser(null);
        setProfile(null);
        setBootstrapStore(null);
        setLoading(false);
        return;
      }

      const data = await response.json();
      setUser(data.user);
      setSession(parsedSession);
      if (data.store) {
        setBootstrapStore(data.store as Store);
      } else {
        setBootstrapStore(null);
      }

      if (data.user) {
        if (data.profile) {
          if (data.profile.is_blocked && data.profile.role !== 'customer') {
            await signOut();
            alert('Ваш аккаунт был заблокирован. Пожалуйста, обратитесь к владельцу магазина.');
            return;
          }
          setProfile(data.profile);
          localStorage.setItem('user_profile', JSON.stringify(data.profile));
        } else {
          await loadProfile(data.user.id, parsedSession.access_token);
        }
      }
    } catch (error) {
      console.error('Error checking session:', error);
      localStorage.removeItem('session');
      localStorage.removeItem('user_profile');
      setSession(null);
      setUser(null);
      setProfile(null);
      setBootstrapStore(null);
    } finally {
      setLoading(false);
    }
  }

  async function loadProfile(userId: string, token: string) {
    try {
      const { data, error } = await apiClient.from('profiles').select('*').eq('id', userId).maybeSingle().execute();

      if (error || !data) {
        throw new Error('Failed to load profile');
      }

      if (data.is_blocked && data.role !== 'customer') {
        await signOut();
        alert('Ваш аккаунт был заблокирован. Пожалуйста, обратитесь к владельцу магазина.');
        return;
      }

      setProfile(data);
      if (data) {
        localStorage.setItem('user_profile', JSON.stringify(data));
      }
    } catch (error) {
      console.error('Error loading profile:', error);
    }
  }

  async function signIn(phone: string, password: string, options?: { website?: string; page_loaded_at?: number }) {
    const body: Record<string, unknown> = { phone, password };
    if (options?.website !== undefined) body.website = options.website;
    if (options?.page_loaded_at !== undefined) body.page_loaded_at = options.page_loaded_at;

    const response = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      let error: { error?: string; retry_after?: number } = {};
      try {
        error = await response.json();
      } catch {
        // 429 может прийти не JSON от некоторых прокси
      }
      if (response.status === 429) {
        const sec = error.retry_after ?? parseInt(response.headers.get('Retry-After') ?? '60', 10);
        throw new Error(sec >= 60
          ? `Слишком много попыток входа. Попробуйте через ${Math.ceil(sec / 60)} мин.`
          : `Слишком много попыток входа. Попробуйте через ${sec} сек.`);
      }
      if (error.error === 'Invalid credentials') {
        throw new Error('Неверный номер телефона или пароль');
      }
      throw new Error(error.error || 'Ошибка входа');
    }

    const data = await response.json();

    if (data.user?.is_blocked && data.user.role !== 'customer') {
      throw new Error('Ваш аккаунт заблокирован. Пожалуйста, обратитесь к владельцу магазина.');
    }

    const newSession: Session = {
      access_token: data.session.access_token,
      user: data.user,
    };

    setSession(newSession);
    setUser(data.user);
    localStorage.setItem('session', JSON.stringify(newSession));

    await loadProfile(data.user.id, newSession.access_token);
  }

  async function signUp(phone: string, password: string, fullName: string, role: Profile['role'], storeId?: string, city?: string) {
    const response = await fetch(`${API_URL}/api/auth/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        password,
        full_name: fullName,
        phone,
        store_id: storeId,
        city,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || error.message || 'Ошибка регистрации');
    }

    const data = await response.json();

    const newSession: Session = {
      access_token: data.session.access_token,
      user: data.user,
    };

    setSession(newSession);
    setUser(data.user);
    localStorage.setItem('session', JSON.stringify(newSession));

    await loadProfile(data.user.id, newSession.access_token);
  }

  async function refreshProfile() {
    const currentSession = session || (() => {
      const cached = localStorage.getItem('session');
      return cached ? JSON.parse(cached) : null;
    })();
    if (user?.id && currentSession?.access_token) {
      await loadProfile(user.id, currentSession.access_token);
    }
  }

  async function signOut() {
    try {
      const currentSession = session || (() => {
        const cached = localStorage.getItem('session');
        return cached ? JSON.parse(cached) : null;
      })();
      
      if (currentSession?.access_token) {
        try {
          await fetch(`${API_URL}/api/auth/logout`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${currentSession.access_token}`,
            },
          });
        } catch (error) {
          // Игнорируем ошибки при выходе - все равно очищаем локальное состояние
          console.error('Error calling logout endpoint:', error);
        }
      }
    } catch (error) {
      console.error('Error during sign out:', error);
    } finally {
      setSession(null);
      setUser(null);
      setProfile(null);
      setBootstrapStore(null);
      localStorage.removeItem('session');
      localStorage.removeItem('user_profile');
    }
  }

  const value = {
    user,
    session,
    profile,
    bootstrapStore,
    loading,
    signIn,
    signUp,
    signOut,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
