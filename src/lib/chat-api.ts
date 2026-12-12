import { useSyncExternalStore } from 'react';

import { api } from '@/lib/http';

/** Kartu destinasi yang bisa dilampirkan pada jawaban AI. */
export type Place = {
    id: string;
    name: string;
    area: string; // contoh: "Ubud, Gianyar"
    rating?: number;
    hours?: string; // contoh: "09.00-18.00"
    price?: string; // contoh: "Est. IDR 260K-300K"
    imageUrl?: string; // opsional; tanpa gambar, kartu memakai ikon pengganti
};

/** Usulan itinerary dari AI. Urutan dan jam disusun aplikasi (lihat buildItinerary), bukan oleh AI. */
export type ChatPlan = {
    days: number;
    /** null = AI tidak tahu; aplikasi memakai 2 orang */
    travelers: number | null;
    /** id destinasi (termasuk maksimal 1 penginapan) */
    placeIds: string[];
    places: Place[];
};

export type AiReply = {
    text: string;
    places?: Place[];
    plan?: ChatPlan;
};

/**
 * true  = jawaban TIRUAN (untuk mencoba tampilan tanpa backend).
 * false = memanggil backend Anda lewat askRemote().
 */
const USE_MOCK = false;

/** Path endpoint chat di backend Anda. Ubah sesuai API tim. */
const CHAT_PATH = '/chat';

/** Pertanyaan bawaan. Ditampilkan sebagai tombol cepat. */
export const SUGGESTIONS: { label: string; icon: string }[] = [
    { label: 'Recommend me a trip', icon: 'sparkles-outline' },
    { label: 'Best place to visit', icon: 'location-outline' },
    { label: 'Local food recommendation', icon: 'restaurant-outline' },
    { label: 'Find accommodation', icon: 'home-outline' },
    { label: 'Hidden gems in Bali', icon: 'compass-outline' },
    { label: 'Best beaches for sunset', icon: 'sunny-outline' },
    { label: '3-day itinerary on a budget', icon: 'calendar-outline' },
    { label: 'Best time to visit Bali', icon: 'partly-sunny-outline' },
];

/** Teks tampilan chatbot per bahasa. Pertanyaan bawaan dikirim apa adanya ke AI, jadi AI membalas dalam bahasa yang sama. */
export type ChatCopy = {
    greeting: string;
    unreachable: string;
    placeholder: string;
    attach: string;
    send: string;
    suggestions: { label: string; icon: string }[];
};

const ICONS = [
    'sparkles-outline',
    'location-outline',
    'restaurant-outline',
    'home-outline',
    'compass-outline',
    'sunny-outline',
    'calendar-outline',
    'partly-sunny-outline',
];
const withIcons = (labels: string[]) => labels.map((label, i) => ({ label, icon: ICONS[i] }));

const COPY: Record<'id' | 'en', ChatCopy> = {
    en: {
        greeting:
            "Hi! I'm your Balication AI.\nAsk me anything about Bali - from travel recommendations, activities, accommodation, to custom itineraries.\n\nHow can I help you today?",
        unreachable: 'Sorry, I could not reach the assistant right now. Please try again in a moment.',
        placeholder: 'Type your message...',
        attach: 'Attach image',
        send: 'Send',
        suggestions: withIcons([
            'Recommend me a trip',
            'Best place to visit',
            'Local food recommendation',
            'Find accommodation',
            'Hidden gems in Bali',
            'Best beaches for sunset',
            '3-day itinerary on a budget',
            'Best time to visit Bali',
        ]),
    },
    id: {
        greeting:
            'Hai! Saya AI Balication.\nTanyakan apa saja tentang Bali - mulai dari rekomendasi perjalanan, aktivitas, penginapan, hingga itinerary sesuai keinginan Anda.\n\nAda yang bisa saya bantu hari ini?',
        unreachable: 'Maaf, asisten belum bisa dihubungi saat ini. Coba lagi sebentar lagi.',
        placeholder: 'Ketik pesan Anda...',
        attach: 'Lampirkan gambar',
        send: 'Kirim',
        suggestions: withIcons([
            'Rekomendasikan perjalanan untuk saya',
            'Tempat terbaik untuk dikunjungi',
            'Rekomendasi kuliner lokal',
            'Cari penginapan',
            'Permata tersembunyi di Bali',
            'Pantai terbaik untuk melihat sunset',
            'Itinerary 3 hari hemat',
            'Waktu terbaik berkunjung ke Bali',
        ]),
    },
};

