import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { REGENCIES, findRegencyByText } from '@/lib/regencies';
import { api } from '@/lib/http';
import { matchedCategories } from '@/lib/preference-categories';
import { normalize, type Destination } from '@/lib/destinations';
import type { TranslationKey } from '@/lib/translations';
import { fetchRoadLegs } from '@/lib/routes';
import {
    DEFAULT_VEHICLE,
    applyRoadLegs,
    carsNeeded,
    getVehicle,
    leg,
    planDays,
    totalKm as sumKm,
    transportCostFor,
    type Geo,
} from '@/lib/trip-planner';

// ---------------------------------------------------------------------------
// Pilihan formulir "Travel Preferences"
// ---------------------------------------------------------------------------

export type BudgetOption = {
    id: string;
    labelKey: TranslationKey;
    max: number;
};

export const BUDGET_OPTIONS: BudgetOption[] = [
    { id: 'b1', labelKey: 'trip.budget.1', max: 1_000_000 },
    { id: 'b2', labelKey: 'trip.budget.2', max: 3_000_000 },
    { id: 'b3', labelKey: 'trip.budget.3', max: 5_000_000 },
    { id: 'b4', labelKey: 'trip.budget.4', max: Number.POSITIVE_INFINITY },
];

export const DURATION_OPTIONS = [1, 2, 3, 4, 5, 7];
export const TRAVELER_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10];

export type TripDraft = {
    categories: string[];
    regencyIds: string[];
    budgetId: string;
    days: number;
    travelers: number;
    selectedIds: string[];
    vehicleId?: string;
    stayId?: string | null;
    destinationIds?: string[];
};

const EMPTY_DRAFT: TripDraft = {
    categories: [],
    regencyIds: [],
    budgetId: 'b2',
    days: 0,
    travelers: 0,
    selectedIds: [],
    vehicleId: DEFAULT_VEHICLE,
    stayId: null,
    destinationIds: [],
};

