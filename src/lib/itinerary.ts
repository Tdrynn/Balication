import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { REGENCIES, findRegencyByText } from '@/lib/regencies';
import { ApiError, api } from '@/lib/http';
import { matchedCategories } from '@/lib/preference-categories';
import { normalize, type Destination } from '@/lib/destinations';
import type { TranslationKey } from '@/lib/translations';
import { fetchRoadLegs } from '@/lib/routes';
import {
    DEFAULT_DEPART,
    DEFAULT_RETURN,
    DEFAULT_VEHICLE,
    applyRoadLegs,
    carsNeeded,
    clampWindow,
    dayEndMinutes,
    dayFits,
    dayWindowOf,
    earliestOf,
    getVehicle,
    leg,
    planDays,
    totalKm as sumKm,
    transportCostFor,
    type Geo,
    type TimedDay,
} from '@/lib/trip-planner';

export const MIN_BUDGET = 300_000;
export const isBudgetValid = (n: number | null) =>n != null && n >= MIN_BUDGET;

export function parseBudget(text: string): number {
    const n = parseInt(text.replace(/\D/g, ''), 10);
    return Number.isFinite(n) ? n : 0;
}

export const clampBudget = (n: number) => Math.max(MIN_BUDGET, Number.isFinite(n) ? n : MIN_BUDGET);

export const DURATION_OPTIONS = [1, 2, 3, 4, 5, 7];
export const TRAVELER_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10];

export type TripDraft = {
    categories: string[];
    regencyIds: string[];
    budget: number | null;
    days: number;
    travelers: number;
    selectedIds: string[];
    vehicleId?: string;
    stayId?: string | null;
    destinationIds?: string[];
    departMinutes?: number;
    returnMinutes?: number;
    extend?: boolean;
    moveStay?: boolean;
};

const EMPTY_DRAFT: TripDraft = {
    categories: [],
    regencyIds: [],
    budget: null,
    days: 0,
    travelers: 0,
    selectedIds: [],
    vehicleId: DEFAULT_VEHICLE,
    stayId: null,
    destinationIds: [],
    departMinutes: DEFAULT_DEPART,
    returnMinutes: DEFAULT_RETURN,
    extend: false,
    moveStay: false,
};

function createStore<T>(initial: T, storageKey?: string) {
    let value = initial;
    let loaded = !storageKey;
    const listeners = new Set<() => void>();
    const emit = () => listeners.forEach((l) => l());

    async function load() {
        if (loaded || !storageKey) return;
        loaded = true;
        try {
            const raw = await AsyncStorage.getItem(storageKey);
            if (raw) {
                value = JSON.parse(raw) as T;
                emit();
            }
        } catch {

        }
    }

    return {
        get: () => value,
        set(next: T) {
            value = next;
            emit();
            if (storageKey) {
                AsyncStorage.setItem(storageKey, JSON.stringify(next)).catch(() => {

                });
            }
        },
        use(): T {
            return useSyncExternalStore(
                (listener) => {
                    listeners.add(listener);
                    load();
                    return () => {
                        listeners.delete(listener);
                    };
                },
                () => value,
                () => value,
            );
        },
    };
}

const draftStore = createStore<TripDraft>(EMPTY_DRAFT);
export const useTripDraft = () => draftStore.use();
export const getTripDraft = () => draftStore.get();
export const setTripDraft = (patch: Partial<TripDraft>) =>
    draftStore.set({ ...draftStore.get(), ...patch });
export const resetTripDraft = () => draftStore.set(EMPTY_DRAFT);

export type Stop = {
    destination: Destination;
    start: number;
    duration: number;
    travelMinutes?: number;
    travelKm?: number;
};

export type Day = {
    title: string;
    stops: Stop[];
    returnMinutes?: number;
    returnKm?: number;
    stay?: Destination;
    departMinutes?: number;
    returnAtMinutes?: number;
};

export type Itinerary = {
    id?: string;
    name?: string;
    savedAt?: number;
    createdAt: number;
    travelers: number;
    days: Day[];
    stay?: Destination;
    totalCost: number;
    totalHours: number;
    transportCost?: number;
    totalKm?: number;
    unscheduled?: Destination[];
    routing?: 'road' | 'estimate';
    vehicleId?: string;
};

const itineraryStore = createStore<Itinerary | null>(null, 'itinerary_v1');
export const useItinerary = () => itineraryStore.use();

