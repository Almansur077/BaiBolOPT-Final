import { apiClient } from './api-client';

console.log('API URL:', import.meta.env.VITE_API_URL || '');

export const supabase = apiClient as any;
