import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { api } from '@/lib/http';

const cacheKey = (userId: string) => `wishlist_v2_${userId}`;

let ids: string[] = [];
let userId: string | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());

function persist() {
    if (!userId) return;
    AsyncStorage.setItem(cacheKey(userId), JSON.stringify(ids)).catch(() => {
        
    });
}

export async function setWishlistUser(next: string | null): Promise<void> {
    userId = next;
    ids = [];
    emit();
    if (!next) return;
    try {
        const raw = await AsyncStorage.getItem(cacheKey(next));
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        if (userId === next && ids.length === 0 && Array.isArray(parsed)) {
            ids = parsed.filter((x): x is string => typeof x === 'string');
            emit();
        }
    } catch {
        
    }
}

export function setWishlistFromServer(serverIds: string[]) {
    ids = serverIds;
    emit();
    persist();
}

export const resetWishlist = () => {
    void setWishlistUser(null);
};

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

const getSnapshot = () => ids;

export function toggleWishlist(id: string) {
    const had = ids.includes(id);
    ids = had ? ids.filter((x) => x !== id) : [...ids, id];
    emit();
    persist();

    api(`/me/wishlist/${encodeURIComponent(id)}`, { method: had ? 'DELETE' : 'PUT' }).catch(() => {
        if (ids.includes(id) === had) return;
        ids = had ? [...ids, id] : ids.filter((x) => x !== id);
        emit();
        persist();
    });
}

export function useWishlist() {
    const list = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
    return {
        ids: list,
        has: (id: string) => list.includes(id),
        toggle: toggleWishlist,
    };
}