type ServerItinerary = {
    id?: string;
    name?: string | null;
    savedAt?: string | null;
    createdAt?: string;
    vehicleId?: string;
    travelers: number;
    totalCost: number;
    totalHours: number;
    stay?: unknown;
    days: {
        title: string;
        stay?: unknown;
        departMinutes?: number | null;
        returnMinutes?: number | null;
        returnTravelMinutes?: number | null;
        stops: {
            startMinutes: number;
            durationMinutes: number;
            travelMinutes?: number | null;
            travelKm?: number | null;
            destination?: unknown;
        }[];
    }[];
};

export const stayOf = (it: Pick<Itinerary, 'stay'>, day: Day): Destination | undefined => day.stay ?? it.stay;

const round1 = (n: number) => Math.round(n * 10) / 10;

function dayToServer(day: Day, fallbackStay?: Destination) {
    const stay = day.stay ?? fallbackStay;
    return {
        title: day.title,
        stayDestinationId: stay?.id ?? null,
        departMinutes: day.departMinutes ?? null,
        returnMinutes: day.returnAtMinutes ?? null,
        returnTravelMinutes: day.returnMinutes != null ? Math.round(day.returnMinutes) : null,
        stops: day.stops.map((s) => ({
            destinationId: s.destination.id,
            startMinutes: Math.round(s.start),
            durationMinutes: Math.round(s.duration),
            travelMinutes: s.travelMinutes != null ? Math.round(s.travelMinutes) : null,
            travelKm: s.travelKm != null ? round1(s.travelKm) : null,
        })),
    };
}

function toServer(value: Itinerary) {
    return {
        travelers: value.travelers,
        vehicleId: getVehicle(value.vehicleId).id,
        totalCost: Math.round(value.totalCost),
        totalHours: Math.round(value.totalHours),
        stayDestinationId: value.stay?.id ?? null,
        days: value.days.map((day) => dayToServer(day, value.stay)),
    };
}

const dayKm = (day: Day) => day.stops.reduce((s, x) => s + (x.travelKm ?? 0), 0) + (day.returnKm ?? 0);

function withWindow(day: Day): Day {
    if (day.departMinutes != null && day.returnAtMinutes != null) return day;
    const first = day.stops[0];
    const depart = first ? Math.min(DEFAULT_DEPART, first.start - (first.travelMinutes ?? 0)) : DEFAULT_DEPART;
    const end = Math.max(DEFAULT_RETURN, dayEndMinutes(day));
    const w = clampWindow({ depart, end });
    return { ...day, departMinutes: w.depart, returnAtMinutes: w.end };
}

function fromServer(raw: ServerItinerary): Itinerary {
    const topStay = raw.stay ? (normalize(raw.stay, 0) ?? undefined) : undefined;
    const days: Day[] = raw.days
        .map((rd) => {
            const stay = rd.stay ? (normalize(rd.stay, 0) ?? undefined) : undefined;
            const stops: Stop[] = rd.stops
                .map((s) => {
                    const destination = normalize(s.destination, 0);
                    if (!destination) return null;
                    const stop: Stop = { destination, start: s.startMinutes, duration: s.durationMinutes };
                    if (s.travelMinutes != null) stop.travelMinutes = s.travelMinutes;
                    if (s.travelKm != null) stop.travelKm = Number(s.travelKm);
                    return stop;
                })
                .filter((s): s is Stop => s !== null);
            const day: Day = { title: rd.title, stops, stay };
            if (rd.departMinutes != null) day.departMinutes = rd.departMinutes;
            if (rd.returnMinutes != null) day.returnAtMinutes = rd.returnMinutes;
            if (rd.returnTravelMinutes != null) day.returnMinutes = rd.returnTravelMinutes;
            return { day, stored: stops.length > 0 && stops.every((s) => s.travelMinutes != null) && rd.returnTravelMinutes != null };
        })
        .filter((x) => x.day.stops.length > 0)
        .map(({ day, stored }) => withWindow(stored ? day : annotateDay(day, day.stay ?? topStay)));

    const vehicle = getVehicle(raw.vehicleId);
    return {
        id: raw.id,
        name: raw.name ?? undefined,
        savedAt: raw.savedAt ? Date.parse(raw.savedAt) || undefined : undefined,
        createdAt: raw.createdAt ? Date.parse(raw.createdAt) || Date.now() : Date.now(),
        travelers: raw.travelers,
        days,
        stay: topStay,
        totalCost: raw.totalCost,
        totalHours: raw.totalHours,
        totalKm: sumKm(days),
        transportCost: transportCostFor(vehicle, days.map(dayKm), raw.travelers),
        vehicleId: vehicle.id,
    };
}

