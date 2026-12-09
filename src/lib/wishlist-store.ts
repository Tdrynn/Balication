import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { api } from '@/lib/http';

/**
 * Daftar wishlist (id destinasi) yang dibagi ke semua layar.
 * Sumber kebenaran: server (GET/PUT/DELETE /me/wishlist). Di perangkat hanya cache per akun,
 * supaya aplikasi tetap menampilkan wishlist saat offline dan tidak tercampur antar akun.
 */
const cacheKey = (userId: string) => `wishlist_v2_${userId}`;

let ids: string[] = [];
let userId: string | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());

function persist() {
    if (!userId) return;
    AsyncStorage.setItem(cacheKey(userId), JSON.stringify(ids)).catch(() => {
        // tidak fatal
    });
}

/** Dipanggil saat akun berganti/masuk: muat cache akun itu (server menyusul lewat setWishlistFromServer). */
export async function setWishlistUser(next: string | null): Promise<void> {
    userId = next;
    ids = [];
    emit();
    if (!next) return;
    try {
        const raw = await AsyncStorage.getItem(cacheKey(next));
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        // abaikan jika sementara itu akun sudah berganti atau server sudah mengisi
        if (userId === next && ids.length === 0 && Array.isArray(parsed)) {
            ids = parsed.filter((x): x is string => typeof x === 'string');
            emit();
        }
    } catch {
        // mulai kosong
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
    // Ubah dulu supaya ikon hati langsung berubah, lalu beri tahu server
    ids = had ? ids.filter((x) => x !== id) : [...ids, id];
    emit();
    persist();

    api(`/me/wishlist/${encodeURIComponent(id)}`, { method: had ? 'DELETE' : 'PUT' }).catch(() => {
        // gagal (mis. offline): kembalikan, kecuali pengguna sudah mengubahnya lagi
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
