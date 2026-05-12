import api from './api';
import { useAuthStore } from '../store/auth.store';

/**
 * Подтянуть /users/me и обновить user в хранилище (balance, frozenBalance и т.д.).
 * Нужен после операций денег/матча, иначе в шапке остаются устаревшие цифры до перезахода.
 */
export async function refreshSessionUser() {
  const token = useAuthStore.getState().token;
  if (!token) return null;
  try {
    const { data } = await api.get('/users/me');
    useAuthStore.getState().setUser(data);
    return data;
  } catch {
    return null;
  }
}