const hasOwnCoords = (d: Destination) => d.latitude != null && d.longitude != null;

export async function refineWithRoads(it: Itinerary, reschedule: boolean, fromDay = 0): Promise<Itinerary | null> {
    let refinedDays = 0;
    const days = await Promise.all(
        it.days.map(async (day, index) => {
            if (index < fromDay) return day;
            const stay = stayOf(it, day);
            const places = [...(stay ? [stay] : []), ...day.stops.map((s) => s.destination), ...(stay ? [stay] : [])];
            if (places.length < 2 || !places.every(hasOwnCoords)) return day;
            const points = places.map((d) => ({ lat: d.latitude as number, lng: d.longitude as number }));
            const legs = await fetchRoadLegs(points);
            const applied = legs
                ? applyRoadLegs(
                    day.stops,
                    legs,
                    Boolean(stay),
                    reschedule,
                    getVehicle(it.vehicleId).trafficFactor,
                    day.departMinutes ?? DEFAULT_DEPART,
                )
                : null;
            if (!applied) return day;
            const next: Day = { ...day, stops: applied.stops, returnMinutes: applied.returnMinutes, returnKm: applied.returnKm };
            if (day.departMinutes != null && !dayFits(next)) return day;
            refinedDays += 1;
            return next;
        }),
    );
    if (refinedDays === 0) return null;

    const km = sumKm(days);
    const transport = transportCostFor(getVehicle(it.vehicleId), days.map(dayKm), it.travelers);
    const base = it.totalCost - (it.transportCost ?? 0);
    return {
        ...it,
        days,
        totalKm: km,
        transportCost: transport,
        totalCost: base + transport,
        routing: 'road',
    };
}

type SyncMode = { type: 'auto' } | { type: 'append'; fromDay: number };

function adoptId(createdAt: number, id: string | undefined) {
    const cur = itineraryStore.get();
    if (id && cur && cur.createdAt === createdAt && cur.id !== id) itineraryStore.set({ ...cur, id });
}

function warn(e: unknown) {
    if (__DEV__) console.warn('[itinerary] gagal menyimpan ke server', e);
}

function pushToServer(value: Itinerary, mode: SyncMode) {
    if (value.id && mode.type === 'append') {
        api(`/me/itineraries/${value.id}/days`, {
            method: 'POST',
            body: {
                totalCost: Math.round(value.totalCost),
                totalHours: Math.round(value.totalHours),
                days: value.days.slice(mode.fromDay).map((d) => dayToServer(d, value.stay)),
            },
        }).catch(warn);
        return;
    }
    if (value.id) {
        api(`/me/itineraries/${value.id}`, { method: 'PUT', body: toServer(value) }).catch(warn);
        return;
    }
    createOnServer(value).catch(warn);
}

const creating = new Map<number, Promise<string | undefined>>();

function createOnServer(value: Itinerary): Promise<string | undefined> {
    let p = creating.get(value.createdAt);
    if (!p) {
        p = api<{ id?: string }>('/me/itineraries/latest', { method: 'PUT', body: toServer(value) }).then((res) => {
            adoptId(value.createdAt, res?.id);
            return res?.id;
        });
        creating.set(value.createdAt, p);
        p.catch(() => creating.delete(value.createdAt));
    }
    return p;
}

function persist(value: Itinerary, mode: SyncMode, reschedule: boolean, fromDay: number) {
    refineWithRoads(value, reschedule, fromDay)
        .catch(() => null)
        .then((refined) => {
            if (itineraryStore.get() !== value) return;
            if (refined) itineraryStore.set(refined);
            pushToServer(refined ?? value, mode);
        });
}

export function saveItinerary(value: Itinerary | null) {
    itineraryStore.set(value);
    if (!value) return;
    persist(value, { type: 'auto' }, true, 0);
}

export function saveExtendedItinerary(value: Itinerary, fromDay: number) {
    itineraryStore.set(value);
    persist(value, { type: 'append', fromDay }, true, fromDay);
}

let editTimer: ReturnType<typeof setTimeout> | null = null;

const fitsAll = (it: Itinerary) => it.days.every((d) => dayFits(d as TimedDay));

