import { createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';

import { useAuth } from '@/context/auth';
import { MIN_CATEGORIES, findCategory } from '@/lib/preference-categories';
import { getPrefsSnapshot, savePrefsRemote, setPrefsLocal, subscribePrefs } from '@/lib/user-data';

type PreferencesContextValue = {
    loaded: boolean;
    done: boolean;
    categories: string[];
    save: (ids: string[]) => void;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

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
