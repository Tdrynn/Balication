/**
 * Data milik akun yang sedang masuk: dimuat dari server saat login/pulih sesi, dan dibersihkan saat keluar.
 * Juga menyimpan preferensi (per id akun) di perangkat agar aplikasi tetap bisa dibuka tanpa internet.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { api } from '@/lib/http';
import { loadItineraryFromServer, resetItinerary } from '@/lib/itinerary';
import { resetWishlist, setWishlistFromServer, setWishlistUser } from '@/lib/wishlist-store';

// ---------------------------------------------------------------------------
// Preferensi (disimpan per id akun)
// ---------------------------------------------------------------------------
const PREFS_KEY = 'preferences_v2';

type PrefsMap = Record<string, string[]>;
let prefs: PrefsMap = {};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const subscribePrefs = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
/** Objek baru setiap berubah (syarat useSyncExternalStore). */
export const getPrefsSnapshot = () => prefs;

export async function loadPrefsCache(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      prefs = parsed as PrefsMap;
      emit();
    }
  } catch {
    // mulai kosong
  }
}

export function setPrefsLocal(userId: string, ids: string[]) {
  prefs = { ...prefs, [userId]: ids };
  emit();
  AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs)).catch(() => {
    // tidak fatal
  });
}

/** Kirim preferensi ke server (dipanggil setelah setPrefsLocal). */
export async function savePrefsRemote(ids: string[]): Promise<void> {
  await api('/me/preferences', { method: 'PUT', body: { categories: ids } });
}

// ---------------------------------------------------------------------------
// Muat dan bersihkan
// ---------------------------------------------------------------------------

/**
 * Ambil preferensi, wishlist, dan itinerary terakhir dari server.
 * Tidak pernah melempar error: jika server tak terjangkau, data tersimpan di perangkat dipakai.
 */
export async function bootstrapUserData(userId: string): Promise<void> {
  setWishlistUser(userId); // muat cache wishlist akun ini lebih dulu

  const [prefsResult, wishlistResult] = await Promise.allSettled([
    api<{ categories: string[] }>('/me/preferences', { timeoutMs: 8000 }),
    api<{ ids: string[] }>('/me/wishlist', { timeoutMs: 8000 }),
    loadItineraryFromServer(),
  ]);

  if (prefsResult.status === 'fulfilled' && Array.isArray(prefsResult.value.categories)) {
    setPrefsLocal(userId, prefsResult.value.categories);
  }
  if (wishlistResult.status === 'fulfilled' && Array.isArray(wishlistResult.value.ids)) {
    setWishlistFromServer(wishlistResult.value.ids);
  }
}

/** Dipanggil saat keluar: kosongkan data akun dari memori (cache per akun di perangkat dibiarkan). */
export function clearUserData(): void {
  resetWishlist();
  resetItinerary();
}