async function flushEdits(): Promise<void> {
    if (!editTimer) return;
    clearTimeout(editTimer);
    editTimer = null;
    const cur = itineraryStore.get();
    if (cur?.id && fitsAll(cur)) await api(`/me/itineraries/${cur.id}`, { method: 'PUT', body: toServer(cur) });
}

function withTransport(it: Itinerary): Itinerary {
    if (it.transportCost === undefined) return it;
    const transport = transportCostFor(getVehicle(it.vehicleId), it.days.map(dayKm), it.travelers);
    return {
        ...it,
        totalKm: sumKm(it.days),
        transportCost: transport,
        totalCost: it.totalCost - it.transportCost + transport,
    };
}

export function updateItinerary(next: Itinerary): boolean {
    const hours = totalHoursOf(next.days);
    const value = withTransport({ ...next, totalHours: hours });
    itineraryStore.set(value);
    if (editTimer) clearTimeout(editTimer);
    const fits = fitsAll(value);
    if (fits) {
        editTimer = setTimeout(() => {
            editTimer = null;
            const cur = itineraryStore.get();
            if (cur && fitsAll(cur)) pushToServer(cur, { type: 'auto' });
        }, 800);
    }
    return fits;
}

export function finishTrip(selected: Destination[], draft: TripDraft, mealPool: Destination[] = []): Itinerary {
    const current = itineraryStore.get();
    if (draft.extend && current && current.days.length > 0) {
        const usable = draft.moveStay ? selected : selected.filter((d) => d.kind !== 'Accommodation');
        const { itinerary, fromDay } = extendItinerary(current, usable, draft, mealPool);
        saveExtendedItinerary(itinerary, fromDay);
        return itinerary;
    }
    const built = buildItinerary(selected, draft, mealPool);
    saveItinerary(built);
    return built;
}

export type SaveResult =
    | { ok: true; name: string }
    | { ok: false; reason: 'empty' | 'overflow' | 'network' | 'server'; message?: string };

export async function saveCurrentItinerary(name: string): Promise<SaveResult> {
    const start = itineraryStore.get();
    if (!start || start.days.length === 0) return { ok: false, reason: 'empty' };
    if (!fitsAll(start)) return { ok: false, reason: 'overflow' };
    try {
        await flushEdits();
        const cur = itineraryStore.get() ?? start;
        const id = cur.id ?? (await createOnServer(cur));
        if (!id) return { ok: false, reason: 'network' };
        const res = await api<{ id: string; name: string; savedAt: string }>(`/me/itineraries/${id}/save`, {
            method: 'POST',
            body: { name },
        });
        const now = itineraryStore.get();
        if (now && now.createdAt === cur.createdAt) {
            itineraryStore.set({ ...now, id, name: res.name, savedAt: Date.parse(res.savedAt) || Date.now() });
        }
        return { ok: true, name: res.name };
    } catch (e) {
        if (e instanceof ApiError) return { ok: false, reason: 'server', message: e.message };
        return { ok: false, reason: 'network' };
    }
}

export type SavedItinerary = {
    id: string;
    name: string;
    savedAt: string;
    travelers: number;
    placeCount: number;
    days: { title: string; places: string[] }[];
};

export async function fetchSavedItineraries(): Promise<SavedItinerary[]> {
    const res = await api<{ data: SavedItinerary[] }>('/me/itineraries/saved');
    return res.data;
}

export async function renameSavedItinerary(id: string, name: string): Promise<string> {
    const res = await api<{ name: string }>(`/me/itineraries/${id}`, { method: 'PATCH', body: { name } });
    const cur = itineraryStore.get();
    if (cur?.id === id) itineraryStore.set({ ...cur, name: res.name });
    return res.name;
}

export async function deleteSavedItinerary(id: string): Promise<void> {
    await api(`/me/itineraries/${id}`, { method: 'DELETE' });
    if (itineraryStore.get()?.id === id) itineraryStore.set(null);
}

export const resetItinerary = () => itineraryStore.set(null);

export async function loadItineraryFromServer(): Promise<void> {
    try {
        const raw = await api<ServerItinerary>('/me/itineraries/latest', { timeoutMs: 8000 });
        const value = fromServer(raw);
        itineraryStore.set(value.days.length > 0 ? value : null);
        if (value.days.length > 0) {
            refineWithRoads(value, false)
                .then((refined) => {
                    if (refined && itineraryStore.get() === value) itineraryStore.set(refined);
                })
                .catch(() => { });
        }
    } catch (e) {
        if (e instanceof Error && 'status' in e && (e as { status: number }).status === 404) {
            itineraryStore.set(null);
        }
    }
}

