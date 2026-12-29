import type { Destination } from '@/lib/destinations';
import {
    candidates,
    clampBudget,
    geoOf,
    stopCost,
    type TripDraft,
} from '@/lib/itinerary';
import { getVehicle, haversineKm, isDining, leg, transportCostFor } from '@/lib/trip-planner';

export const MAX_AUTO_MINUTES_FROM_STAY = 90;
export const MAX_AUTO_MINUTES_FOR_MEAL = 30;

const byRating = (a: Destination, b: Destination) => b.rating - a.rating;

function inRegion(d: Destination, draft: TripDraft): boolean {
    if (draft.regencyIds.length === 0) return true;
    return d.regencyId ? draft.regencyIds.includes(d.regencyId) : false;
}

function regionOrAll(list: Destination[], draft: TripDraft): Destination[] {
    const inside = list.filter((d) => inRegion(d, draft));
    return (inside.length > 0 ? inside : list).sort(byRating);
}

export const stayCandidates = (all: Destination[], draft: TripDraft): Destination[] =>
    regionOrAll(all.filter((d) => d.kind === 'Accommodation'), draft);

export const diningCandidates = (all: Destination[], draft: TripDraft): Destination[] =>
    regionOrAll(all.filter(isDining), draft);

export const destinationCandidates = (all: Destination[], draft: TripDraft): Destination[] =>
    candidates(all, draft).filter((d) => d.kind !== 'Accommodation' && !isDining(d));

export function minutesBetween(a: Destination, b: Destination): number | null {
    if (!geoOf(a) || !geoOf(b)) return null;
    return leg(a, b, geoOf).minutes;
}

export function nearestMinutes(d: Destination, anchors: Destination[]): number | null {
    let best: number | null = null;
    for (const a of anchors) {
        const m = minutesBetween(a, d);
        if (m !== null && (best === null || m < best)) best = m;
    }
    return best;
}

export type SortMode = 'rating' | 'near';

export function sortBy(list: Destination[], mode: SortMode, anchors: Destination[]): Destination[] {
    if (mode === 'rating' || anchors.length === 0) return [...list].sort(byRating);
    const cache = new Map<string, number>();
    const dist = (d: Destination) => {
        if (!cache.has(d.id)) cache.set(d.id, nearestMinutes(d, anchors) ?? Number.POSITIVE_INFINITY);
        return cache.get(d.id) as number;
    };
    return [...list].sort((a, b) => dist(a) - dist(b) || b.rating - a.rating);
}

const budgetTotal = (draft: TripDraft) => clampBudget(draft.budget ?? 0);
const nightsOf = (draft: TripDraft) => Math.max(1, draft.days - 1);
const travelersOf = (draft: TripDraft) => Math.max(1, draft.travelers);
export const costOf = (d: Destination, draft: TripDraft) =>
    stopCost(d, travelersOf(draft), nightsOf(draft));

const ESTIMATED_KM_PER_DAY = 30;

export const transportEstimate = (draft: TripDraft): number =>
    transportCostFor(
        getVehicle(draft.vehicleId),
        Array.from({ length: Math.max(1, draft.days) }, () => ESTIMATED_KM_PER_DAY),
        travelersOf(draft),
    );

export function preselectStay(list: Destination[], draft: TripDraft): string | null {
    const cap = budgetTotal(draft) / 2;
    return list.find((d) => costOf(d, draft) <= cap)?.id ?? null;
}

export function budgetLeft(all: Destination[], draft: TripDraft, chosenIds: string[]): number {
    const spent = all
        .filter((d) => chosenIds.includes(d.id))
        .reduce((sum, d) => sum + costOf(d, draft), 0);
    return budgetTotal(draft) - spent - transportEstimate(draft);
}

export function vehicleFits(
    all: Destination[],
    draft: TripDraft,
    vehicleId: string,
    chosenIds: string[],
    reserve: number,
): boolean {
    return budgetLeft(all, { ...draft, vehicleId }, chosenIds) - reserve >= 0;
}

export function cheapestCost(list: Destination[], draft: TripDraft): number {
    return list.length === 0 ? 0 : Math.min(...list.map((d) => costOf(d, draft)));
}

export function preselectDestinations(
    list: Destination[],
    draft: TripDraft,
    stay: Destination | null,
    all: Destination[],
    reserve = 0,
): string[] {
    let budget = budgetLeft(all, draft, stay ? [stay.id] : []) - reserve;
    const maxStops = Math.max(2, draft.days * 3);
    const chosen: string[] = [];
    const take = (d: Destination) => {
        const cost = costOf(d, draft);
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

export function preselectDining(
    list: Destination[],
    draft: TripDraft,
    destinations: Destination[],
    budget: number,
): string[] {
    const chosen: string[] = [];
    let left = budget;
    const take = (d: Destination) => {
        const cost = costOf(d, draft);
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

export const straightKm = (a: Destination, b: Destination): number | null => {
    const pa = geoOf(a);
    const pb = geoOf(b);
    return pa && pb ? haversineKm(pa, pb) : null;
};