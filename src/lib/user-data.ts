import AsyncStorage from '@react-native-async-storage/async-storage';

import { api } from '@/lib/http';
import { loadItineraryFromServer, resetItinerary } from '@/lib/itinerary';
import { resetWishlist, setWishlistFromServer, setWishlistUser } from '@/lib/wishlist-store';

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
    
  }
}

export function setPrefsLocal(userId: string, ids: string[]) {
  prefs = { ...prefs, [userId]: ids };
  emit();
  AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs)).catch(() => {
    
  });
}

export async function savePrefsRemote(ids: string[]): Promise<void> {
  await api('/me/preferences', { method: 'PUT', body: { categories: ids } });
}

export async function bootstrapUserData(userId: string): Promise<void> {
  setWishlistUser(userId);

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

export function clearUserData(): void {
  resetWishlist();
  resetItinerary();
}