export function stopCost(d: Destination, travelers: number, nights: number): number {
    return d.priceUnit === 'night' ? d.price * Math.max(1, nights) : d.price * travelers;
}

export function candidates(all: Destination[], draft: TripDraft): Destination[] {
    const inRegion = (d: Destination) => {
        if (draft.regencyIds.length === 0) return true;
        const id = d.regencyId ?? findRegencyByText(d.area)?.id;
        return id ? draft.regencyIds.includes(id) : false;
    };
    const byRegion = all.filter(inRegion);
    const byCategory = byRegion.filter((d) => matchedCategories(d, draft.categories).length > 0);
    const pool = byCategory.length > 0 ? byCategory : byRegion.length > 0 ? byRegion : all;
    return [...pool].sort((a, b) => b.rating - a.rating);
}

export function preselect(list: Destination[], draft: TripDraft): string[] {
    const budget = draft.budget == null ? Number.POSITIVE_INFINITY : clampBudget(draft.budget);
    const nights = Math.max(1, draft.days - 1);
    const travelers = Math.max(1, draft.travelers);
    const maxStops = Math.max(2, draft.days * 3);
    const chosen: string[] = [];
    let spentPerPerson = 0;
    let stops = 0;
    let stay = false;

    for (const d of list) {
        const perPerson = stopCost(d, travelers, nights) / travelers;
        if (spentPerPerson + perPerson > budget) continue;
        if (d.kind === 'Accommodation') {
            if (stay) continue;
            stay = true;
        } else {
            if (stops >= maxStops) continue;
            stops += 1;
        }
        spentPerPerson += perPerson;
        chosen.push(d.id);
    }
    return chosen;
}

export const geoOf: Geo = (d) => {
    if (d.latitude != null && d.longitude != null) return { lat: d.latitude, lng: d.longitude };
    const regency = REGENCIES.find((r) => r.id === d.regencyId) ?? findRegencyByText(d.area);
    return regency ? { lat: regency.latitude, lng: regency.longitude } : null;
};

const placeName = (area: string) => area.split(',')[0]?.trim() || area;

function annotateDay(day: Day, stay?: Destination): Day {
    const stops = day.stops.map((stop, i) => {
        const from = i === 0 ? stay : day.stops[i - 1].destination;
        const l = from ? leg(from, stop.destination, geoOf) : { km: 0, minutes: 0 };
        return { ...stop, travelMinutes: l.minutes, travelKm: l.km };
    });
    const last = stops[stops.length - 1];
    const back = stay && last ? leg(last.destination, stay, geoOf) : { km: 0, minutes: 0 };
    return { ...day, stops, returnMinutes: back.minutes, returnKm: back.km };
}

export function moveStop(day: Day, from: number, to: number, fallbackStay?: Destination): Day {
    if (from === to || to < 0 || to >= day.stops.length) return day;
    const stops = [...day.stops];
    const [moved] = stops.splice(from, 1);
    stops.splice(to, 0, moved);
    const annotated = annotateDay({ ...day, stops }, day.stay ?? fallbackStay);
    let time = dayWindowOf(annotated).depart;
    const timed = annotated.stops.map((s) => {
        time = Math.max(time + (s.travelMinutes ?? 0), earliestOf(s.destination));
        const start = time;
        time += s.duration;
        return { ...s, start };
    });
    return { ...annotated, stops: timed };
}

function computeCost(days: Day[], fallbackStay: Destination | undefined, travelers: number, vehicleId?: string) {
    const nights = new Map<string, { stay: Destination; n: number }>();
    days.forEach((day, i) => {
        const stay = day.stay ?? fallbackStay;
        if (!stay) return;
        const isLast = i === days.length - 1;
        if (isLast && days.length > 1) return;
        const entry = nights.get(stay.id) ?? { stay, n: 0 };
        entry.n += 1;
        nights.set(stay.id, entry);
    });
    const visits = days.reduce((sum, d) => sum + d.stops.reduce((x, s) => x + stopCost(s.destination, travelers, 1), 0), 0);
    const lodging = [...nights.values()].reduce((sum, { stay, n }) => sum + stopCost(stay, travelers, n), 0);
    const km = sumKm(days);
    const transport = transportCostFor(getVehicle(vehicleId), days.map(dayKm), travelers);
    return { total: visits + lodging + transport, transport, km };
}

