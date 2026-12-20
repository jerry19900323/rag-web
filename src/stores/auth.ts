import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import * as authApi from '@/api/auth';
import type { LoginParams, UserInfo } from '@/api/auth';
import { clearNavigationTabStorage } from '@/stores/tabs';

const TOKEN_KEY = 'rag_access_token';
const EXPIRES_AT_KEY = 'rag_access_expires_at';

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem(TOKEN_KEY) || '');
  const user = ref<UserInfo | null>(null);
  const initialized = ref(false);
  const isAuthenticated = computed(() => Boolean(token.value));

  async function signIn(params: LoginParams) {
    const result = await authApi.login(params);
    token.value = result.accessToken;
    user.value = result.user;
    localStorage.setItem(TOKEN_KEY, result.accessToken);
    localStorage.setItem(EXPIRES_AT_KEY, String(Date.now() + result.expiresInSeconds * 1000));
  }

  async function restoreSession() {
    if (!token.value) {
      initialized.value = true;
      return false;
    }
    const expiresAt = Number(localStorage.getItem(EXPIRES_AT_KEY));
    if (expiresAt && Date.now() >= expiresAt) {
      clearSession();
      return false;
    }
    try {
      user.value = await authApi.getCurrentUser();
      return true;
    } catch {
      clearSession();
      return false;
    } finally {
      initialized.value = true;
    }
  }

  async function signOut() {
    try {
      if (token.value) await authApi.logout();
    } finally {
      clearSession();
    }
  }

  function clearSession() {
    token.value = '';
    user.value = null;
    initialized.value = true;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EXPIRES_AT_KEY);
    clearNavigationTabStorage();
  }

  return { token, user, initialized, isAuthenticated, signIn, restoreSession, signOut, clearSession };
});
