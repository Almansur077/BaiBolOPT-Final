import { apiClient } from './api-client';
import { Database } from './database.types';

type Store = Database['public']['Tables']['stores']['Row'];
type Profile = Database['public']['Tables']['profiles']['Row'];
type PriceAccessPermission = Database['public']['Tables']['price_access_permissions']['Row'];

// Кеш для списка доступа (TTL: 5 минут)
let accessListCache: {
  storeId: string;
  permissions: PriceAccessPermission[];
  timestamp: number;
} | null = null;

const CACHE_TTL = 5 * 60 * 1000; // 5 минут

/**
 * Проверяет, имеет ли пользователь доступ к ценам
 * @param store - Магазин
 * @param profile - Профиль пользователя (может быть null для неавторизованных)
 * @param accessList - Список разрешений на доступ к ценам
 * @returns true если пользователь имеет доступ к ценам
 */
export function hasPriceAccess(
  store: Store | null,
  profile: Profile | null,
  accessList: PriceAccessPermission[] = []
): boolean {
  // Если функция не включена, все видят цены
  if (!store?.restricted_price_access_enabled) {
    return true;
  }

  // Если пользователь не авторизован, нет доступа
  if (!profile) {
    return false;
  }

  // Продавцы, менеджеры и сборщики всегда видят цены
  if (['seller', 'manager', 'picker', 'owner'].includes(profile.role)) {
    return true;
  }

  // Для клиентов проверяем наличие в списке доступа
  if (profile.role === 'customer') {
    return accessList.some(
      (permission) => permission.profile_id === profile.id && permission.store_id === store.id
    );
  }

  return false;
}

/**
 * Загружает список разрешений на доступ к ценам для магазина
 * @param storeId - ID магазина
 * @param forceRefresh - Принудительно обновить кеш
 * @returns Список разрешений
 */
export async function loadPriceAccessList(
  storeId: string,
  forceRefresh: boolean = false
): Promise<PriceAccessPermission[]> {
  // Проверяем кеш
  if (
    !forceRefresh &&
    accessListCache &&
    accessListCache.storeId === storeId &&
    Date.now() - accessListCache.timestamp < CACHE_TTL
  ) {
    return accessListCache.permissions;
  }

  try {
    const result = await apiClient
      .from('price_access_permissions')
      .select('*')
      .eq('store_id', storeId)
      .execute();

    if (result.error) {
      console.error('Error loading price access list:', result.error);
      return [];
    }

    const permissions = (result.data || []) as PriceAccessPermission[];

    // Обновляем кеш
    accessListCache = {
      storeId,
      permissions,
      timestamp: Date.now(),
    };

    return permissions;
  } catch (error) {
    console.error('Error loading price access list:', error);
    return [];
  }
}

/**
 * Предоставляет доступ к ценам клиенту
 * @param storeId - ID магазина
 * @param profileId - ID профиля клиента
 * @returns Созданное разрешение или null при ошибке
 */
export async function grantPriceAccess(
  storeId: string,
  profileId: string
): Promise<PriceAccessPermission | null> {
  try {
    const result = await apiClient
      .from('price_access_permissions')
      .insert({
        store_id: storeId,
        profile_id: profileId,
      })
      .execute();

    if (result.error) {
      console.error('Error granting price access:', result.error);
      return null;
    }

    // Очищаем кеш
    if (accessListCache && accessListCache.storeId === storeId) {
      accessListCache = null;
    }

    return result.data?.[0] as PriceAccessPermission | null;
  } catch (error) {
    console.error('Error granting price access:', error);
    return null;
  }
}

/**
 * Отзывает доступ к ценам у клиента
 * @param permissionId - ID разрешения
 * @param storeId - ID магазина (для очистки кеша)
 * @returns true если успешно
 */
export async function revokePriceAccess(
  permissionId: string,
  storeId: string
): Promise<boolean> {
  try {
    const result = await apiClient
      .from('price_access_permissions')
      .delete()
      .eq('id', permissionId)
      .execute();

    if (result.error) {
      console.error('Error revoking price access:', result.error);
      return false;
    }

    // Очищаем кеш
    if (accessListCache && accessListCache.storeId === storeId) {
      accessListCache = null;
    }

    return true;
  } catch (error) {
    console.error('Error revoking price access:', error);
    return false;
  }
}

/**
 * Очищает кеш списка доступа
 */
export function clearPriceAccessCache(): void {
  accessListCache = null;
}

