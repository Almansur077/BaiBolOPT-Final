const API_URL = import.meta.env.VITE_API_URL || '';

let currentToken: string | null = null;
let currentUser: any = null;

export class ApiClient {
  private token: string | null = null;

  constructor() {
    this.token = this.getTokenFromStorage();
    currentToken = this.token;
  }

  private getTokenFromStorage(): string | null {
    const session = localStorage.getItem('session');
    if (session) {
      try {
        const parsed = JSON.parse(session);
        return parsed.access_token || null;
      } catch {
        return null;
      }
    }
    return null;
  }

  private getHeaders() {
    this.token = this.getTokenFromStorage();
    currentToken = this.token;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    return headers;
  }

  private async request(url: string, options: RequestInit = {}, retryWithoutToken = false): Promise<any> {
    const headers = retryWithoutToken 
      ? { 'Content-Type': 'application/json', ...options.headers }
      : { ...this.getHeaders(), ...options.headers };

    const response = await fetch(`${API_URL}${url}`, {
      ...options,
      headers,
    });

    // Если получили 401 и это публичный маршрут (только GET), повторяем запрос без токена
    if (!response.ok && response.status === 401 && !retryWithoutToken) {
      const publicTables = ['product_variants', 'product_images', 'products', 'categories', 'stores', 'custom_payment_methods'];
      const isPublicGet =
        (options.method === 'GET' || !options.method) &&
        (publicTables.some((table) => url.includes(`/api/${table}`)) ||
          (url.includes('/api/products/') && url.includes('/detail')));

      if (isPublicGet) {
        return this.request(url, options, true);
      }

      // 401 на защищённом маршруте — сессия истекла или токен недействителен
      this.token = null;
      currentToken = null;
      currentUser = null;
      localStorage.removeItem('session');
      localStorage.removeItem('user_profile');
      throw new Error('Сессия истекла. Войдите снова.');
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Unknown error' }));

      const isTelegramBots401 = response.status === 401 && url.includes('/api/telegram_bots');
      if (!isTelegramBots401) {
        console.error('=== API REQUEST ERROR ===');
        console.error('URL:', `${API_URL}${url}`);
        console.error('Status:', response.status, response.statusText);
        console.error('Error:', error);
        // Request body intentionally not logged — may contain passwords and sensitive data
      }

      throw new Error(error.error || error.message || 'Request failed');
    }

    const data = await response.json();
    
    // Extract count from Content-Range header if present
    const contentRange = response.headers.get('Content-Range');
    if (contentRange && typeof data === 'object' && !('count' in data)) {
      // Content-Range format: "0-9/100" -> extract 100
      const match = contentRange.match(/\/(\d+)$/);
      if (match) {
        (data as any).count = parseInt(match[1], 10);
      }
    }
    
    return data;
  }

  auth = {
    signUp: async (data: { email: string; password: string; [key: string]: any }) => {
      const result = await this.request('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify(data),
      });

      this.token = result.session.access_token;
      currentToken = this.token;
      currentUser = result.user;
      
      // Сохраняем токен в localStorage
      localStorage.setItem('session', JSON.stringify({
        access_token: this.token,
        user: result.user,
      }));

      return { data: result, error: null };
    },

