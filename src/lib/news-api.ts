import { useEffect, useState, useSyncExternalStore } from 'react';

import { API_URL } from '@/lib/api';

export type NewsItem = {
    id: string;
    textEn: string;
    textId: string;
    imageUrl: string | null;
    gradientFrom: string;
    gradientTo: string;
};

const HEX = /^#[0-9a-fA-F]{6}$/;

export const DEFAULT_NEWS: NewsItem = {
    id: 'default',
    textEn: 'Discover the beauty of Bali in your own style',
    textId: 'Temukan keindahan Bali dengan gayamu sendiri',
    imageUrl: null,
    gradientFrom: '#2A7F78',
    gradientTo: '#12423F',
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function toNews(raw: unknown): NewsItem | null {
    if (!isRecord(raw)) return null;
    const { id, textEn, textId, imageUrl, gradientFrom, gradientTo } = raw;
    if (typeof id !== 'string' || typeof textEn !== 'string' || typeof textId !== 'string') return null;
    return {
        id,
        textEn,
        textId,
        imageUrl: typeof imageUrl === 'string' && imageUrl.startsWith('https://') ? imageUrl : null,
        gradientFrom: typeof gradientFrom === 'string' && HEX.test(gradientFrom) ? gradientFrom : DEFAULT_NEWS.gradientFrom,
        gradientTo: typeof gradientTo === 'string' && HEX.test(gradientTo) ? gradientTo : DEFAULT_NEWS.gradientTo,
    };
}

export async function fetchNews(signal: AbortSignal): Promise<NewsItem[]> {
    const res = await fetch(`${API_URL}/news`, { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Server mengembalikan status ${res.status}`);
    const json: unknown = await res.json();
    const list = isRecord(json) && Array.isArray(json.data) ? json.data : [];
    return list.map(toNews).filter((n): n is NewsItem => n !== null);
}

let version = 0;
let cached: NewsItem[] | null = null;
const listeners = new Set<() => void>();

export function refreshNews(): void {
    version += 1;
    listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};
const getVersion = () => version;

const same = (a: NewsItem[], b: NewsItem[]) => JSON.stringify(a) === JSON.stringify(b);

export function useNews(): { items: NewsItem[]; loading: boolean } {
    const refreshKey = useSyncExternalStore(subscribe, getVersion, getVersion);
    const [items, setItems] = useState<NewsItem[]>(cached ?? [DEFAULT_NEWS]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!API_URL) {
            setLoading(false);
            return;
        }
        const controller = new AbortController();
        setLoading(true);
        fetchNews(controller.signal)
            .then((list) => {
                const next = list.length > 0 ? list : [DEFAULT_NEWS];
                cached = next;
                setItems((current) => (same(current, next) ? current : next));
            })
            .catch(() => {
                
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [refreshKey]);

    return { items, loading };
}