// ---------------------------------------------------------------------------
// Penyimpanan kecil yang bisa dipakai banyak layar (draft + itinerary jadi)
// ---------------------------------------------------------------------------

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
            // gagal membaca: mulai kosong
        }
    }

    return {
        get: () => value,
        set(next: T) {
            value = next;
            emit();
            if (storageKey) {
                AsyncStorage.setItem(storageKey, JSON.stringify(next)).catch(() => {
                    // tidak fatal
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

// ---------------------------------------------------------------------------
// Itinerary jadi
// ---------------------------------------------------------------------------

export type Stop = {
    destination: Destination;
    /** menit sejak 00.00 */
    start: number;
    /** durasi kunjungan dalam menit */
    duration: number;
    /** perkiraan perjalanan dari tempat sebelumnya (atau dari penginapan untuk tempat pertama) */
    travelMinutes?: number;
    travelKm?: number;
};

export type Day = {
    /** nama kawasan, contoh "Seminyak & Kuta" */
    title: string;
    stops: Stop[];
    /** perkiraan perjalanan kembali ke penginapan di akhir hari */
    returnMinutes?: number;
    returnKm?: number;
};

export type Itinerary = {
    createdAt: number;
    travelers: number;
    days: Day[];
    stay?: Destination;
    /** perkiraan total biaya semua orang (rupiah) */
    totalCost: number;
    /** total jam kunjungan */
    totalHours: number;
    /** perkiraan biaya transportasi (sudah termasuk dalam totalCost) dan jarak tempuh total */
    transportCost?: number;
    totalKm?: number;
    /** tempat yang tidak muat di jumlah hari yang dipilih (jarak + durasi terlalu besar) */
    unscheduled?: Destination[];
    /** 'road' = jarak dari rute jalan (OSRM); kosong/'estimate' = perkiraan garis lurus */
    routing?: 'road' | 'estimate';
    /** kendaraan yang dipakai menghitung biaya transportasi; kosong = mobil + sopir */
    vehicleId?: string;
};

const itineraryStore = createStore<Itinerary | null>(null, 'itinerary_v1');
export const useItinerary = () => itineraryStore.use();

// --- Sinkron dengan backend ----------------------------------------------------
type ServerItinerary = {
    createdAt?: string;
    vehicleId?: string;
    travelers: number;
    totalCost: number;
    totalHours: number;
    stay?: unknown;
    days: {
        title: string;
        stops: { startMinutes: number; durationMinutes: number; destination?: unknown }[];
    }[];
};

function toServer(value: Itinerary) {
    return {
        travelers: value.travelers,
        vehicleId: getVehicle(value.vehicleId).id,
        totalCost: Math.round(value.totalCost),
        totalHours: Math.round(value.totalHours),
        stayDestinationId: value.stay?.id ?? null,
        days: value.days.map((day) => ({
            title: day.title,
            stops: day.stops.map((s) => ({
                destinationId: s.destination.id,
                startMinutes: Math.round(s.start),
                durationMinutes: Math.round(s.duration),
            })),
        })),
    };
}

/** Total km satu hari (antar tempat + kembali ke penginapan). */
const dayKm = (day: Day) => day.stops.reduce((s, x) => s + (x.travelKm ?? 0), 0) + (day.returnKm ?? 0);

function fromServer(raw: ServerItinerary): Itinerary {
    const days: Day[] = raw.days.map((day) => ({
        title: day.title,
        stops: day.stops
            .map((s) => {
                const destination = normalize(s.destination, 0);
                return destination
                    ? { destination, start: s.startMinutes, duration: s.durationMinutes }
                    : null; // destinasi sudah dihapus admin: lewati
            })
            .filter((s): s is Stop => s !== null),
    }));
    const stay = raw.stay ? (normalize(raw.stay, 0) ?? undefined) : undefined;
    const annotated = annotateTravel(days.filter((d) => d.stops.length > 0), stay);
    const km = sumKm(annotated);
    const vehicle = getVehicle(raw.vehicleId);
    return {
        createdAt: raw.createdAt ? Date.parse(raw.createdAt) || Date.now() : Date.now(),
        travelers: raw.travelers,
        days: annotated,
        stay,
        totalCost: raw.totalCost,
        totalHours: raw.totalHours,
        totalKm: km,
        transportCost: transportCostFor(vehicle, annotated.map(dayKm), raw.travelers),
        vehicleId: vehicle.id,
    };
}

function pushToServer(value: Itinerary) {
    api('/me/itineraries/latest', { method: 'PUT', body: toServer(value) }).catch(() => {
        // offline / server mati: jadwal tetap ada di perangkat
    });
}

const hasOwnCoords = (d: Destination) => d.latitude != null && d.longitude != null;

/**
 * Ganti perkiraan jarak dengan jarak jalan sebenarnya (OSRM lewat backend), satu panggilan per hari.
 * Hari yang ada tempatnya tanpa koordinat sendiri, atau yang panggilannya gagal, tetap memakai perkiraan.
 * reschedule=true: jam kunjungan dihitung ulang (itinerary baru); false: jam yang tersimpan dipertahankan.
 * Mengembalikan null bila tidak ada satu hari pun yang berhasil diperbarui.
 */
export async function refineWithRoads(it: Itinerary, reschedule: boolean): Promise<Itinerary | null> {
    let refinedDays = 0;
    const days = await Promise.all(
        it.days.map(async (day) => {
            const stay = it.stay;
            const places = [...(stay ? [stay] : []), ...day.stops.map((s) => s.destination), ...(stay ? [stay] : [])];
            if (places.length < 2 || !places.every(hasOwnCoords)) return day;
            const points = places.map((d) => ({ lat: d.latitude as number, lng: d.longitude as number }));
            const legs = await fetchRoadLegs(points);
            const applied = legs
                ? applyRoadLegs(day.stops, legs, Boolean(stay), reschedule, getVehicle(it.vehicleId).trafficFactor)
                : null;
            if (!applied) return day;
            refinedDays += 1;
            return { ...day, stops: applied.stops, returnMinutes: applied.returnMinutes, returnKm: applied.returnKm };
        }),
    );
    if (refinedDays === 0) return null;

    const km = sumKm(days);
    const transport = transportCostFor(getVehicle(it.vehicleId), days.map(dayKm), it.travelers);
    const base = it.totalCost - (it.transportCost ?? 0); // biaya selain transportasi
    return {
        ...it,
        days,
        totalKm: km,
        transportCost: transport,
        totalCost: base + transport,
        routing: 'road',
    };
}

/**
 * Simpan di perangkat segera, lalu perbarui jarak dengan rute jalan di latar belakang dan kirim hasil akhirnya
 * ke server (gagal kirim tidak menghilangkan jadwal). Bila jadwal diganti selagi menunggu, hasil lama dibuang.
 */
export function saveItinerary(value: Itinerary | null) {
    itineraryStore.set(value);
    if (!value) return;
    refineWithRoads(value, true)
        .catch(() => null)
        .then((refined) => {
            if (itineraryStore.get() !== value) return; // sudah diganti jadwal lain
            if (refined) itineraryStore.set(refined);
            pushToServer(refined ?? value);
        });
}

/** Kosongkan dari memori dan penyimpanan perangkat (dipanggil saat keluar akun). */
export const resetItinerary = () => itineraryStore.set(null);

/** Ambil itinerary terakhir dari server. 404 = belum ada. Error jaringan: biarkan data perangkat. */
export async function loadItineraryFromServer(): Promise<void> {
    try {
        const raw = await api<ServerItinerary>('/me/itineraries/latest', { timeoutMs: 8000 });
        const value = fromServer(raw);
        itineraryStore.set(value.days.length > 0 ? value : null);
        if (value.days.length > 0) {
            // jam dari server dipertahankan; hanya jarak/biaya yang dipertajam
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

// ---------------------------------------------------------------------------
// Logika rekomendasi dan penyusunan jadwal
// ---------------------------------------------------------------------------

/** Biaya perkiraan satu destinasi untuk seluruh perjalanan. */
export function stopCost(d: Destination, travelers: number, nights: number): number {
    return d.priceUnit === 'night' ? d.price * Math.max(1, nights) : d.price * travelers;
}

/**
 * Daftar destinasi untuk layar rekomendasi: cocok dengan kategori pilihan dan wilayah.
 * Jika tidak ada yang cocok sama sekali, tampilkan semua supaya layar tidak kosong.
 */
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

/**
 * Pilihan awal yang sudah dicentang: destinasi dan aktivitas berating tertinggi sampai
 * anggaran habis, ditambah satu penginapan yang masih muat.
 */
export function preselect(list: Destination[], draft: TripDraft): string[] {
    const budget = BUDGET_OPTIONS.find((b) => b.id === draft.budgetId)?.max ?? Infinity;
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

/** Titik koordinat: milik destinasi, atau pusat kabupatennya bila koordinat kosong. */
export const geoOf: Geo = (d) => {
    if (d.latitude != null && d.longitude != null) return { lat: d.latitude, lng: d.longitude };
    const regency = REGENCIES.find((r) => r.id === d.regencyId) ?? findRegencyByText(d.area);
    return regency ? { lat: regency.latitude, lng: regency.longitude } : null;
};

/** "Seminyak, Kuta, Badung Regency" -> "Seminyak" */
const placeName = (area: string) => area.split(',')[0]?.trim() || area;

/** Isi perkiraan perjalanan pada jadwal yang urutannya sudah ada (mis. dimuat dari server). */
function annotateTravel(days: Day[], stay?: Destination): Day[] {
    return days.map((day) => {
        const stops = day.stops.map((stop, i) => {
            const from = i === 0 ? stay : day.stops[i - 1].destination;
            const l = from ? leg(from, stop.destination, geoOf) : { km: 0, minutes: 0 };
            return { ...stop, travelMinutes: l.minutes, travelKm: l.km };
        });
        const last = stops[stops.length - 1];
        const back = stay && last ? leg(last.destination, stay, geoOf) : { km: 0, minutes: 0 };
        return { ...day, stops, returnMinutes: back.minutes, returnKm: back.km };
    });
}

/**
 * Susun jadwal harian dari destinasi yang dicentang.
 * - Urutan kunjungan dicari yang terpendek, jadi tempat yang berdekatan dikunjungi berurutan
 *   (tidak lagi Buleleng -> Badung -> Buleleng).
 * - Waktu antar tempat dihitung dari jarak (bukan angka tetap) dan jarak ke/dari penginapan ikut diperhitungkan.
 * - Biaya transportasi diperkirakan dari total jarak tempuh. Lihat asumsi di trip-planner.ts.
 * - Tempat yang tidak muat dalam jumlah hari yang dipilih dilaporkan di `unscheduled`.
 */
export function buildItinerary(selected: Destination[], draft: TripDraft): Itinerary {
    const dayCount = Math.max(1, draft.days);
    const travelers = Math.max(1, draft.travelers);
    const stay = selected.find((d) => d.kind === 'Accommodation');
    // tempat makan ikut di sini: planDays memisahkannya dan menjadikannya makan siang/malam
    const visits = selected.filter((d) => d.kind !== 'Accommodation');

    const plan = planDays(visits, dayCount, stay ?? null, geoOf);

    const days: Day[] = plan.days.map((pd) => ({
        title: [...new Set(pd.stops.map((s) => placeName(s.destination.area)))].slice(0, 2).join(' & '),
        stops: pd.stops.map((s) => ({
            destination: s.destination,
            start: s.start,
            duration: s.duration,
            travelMinutes: s.travelMinutes,
            travelKm: s.travelKm,
        })),
        returnMinutes: pd.returnMinutes,
        returnKm: pd.returnKm,
    }));

    const km = sumKm(days);
    const vehicle = getVehicle(draft.vehicleId);
    const transport = transportCostFor(vehicle, days.map(dayKm), travelers);
    const nights = Math.max(1, dayCount - 1);
    const scheduled = [...days.flatMap((d) => d.stops.map((s) => s.destination)), ...(stay ? [stay] : [])];
    const base = scheduled.reduce((sum, d) => sum + stopCost(d, travelers, nights), 0);
    const totalHours = Math.round(
        days.reduce((sum, day) => sum + day.stops.reduce((s, x) => s + x.duration, 0), 0) / 60,
    );

    return {
        createdAt: Date.now(),
        travelers,
        days,
        stay,
        totalCost: base + transport,
        totalHours,
        transportCost: transport,
        totalKm: km,
        vehicleId: vehicle.id,
        unscheduled: plan.unscheduled.length > 0 ? plan.unscheduled : undefined,
    };
}

export { carsNeeded };

/** 75 -> "1 j 15 mnt" (id) / "1 h 15 min" (en) */
export function formatDuration(minutes: number, language: 'en' | 'id'): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const hu = language === 'id' ? 'j' : 'h';
    const mu = language === 'id' ? 'mnt' : 'min';
    if (h === 0) return `${m} ${mu}`;
    return m === 0 ? `${h} ${hu}` : `${h} ${hu} ${m} ${mu}`;
}

/** 540 -> "9:00 AM" (en) atau "09.00" (id) */
export function formatClock(minutes: number, language: 'en' | 'id'): string {
    const h = Math.floor(minutes / 60) % 24;
    const m = minutes % 60;
    const mm = String(m).padStart(2, '0');
    if (language === 'id') return `${String(h).padStart(2, '0')}.${mm}`;
    const suffix = h >= 12 ? 'PM' : 'AM';
    return `${h % 12 === 0 ? 12 : h % 12}:${mm} ${suffix}`;
}