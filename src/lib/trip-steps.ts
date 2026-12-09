/**
 * Logika tiga langkah menyusun itinerary: 1) penginapan  2) destinasi  3) tempat makan.
 * Tempat: src/lib/trip-steps.ts
 *
 * Urutannya sengaja begitu: penginapan menjadi titik awal/akhir tiap hari, jadi dipilih lebih dulu agar daftar
 * destinasi bisa diurutkan menurut jarak dari penginapan; tempat makan dipilih terakhir karena paling pas
 * dekat tempat yang dikunjungi.
 */
import type { Destination } from '@/lib/destinations';
import {
    BUDGET_OPTIONS,
    candidates,
    geoOf,
    stopCost,
    type TripDraft,
} from '@/lib/itinerary';
import { haversineKm, isDining, leg } from '@/lib/trip-planner';

/** Tempat yang lebih jauh dari ini (menit) dari penginapan tidak dipilih otomatis. */
export const MAX_AUTO_MINUTES_FROM_STAY = 90;
/** Tempat makan pilihan otomatis harus sedekat ini (menit) dari salah satu destinasi terpilih. */
export const MAX_AUTO_MINUTES_FOR_MEAL = 30;

const byRating = (a: Destination, b: Destination) => b.rating - a.rating;

function inRegion(d: Destination, draft: TripDraft): boolean {
    if (draft.regencyIds.length === 0) return true;
    return d.regencyId ? draft.regencyIds.includes(d.regencyId) : false;
}

/** Wilayah dipatuhi; jika tidak ada yang cocok, tampilkan semua supaya layar tidak kosong. */
function regionOrAll(list: Destination[], draft: TripDraft): Destination[] {
    const inside = list.filter((d) => inRegion(d, draft));
    return (inside.length > 0 ? inside : list).sort(byRating);
}

export const stayCandidates = (all: Destination[], draft: TripDraft): Destination[] =>
    regionOrAll(all.filter((d) => d.kind === 'Accommodation'), draft);

export const diningCandidates = (all: Destination[], draft: TripDraft): Destination[] =>
    regionOrAll(all.filter(isDining), draft);

/** Destinasi dan aktivitas (tanpa penginapan dan tempat makan), mengikuti kategori dan wilayah dari formulir. */
export const destinationCandidates = (all: Destination[], draft: TripDraft): Destination[] =>
    candidates(all, draft).filter((d) => d.kind !== 'Accommodation' && !isDining(d));

// ---------------------------------------------------------------------------
// Jarak
// ---------------------------------------------------------------------------

/** Perkiraan menit berkendara; null bila koordinat tidak ada. */
export function minutesBetween(a: Destination, b: Destination): number | null {
    if (!geoOf(a) || !geoOf(b)) return null;
    return leg(a, b, geoOf).minutes;
}

/** Menit ke tempat terdekat di `anchors`; null bila tidak ada pembanding. */
export function nearestMinutes(d: Destination, anchors: Destination[]): number | null {
    let best: number | null = null;
    for (const a of anchors) {
        const m = minutesBetween(a, d);
        if (m !== null && (best === null || m < best)) best = m;
    }
    return best;
}

export type SortMode = 'rating' | 'near';

/** 'near': yang terdekat dari `anchors` dulu (tanpa koordinat di akhir); 'rating': rating tertinggi dulu. */
export function sortBy(list: Destination[], mode: SortMode, anchors: Destination[]): Destination[] {
    if (mode === 'rating' || anchors.length === 0) return [...list].sort(byRating);
    const cache = new Map<string, number>();
    const dist = (d: Destination) => {
        if (!cache.has(d.id)) cache.set(d.id, nearestMinutes(d, anchors) ?? Number.POSITIVE_INFINITY);
        return cache.get(d.id) as number;
    };
    return [...list].sort((a, b) => dist(a) - dist(b) || b.rating - a.rating);
}

// ---------------------------------------------------------------------------
// Pilihan awal (sudah tercentang) tiap langkah
// ---------------------------------------------------------------------------

const budgetPerPerson = (draft: TripDraft) =>
    BUDGET_OPTIONS.find((b) => b.id === draft.budgetId)?.max ?? Number.POSITIVE_INFINITY;
const nightsOf = (draft: TripDraft) => Math.max(1, draft.days - 1);
const travelersOf = (draft: TripDraft) => Math.max(1, draft.travelers);
const perPerson = (d: Destination, draft: TripDraft) =>
    stopCost(d, travelersOf(draft), nightsOf(draft)) / travelersOf(draft);

/** Penginapan berating tertinggi yang biayanya tidak melebihi separuh anggaran. */
export function preselectStay(list: Destination[], draft: TripDraft): string | null {
    const cap = budgetPerPerson(draft) / 2;
    return list.find((d) => perPerson(d, draft) <= cap)?.id ?? null;
}

/** Sisa anggaran per orang setelah penginapan. */
export function budgetLeft(all: Destination[], draft: TripDraft, chosenIds: string[]): number {
    const spent = all
        .filter((d) => chosenIds.includes(d.id))
        .reduce((sum, d) => sum + perPerson(d, draft), 0);
    return budgetPerPerson(draft) - spent;
}

/**
 * Destinasi berating tertinggi sampai anggaran habis. Yang dekat penginapan didahulukan; yang jauh hanya dipakai
 * bila yang dekat kurang dari 2.
 */
export function preselectDestinations(
    list: Destination[],
    draft: TripDraft,
    stay: Destination | null,
    all: Destination[],
): string[] {
    let budget = budgetLeft(all, draft, stay ? [stay.id] : []);
    const maxStops = Math.max(2, draft.days * 3);
    const chosen: string[] = [];
    const take = (d: Destination) => {
        const cost = perPerson(d, draft);
        if (chosen.length >= maxStops || cost > budget || chosen.includes(d.id)) return;
        budget -= cost;
        chosen.push(d.id);
    };
    const near = (d: Destination) => {
        if (!stay) return true;
        const m = minutesBetween(stay, d);
        return m === null || m <= MAX_AUTO_MINUTES_FROM_STAY;
    };
    list.filter(near).forEach(take);
    if (chosen.length < Math.min(2, maxStops)) list.forEach(take);
    return chosen;
}

/** Satu tempat makan per hari: berating tertinggi yang dekat destinasi terpilih dan masih muat anggaran. */
export function preselectDining(
    list: Destination[],
    draft: TripDraft,
    destinations: Destination[],
    budget: number,
): string[] {
    const chosen: string[] = [];
    let left = budget;
    const take = (d: Destination) => {
        const cost = perPerson(d, draft);
        if (chosen.length >= Math.max(1, draft.days) || cost > left || chosen.includes(d.id)) return;
        left -= cost;
        chosen.push(d.id);
    };
    const close = (d: Destination) => {
        const m = nearestMinutes(d, destinations);
        return m === null || m <= MAX_AUTO_MINUTES_FOR_MEAL;
    };
    list.filter(close).forEach(take);
    return chosen;
}

/** Hanya untuk uji/diagnosa: jarak garis lurus (km) antar dua tempat. */
export const straightKm = (a: Destination, b: Destination): number | null => {
    const pa = geoOf(a);
    const pb = geoOf(b);
    return pa && pb ? haversineKm(pa, pb) : null;
};