    signInWithPassword: async (data: { email: string; password: string }) => {
      try {
        const result = await this.request('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify(data),
        });

        this.token = result.session.access_token;
        currentToken = this.token;
        currentUser = result.user;
        
        // Сохраняем токен в localStorage
        localStorage.setItem('session', JSON.stringify({
          access_token: this.token,
          user: result.user,
        }));

        return { data: result, error: null };
      } catch (error: any) {
        return { data: null, error: { message: error.message } };
      }
    },

    signOut: async () => {
      try {
        await this.request('/api/auth/logout', { method: 'POST' });
      } catch (error) {
        // Игнорируем ошибки при выходе
      }
      this.token = null;
      currentToken = null;
      currentUser = null;
      localStorage.removeItem('session');
      return { error: null };
    },

    getSession: async () => {
      if (!this.token) {
        return { data: { session: null }, error: null };
      }

      try {
        const user = await this.request('/api/auth/user');
        currentUser = user.user;
        return {
          data: {
            session: {
              access_token: this.token,
              user: user.user,
            },
          },
          error: null,
        };
      } catch (error) {
        this.token = null;
        currentToken = null;
        currentUser = null;
        localStorage.removeItem('session');
        return { data: { session: null }, error: null };
      }
    },

    getUser: async () => {
      if (!this.token) {
        return { data: { user: null }, error: null };
      }

      try {
        const result = await this.request('/api/auth/user');
        currentUser = result.user;
        return { data: result, error: null };
      } catch (error: any) {
        return { data: { user: null }, error: { message: error.message } };
      }
    },

    onAuthStateChange: (callback: (event: string, session: any) => void) => {
      setTimeout(() => {
        if (currentToken && currentUser) {
          callback('SIGNED_IN', {
            access_token: currentToken,
            user: currentUser,
          });
        } else {
          callback('SIGNED_OUT', null);
        }
      }, 0);

      return {
        data: { subscription: { unsubscribe: () => {} } },
      };
    },
  };

  /** GET /api/products/{id}/detail — один ответ с variants, images, category, brand (публичный маршрут). */
  getProductDetail = async (productId: string): Promise<{ data: { variants: any[]; images: any[]; category: any; brand: any } | null; error: { message: string } | null }> => {
    try {
      const data = await this.request(`/api/products/${productId}/detail`);
      return { data, error: null };
    } catch (error: any) {
      return { data: null, error: { message: error?.message || 'Request failed' } };
    }
  };

  /** GET запрос к произвольному URL (с тем же базовым URL и авторизацией). Для кастомных эндпоинтов, например /api/orders/stats. */
  get = async (pathWithQuery: string): Promise<any> => {
    const path = pathWithQuery.startsWith('/') ? pathWithQuery : `/${pathWithQuery}`;
    return this.request(path);
  };

  from = (table: string) => {
    return new QueryBuilder(table, this);
  };

  /** Явный PATCH запрос к ресурсу по id (гарантированно отправляет обновление). */
  patch = async (table: string, id: string | number, data: Record<string, unknown>): Promise<{ data: any; error: { message: string } | null }> => {
    try {
      const url = `/api/${table}/${String(id)}`;
      const result = await this.request(url, {
        method: 'PATCH',
        body: JSON.stringify(data),
      });
      return { data: result, error: null };
    } catch (error: any) {
      return { data: null, error: { message: error?.message || 'Request failed' } };
    }
  };

  storage = {
    from: (bucket: string) => ({
      upload: async (path: string, file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        if (path) {
          formData.append('path', path);
        }

        const response = await fetch(`${API_URL}/api/upload`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.token}`,
          },
          body: formData,
        });

        if (!response.ok) {
          const error = await response.json().catch(() => ({ error: 'Upload failed' }));
          return { data: null, error };
        }

        const data = await response.json();
        return { data: { path: data.url || data.path || data.file }, error: null };
      },

      getPublicUrl: (path: string) => {
        return {
          data: {
            publicUrl: path.startsWith('http') ? path : `${API_URL}/storage/${path}`,
          },
        };
      },
    }),
  };

  rpc = async (fnName: string, params: any = {}) => {
    try {
      const result = await this.request(`/api/rpc/${fnName}`, {
        method: 'POST',
        body: JSON.stringify(params),
      });

      // Laravel RPC возвращает данные напрямую или в формате {data: ...}
      if (result && typeof result === 'object' && 'data' in result) {
        return { data: result.data, error: null };
      }
      return { data: result, error: null };
    } catch (error: any) {
      return { data: null, error: { message: error.message } };
    }
  };
}

class QueryBuilder {
  private table: string;
  private client: ApiClient;
  private filters: Record<string, any> = {};
  private selectFields: string = '*';
  private orderByFields: Array<{ field: string; ascending: boolean }> = [];
  private limitValue: number | null = null;
  private singleResult: boolean = false;
  private maybeSingleResult: boolean = false;
  private rangeFrom: number | null = null;
  private rangeTo: number | null = null;
  private countOption: string | null = null;
  private insertData: any = null;
  private updateData: any = null;
  private deleteOperation: boolean = false;

  constructor(table: string, client: ApiClient) {
    this.table = table;
    this.client = client;
  }

  select(fields: string = '*', options?: { count?: string }) {
    this.selectFields = fields;
    if (options?.count) {
      this.countOption = options.count;
    }
    return this;
  }

  range(from: number, to: number) {
    this.rangeFrom = from;
    this.rangeTo = to;
    return this;
  }

  eq(column: string, value: any) {
    this.filters[`${column}.eq`] = value;
    return this;
  }

  neq(column: string, value: any) {
    this.filters[`${column}.neq`] = value;
    return this;
  }

  gt(column: string, value: any) {
    this.filters[`${column}.gt`] = value;
    return this;
  }

  gte(column: string, value: any) {
    this.filters[`${column}.gte`] = value;
    return this;
  }

  lt(column: string, value: any) {
    this.filters[`${column}.lt`] = value;
    return this;
  }

  lte(column: string, value: any) {
    this.filters[`${column}.lte`] = value;
    return this;
  }

  like(column: string, pattern: string) {
    this.filters[`${column}.like`] = pattern;
    return this;
  }

  ilike(column: string, pattern: string) {
    this.filters[`${column}.ilike`] = pattern;
    return this;
  }

  in(column: string, values: any[]) {
    this.filters[`${column}.in`] = `(${values.join(',')})`;
    return this;
  }

  or(condition: string) {
    this.filters['or'] = condition;
    return this;
  }

  not(column: string, operator: string, value: any) {
    this.filters[`${column}.not.${operator}`] = value;
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.orderByFields.push({
      field: column,
      ascending: options?.ascending !== false,
    });
    return this;
  }

  limit(count: number) {
    this.limitValue = count;
    return this;
  }

  single() {
    this.singleResult = true;
    return this;
  }

  maybeSingle() {
    this.maybeSingleResult = true;
    return this;
  }

  insert(data: any) {
    this.insertData = data;
    return this;
  }

  update(data: any) {
    this.updateData = data;
    return this;
  }

  delete() {
    this.deleteOperation = true;
    return this;
  }

  async execute() {
    try {
      if (this.insertData) {
        const result = await this.client['request'](`/api/${this.table}`, {
          method: 'POST',
          body: JSON.stringify(this.insertData),
        });

        return { data: result, error: null };
      }

      if (this.updateData) {
        // Для update нужно извлечь ID из фильтров
        // Может быть в filters.id или filters['id.eq']
        let id = this.filters.id || this.filters['id.eq'];
        
        // Если ID не найден, проверяем все фильтры с ключом, содержащим 'id'
        if (!id) {
          for (const key in this.filters) {
            if (key.includes('id') && key.includes('eq')) {
              id = this.filters[key];
              break;
            }
          }
        }
        
        if (!id) {
          console.error('ID not found in filters:', this.filters);
          throw new Error('ID is required for update');
        }

        // Убеждаемся, что ID - это строка
        const idString = String(id);
        const url = `/api/${this.table}/${idString}`;

        const result = await this.client['request'](url, {
          method: 'PATCH',
          body: JSON.stringify(this.updateData),
        });

        return { data: result, error: null };
      }

      if (this.deleteOperation) {
        // Для delete нужно извлечь ID из фильтров
        // Может быть в filters.id или filters['id.eq']
        let id = this.filters.id || this.filters['id.eq'];
        
        if (!id) {
          throw new Error('ID is required for delete');
        }

        const result = await this.client['request'](`/api/${this.table}/${id}`, {
          method: 'DELETE',
        });

        return { data: result, error: null };
      }

      const params = new URLSearchParams();
      // Удаляем переносы строк и лишние пробелы из select
      const cleanSelect = this.selectFields.replace(/\s+/g, ' ').trim();
      params.append('select', cleanSelect);

      Object.entries(this.filters).forEach(([key, value]) => {
        params.append(key, String(value));
      });

      if (this.orderByFields.length > 0) {
        const orderParams = this.orderByFields.map(
          (order) => `${order.field}.${order.ascending ? 'asc' : 'desc'}`
        );
        orderParams.forEach((orderParam) => {
          params.append('order', orderParam);
        });
      }

      if (this.limitValue) {
        params.append('limit', String(this.limitValue));
      }

      if (this.rangeFrom !== null && this.rangeTo !== null) {
        params.append('offset', String(this.rangeFrom));
        params.append('limit', String(this.rangeTo - this.rangeFrom + 1));
      }

      if (this.countOption) {
        params.append('count', this.countOption);
      }

      const queryString = params.toString();
      const url = queryString ? `/api/${this.table}?${queryString}` : `/api/${this.table}`;

      const result = await this.client['request'](url);

      // Laravel returns array directly, count is extracted from Content-Range header in request()
      const data = Array.isArray(result) ? result : (result.data || result);
      const count = result.count || (Array.isArray(result) ? result.length : 0);

      if (this.singleResult) {
        if (data.length === 0) {
          throw new Error('No rows found');
        }
        return { data: data[0], error: null };
      }

      if (this.maybeSingleResult) {
        return { data: data.length > 0 ? data[0] : null, error: null };
      }

      if (this.countOption === 'exact') {
        return {
          data,
          count,
          error: null
        };
      }

      return { data, error: null };
    } catch (error: any) {
      return { data: null, error: { message: error.message } };
    }
  }

  then(resolve: any, reject: any) {
    return this.execute().then(resolve, reject);
  }
}

export const apiClient = new ApiClient();
