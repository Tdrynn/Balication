import { createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';

import { useAuth } from '@/context/auth';
import { MIN_CATEGORIES, findCategory } from '@/lib/preference-categories';
import { getPrefsSnapshot, savePrefsRemote, setPrefsLocal, subscribePrefs } from '@/lib/user-data';

type PreferencesContextValue = {
    /** selalu true: cache preferensi dimuat oleh AuthProvider sebelum aplikasi siap */
    loaded: boolean;
    /** true jika akun yang sedang aktif sudah memilih preferensi */
    done: boolean;
    /** id kategori pilihan akun yang sedang aktif */
    categories: string[];
    save: (ids: string[]) => void;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

/**
 * Harus berada di dalam AuthProvider (membutuhkan akun yang aktif).
 * Preferensi dimuat dari server saat login (lihat bootstrapUserData di lib/user-data.ts).
 */
export function PreferencesProvider({ children }: { children: ReactNode }) {
    const { account } = useAuth();
    const userId = account?.id ?? null;
    const all = useSyncExternalStore(subscribePrefs, getPrefsSnapshot, getPrefsSnapshot);

    const categories = useMemo(() => {
        const saved = userId ? all[userId] : undefined;
        return Array.isArray(saved) ? saved.filter((id) => findCategory(id)) : [];
    }, [userId, all]);

    const save = useCallback(
        (ids: string[]) => {
            if (!userId) return;
            setPrefsLocal(userId, ids);
            savePrefsRemote(ids).catch(() => {
                // offline: tersimpan di perangkat; akan terkirim lagi saat pengguna menyimpan berikutnya
            });
        },
        [userId],
    );

    const value = useMemo(
        () => ({ loaded: true, done: categories.length >= MIN_CATEGORIES, categories, save }),
        [categories, save],
    );

    return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
    const context = useContext(PreferencesContext);
    if (!context) throw new Error('usePreferences harus dipakai di dalam <PreferencesProvider>');
    return context;
}