export const chatCopy = (language: string): ChatCopy => COPY[language === 'id' ? 'id' : 'en'];

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Jawaban tiruan berdasarkan kata kunci sederhana. */
async function askMock(question: string): Promise<AiReply> {
    await wait(1100);
    const q = question.toLowerCase();

    if (q.includes('ubud')) {
        return {
            text: 'Of course! Ubud is known for its nature, culture, and peaceful atmosphere. Here are some popular destinations in Ubud that might interest you:',
            places: [
                {
                    id: 'monkey-forest',
                    name: 'Monkey Forest',
                    area: 'Ubud, Gianyar',
                    rating: 4.5,
                    hours: '09.00-18.00',
                    price: 'Est. IDR 260K-300K',
                },
                {
                    id: 'tegallalang',
                    name: 'Tegallalang Rice Terrace',
                    area: 'Tegallalang, Gianyar',
                    rating: 4.6,
                    hours: '08.00-18.00',
                    price: 'Est. IDR 150K-250K',
                },
                {
                    id: 'tirta-empul',
                    name: 'Tirta Empul Temple',
                    area: 'Tampaksiring, Gianyar',
                    rating: 4.7,
                    hours: '08.00-18.00',
                    price: 'Est. IDR 200K-300K',
                },
            ],
        };
    }

    if (q.includes('food') || q.includes('eat') || q.includes('makan')) {
        return {
            text: 'You should try these local favorites: babi guling, nasi campur Bali, lawar, and sate lilit. For a relaxed meal, look for a warung in Ubud or Denpasar.',
        };
    }

    if (q.includes('accommodation') || q.includes('hotel') || q.includes('stay')) {
        return {
            text: 'Tell me your budget and the area you like (for example Seminyak for nightlife, Ubud for nature, Uluwatu for cliffs), and I will suggest places to stay.',
        };
    }

    if (q.includes('beach') || q.includes('sunset')) {
        return {
            text: 'For sunsets, try Seminyak, Jimbaran, and Uluwatu. For calm water, Nusa Dua and Sanur are good choices.',
        };
    }

    return {
        text: 'Happy to help! Tell me where you want to go, how many days you have, and your budget, and I will build a plan for you.',
    };
}

export type AskContext = {
    language: 'id' | 'en';
    /** pesan sebelumnya (tanpa sapaan awal), terlama dulu */
    history?: { role: 'user' | 'assistant'; text: string }[];
};

/** POST /chat { message, language, history } -> { reply, places, plan }. Perlu login. */
async function askRemote(question: string, ctx: AskContext, signal?: AbortSignal): Promise<AiReply> {
    const json = await api<{
        reply?: string;
        places?: (Place & { imageUrl?: string | null })[];
        plan?: (Omit<ChatPlan, 'places'> & { places?: (Place & { imageUrl?: string | null })[] }) | null;
    }>(CHAT_PATH, {
        method: 'POST',
        body: { message: question, language: ctx.language, history: ctx.history ?? [] },
        timeoutMs: 60_000, // model AI bisa lambat
        signal,
    });
    return {
        text: String(json.reply ?? ''),
        places: Array.isArray(json.places)
            ? json.places.map((p) => ({ ...p, imageUrl: p.imageUrl ?? undefined }))
            : undefined,
        plan:
            json.plan && Array.isArray(json.plan.placeIds) && json.plan.placeIds.length > 0
                ? {
                    days: Math.max(1, Number(json.plan.days) || 1),
                    travelers: json.plan.travelers ?? null,
                    placeIds: json.plan.placeIds,
                    places: (json.plan.places ?? []).map((p) => ({ ...p, imageUrl: p.imageUrl ?? undefined })),
                }
                : undefined,
    };
}

export function askAI(question: string, ctx: AskContext, signal?: AbortSignal): Promise<AiReply> {
    return USE_MOCK ? askMock(question) : askRemote(question, ctx, signal);
}

// ---------------------------------------------------------------------------
// Riwayat chat (disimpan di server) dan reset tampilan
// ---------------------------------------------------------------------------

/** Pesan dari server; bentuknya sama dengan ChatMessage di chat-parts + plan. */
export type HistoryItem = {
    id: string;
    role: 'ai' | 'user';
    text: string;
    time: Date;
    places?: Place[];
    plan?: ChatPlan;
};

type RawPlace = Place & { imageUrl?: string | null };
type RawHistory = {
    id: string;
    role: 'ai' | 'user';
    text: string;
    createdAt?: string;
    places?: RawPlace[];
    plan?: { days: number; travelers: number | null; placeIds: string[]; places?: RawPlace[] } | null;
};

const withImage = (p: RawPlace): Place => ({ ...p, imageUrl: p.imageUrl ?? undefined });

/** GET /chat/history: pesan terakhir (terlama dulu) yang belum di-reset. Mode mock tidak punya riwayat. */
export async function fetchChatHistory(language: 'id' | 'en', signal?: AbortSignal): Promise<HistoryItem[]> {
    if (USE_MOCK) return [];
    const json = await api<{ messages?: RawHistory[] }>(`/chat/history?language=${language}&limit=60`, { signal });
    return (json.messages ?? []).map((m) => ({
        id: m.id,
        role: m.role,
        text: m.text,
        time: m.createdAt ? new Date(m.createdAt) : new Date(),
        places: m.places?.map(withImage),
        plan:
            m.plan && m.plan.placeIds?.length
                ? {
                    days: Math.max(1, Number(m.plan.days) || 1),
                    travelers: m.plan.travelers ?? null,
                    placeIds: m.plan.placeIds,
                    places: (m.plan.places ?? []).map(withImage),
                }
                : undefined,
    }));
}

let resetVersion = 0;
const resetListeners = new Set<() => void>();

/**
 * Reset chat: menyembunyikan riwayat dari tampilan. Di server, pesan TIDAK dihapus (log admin tetap lengkap);
 * hanya penanda waktu "dibersihkan" yang disimpan. Layar chat yang sedang terbuka ikut dikosongkan lewat
 * useChatResetVersion().
 */
export async function resetChat(): Promise<void> {
    if (!USE_MOCK) await api('/chat/reset', { method: 'POST' });
    resetVersion += 1;
    resetListeners.forEach((l) => l());
}

/** Naik setiap kali chat di-reset; layar chat memantaunya untuk kembali ke sapaan awal. */
export function useChatResetVersion(): number {
    return useSyncExternalStore(
        (cb) => {
            resetListeners.add(cb);
            return () => resetListeners.delete(cb);
        },
        () => resetVersion,
        () => 0,
    );
}