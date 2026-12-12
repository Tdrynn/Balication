/**
 * Klien HTTP ke backend Balication.
 * - Menyimpan token di SecureStore (terenkripsi), bukan AsyncStorage.
 * - Menambahkan Authorization dan Accept-Language otomatis.
 * - Jika menerima 401, mencoba memperbarui token SEKALI, lalu mengulang permintaan.
 *
 * Pasang paketnya:  npx expo install expo-secure-store
 */
import * as SecureStore from 'expo-secure-store';

import { API_URL } from '@/lib/api';

const ACCESS_KEY = 'balication_access_token';
const REFRESH_KEY = 'balication_refresh_token';

let access: string | null = null;
let refresh: string | null = null;
let language: 'id' | 'en' = 'en';
let onSessionExpired: (() => void) | null = null;

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const setApiLanguage = (next: 'id' | 'en') => {
  language = next;
};
export const getApiLanguage = () => language;

/** Dipanggil ketika sesi benar-benar berakhir (refresh token ditolak server). */
export const setSessionExpiredHandler = (handler: (() => void) | null) => {
  onSessionExpired = handler;
};

export async function loadTokens(): Promise<void> {
  try {
    [access, refresh] = await Promise.all([
      SecureStore.getItemAsync(ACCESS_KEY),
      SecureStore.getItemAsync(REFRESH_KEY),
    ]);
  } catch {
    access = null;
    refresh = null;
  }
}

export const hasTokens = () => access !== null && refresh !== null;

export async function saveTokens(accessToken: string, refreshToken: string): Promise<void> {
  access = accessToken;
  refresh = refreshToken;
  try {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_KEY, accessToken),
      SecureStore.setItemAsync(REFRESH_KEY, refreshToken),
    ]);
  } catch {
    // tidak fatal: sesi hanya tidak diingat setelah aplikasi ditutup
  }
}

export async function clearTokens(): Promise<void> {
  access = null;
  refresh = null;
  try {
    await Promise.all([SecureStore.deleteItemAsync(ACCESS_KEY), SecureStore.deleteItemAsync(REFRESH_KEY)]);
  } catch {
    // abaikan
  }
}

type RefreshResult = 'ok' | 'rejected' | 'network';
let refreshing: Promise<RefreshResult> | null = null;

function refreshTokens(): Promise<RefreshResult> {
  if (!refresh) return Promise.resolve('rejected');
  if (!refreshing) {
    const token = refresh;
    refreshing = (async (): Promise<RefreshResult> => {
      try {
        const res = await fetch(`${API_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ refreshToken: token }),
        });
        if (res.status === 401 || res.status === 403 || res.status === 422) return 'rejected';
        if (!res.ok) return 'network';
        const json = (await res.json()) as { accessToken: string; refreshToken: string };
        await saveTokens(json.accessToken, json.refreshToken);
        return 'ok';
      } catch {
        return 'network';
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

type Options = Omit<RequestInit, 'body'> & {
  /** objek apa pun; otomatis di-JSON-kan */
  body?: unknown;
  /** false untuk endpoint publik (login, daftar, daftar destinasi) */
  auth?: boolean;
  timeoutMs?: number;
};

const networkError = () => new ApiError(0, 'NETWORK', 'Tidak bisa terhubung ke server.');

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  if (!API_URL) {
    throw new ApiError(0, 'NO_API_URL', 'EXPO_PUBLIC_API_URL belum diatur di file .env');
  }
  const { body, auth = true, timeoutMs = 15000, headers, signal, ...rest } = options;

  const run = async (): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    signal?.addEventListener('abort', () => controller.abort());
    try {
      return await fetch(`${API_URL}${path}`, {
        ...rest,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'Accept-Language': language,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(auth && access ? { Authorization: `Bearer ${access}` } : {}),
          ...(headers as Record<string, string> | undefined),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  let res: Response;
  try {
    res = await run();
  } catch (e) {
    if (signal?.aborted) throw e; // dibatalkan sengaja (mis. layar ditutup)
    throw networkError();
  }

  if (res.status === 401 && auth && refresh) {
    const result = await refreshTokens();
    if (result === 'ok') {
      try {
        res = await run();
      } catch {
        throw networkError();
      }
    } else if (result === 'rejected') {
      await clearTokens();
      onSessionExpired?.();
    }
  }

  if (!res.ok) {
    let code = 'ERROR';
    let message = `Server mengembalikan status ${res.status}`;
    try {
      const json = (await res.json()) as { error?: { code?: string; message?: string } };
      if (json.error?.code) code = json.error.code;
      if (json.error?.message) message = json.error.message;
    } catch {
      // badan bukan JSON
    }
    throw new ApiError(res.status, code, message);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