const placeTitle = (stops: Stop[]) =>
    [...new Set(stops.map((s) => placeName(s.destination.area)))].slice(0, 2).join(' & ');

function plannedToDays(plan: ReturnType<typeof planDays>, stay: Destination | undefined): Day[] {
    return plan.days.map((pd) => {
        const stops: Stop[] = pd.stops.map((s) => ({
            destination: s.destination,
            start: s.start,
            duration: s.duration,
            travelMinutes: s.travelMinutes,
            travelKm: s.travelKm,
        }));
        return {
            title: placeTitle(stops),
            stops,
            stay,
            returnMinutes: pd.returnMinutes,
            returnKm: pd.returnKm,
            departMinutes: pd.departMinutes,
            returnAtMinutes: pd.returnAtMinutes,
        };
    });
}

const totalHoursOf = (days: Day[]) =>
    Math.round(days.reduce((sum, day) => sum + day.stops.reduce((s, x) => s + x.duration, 0), 0) / 60);

export function buildItinerary(selected: Destination[], draft: TripDraft, mealPool: Destination[] = []): Itinerary {
    const dayCount = Math.max(1, draft.days);
    const travelers = Math.max(1, draft.travelers);
    const stay = selected.find((d) => d.kind === 'Accommodation');
    const visits = selected.filter((d) => d.kind !== 'Accommodation');

    const plan = planDays(visits, dayCount, stay ?? null, geoOf, { depart: draft.departMinutes, end: draft.returnMinutes }, mealPool);
    const days = plannedToDays(plan, stay);
    const vehicle = getVehicle(draft.vehicleId);
    const cost = computeCost(days, stay, travelers, vehicle.id);

    return {
        createdAt: Date.now(),
        travelers,
        days,
        stay,
        totalCost: cost.total,
        totalHours: totalHoursOf(days),
        transportCost: cost.transport,
        totalKm: cost.km,
        vehicleId: vehicle.id,
        unscheduled: plan.unscheduled.length > 0 ? plan.unscheduled : undefined,
    };
}

export function extendItinerary(
    it: Itinerary,
    selected: Destination[],
    draft: TripDraft,
    mealPool: Destination[] = [],
): { itinerary: Itinerary; fromDay: number; movedStay: boolean } {
    const fromDay = it.days.length;
    const lastStay = it.days.length > 0 ? stayOf(it, it.days[it.days.length - 1]) : it.stay;
    const picked = selected.find((d) => d.kind === 'Accommodation');
    const stay = picked ?? lastStay;
    const movedStay = Boolean(picked && picked.id !== lastStay?.id);
    const visits = selected.filter((d) => d.kind !== 'Accommodation');

    const plan = planDays(
        visits,
        Math.max(1, draft.days),
        stay ?? null,
        geoOf,
        { depart: draft.departMinutes, end: draft.returnMinutes },
        mealPool,
    );
    const days = [...it.days, ...plannedToDays(plan, stay)];
    const cost = computeCost(days, it.stay, it.travelers, it.vehicleId);
    const leftover = [...(it.unscheduled ?? []), ...plan.unscheduled];

    return {
        fromDay,
        movedStay,
        itinerary: {
            ...it,
            days,
            totalCost: cost.total,
            totalHours: totalHoursOf(days),
            transportCost: cost.transport,
            totalKm: cost.km,
            unscheduled: leftover.length > 0 ? leftover : undefined,
        },
    };
}

export { carsNeeded };

export function formatDuration(minutes: number, language: 'en' | 'id'): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const hu = language === 'id' ? 'j' : 'h';
    const mu = language === 'id' ? 'mnt' : 'min';
    if (h === 0) return `${m} ${mu}`;
    return m === 0 ? `${h} ${hu}` : `${h} ${hu} ${m} ${mu}`;
}

export function formatClock(minutes: number, language: 'en' | 'id'): string {
    const h = Math.floor(minutes / 60) % 24;
    const m = minutes % 60;
    const mm = String(m).padStart(2, '0');
    if (language === 'id') return `${String(h).padStart(2, '0')}.${mm}`;
    const suffix = h >= 12 ? 'PM' : 'AM';
    return `${h % 12 === 0 ? 12 : h % 12}:${mm} ${suffix}`;
}
