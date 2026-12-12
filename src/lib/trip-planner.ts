import type { Destination } from '@/lib/destinations';

export type Point = { lat: number; lng: number };
export type Geo = (d: Destination) => Point | null;

export const ROAD_FACTOR = 1.4;
export const AVG_SPEED_KMH = 32;
export const PARKING_MIN = 10;
export const MIN_TRAVEL_MIN = 5;
export const TRAFFIC_FACTOR = 1.3;
export const CAR_SEATS = 4;
export const COST_PER_KM = 6500;

// ---------------------------------------------------------------------------
// Kendaraan
// ---------------------------------------------------------------------------

export type VehicleId = 'car' | 'motor' | 'taxi';

export type Vehicle = {
    id: VehicleId;
    seats: number;
    perDay: number;
    perKm: number;
    trafficFactor: number;
};

export const VEHICLES: Vehicle[] = [
    { id: 'car', seats: 4, perDay: 700_000, perKm: 0, trafficFactor: 1.3 },
    { id: 'motor', seats: 2, perDay: 100_000, perKm: 1_500, trafficFactor: 1.1 },
    { id: 'taxi', seats: 4, perDay: 0, perKm: 7_500, trafficFactor: 1.3 },
];
export const DEFAULT_VEHICLE: VehicleId = 'car';

export const getVehicle = (id?: string | null): Vehicle => VEHICLES.find((v) => v.id === id) ?? VEHICLES[0];
export const vehiclesNeeded = (vehicle: Vehicle, travelers: number) => Math.max(1, Math.ceil(travelers / vehicle.seats));

export function transportCostFor(vehicle: Vehicle, dayKm: number[], travelers: number): number {
    const count = vehiclesNeeded(vehicle, travelers);
    const usedDays = dayKm.filter((km) => km > 0).length;
    const km = dayKm.reduce((s, x) => s + x, 0);
    return Math.round((count * (usedDays * vehicle.perDay + km * vehicle.perKm)) / 1000) * 1000;
}

const DINING_RE = /culinary|restaurant|cafe|café|dining|warung|eatery|kuliner/i;

export const isDining = (d: Destination): boolean => d.kind !== 'Accommodation' && DINING_RE.test(d.category);

export const MEAL_MINUTES = 60;
const LUNCH_EARLIEST = 11 * 60 + 30;
const LUNCH_BEFORE_ARRIVAL = 12 * 60 + 45;
const LUNCH_BEFORE_END = 13 * 60 + 30;
const DINNER_EARLIEST = 18 * 60;

const durationOf = (d: Destination) => (isDining(d) ? MEAL_MINUTES : VISIT_MINUTES[d.kind]);

export const DAY_START = 9 * 60;
/** Batas hari: selesai paling lambat 20.00 (termasuk kembali ke penginapan) */
export const DAY_MAX_MINUTES = 11 * 60;

export const VISIT_MINUTES: Record<Destination['kind'], number> = {
    Destination: 120,
    Activity: 180,
    Accommodation: 0,
};

export type Leg = { km: number; minutes: number };

/** Jarak garis lurus (km) */
export function haversineKm(a: Point, b: Point): number {
    const rad = (x: number) => (x * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const round5 = (m: number) => Math.max(MIN_TRAVEL_MIN, Math.round(m / 5) * 5);

/** Perkiraan perjalanan darat dari satu tempat ke tempat lain. */
export function leg(from: Destination, to: Destination, geo: Geo): Leg {
    if (from.id === to.id) return { km: 0, minutes: 0 };
    const a = geo(from);
    const b = geo(to);
    if (a && b) {
        const km = haversineKm(a, b) * ROAD_FACTOR;
        return { km: Math.round(km * 10) / 10, minutes: round5((km / AVG_SPEED_KMH) * 60 + PARKING_MIN) };
    }
    // Tanpa koordinat: tebak dari kabupaten
    return from.regencyId && from.regencyId === to.regencyId ? { km: 10, minutes: 30 } : { km: 40, minutes: 80 };
}

/** Hasil dari backend (OSRM): jarak jalan sebenarnya dan waktu mengemudi tanpa kemacetan. */
export type RoadLeg = { km: number; driveMinutes: number };

/** Ubah hasil OSRM ke format Leg yang sama dengan perkiraan: tambah kemacetan dan waktu parkir. */
export function legFromRoad(r: RoadLeg, trafficFactor = TRAFFIC_FACTOR): Leg {
    return {
        km: Math.round(r.km * 10) / 10,
        minutes: round5(r.driveMinutes * trafficFactor + PARKING_MIN),
    };
}

/**
 * Terapkan jarak jalan pada satu hari. `legs` berurutan: [penginapan->tempat1]?, tempat1->tempat2, ...,
 * [tempatTerakhir->penginapan]?. Bagian di dalam [] hanya ada bila ada penginapan.
 * reschedule=true: jam kunjungan dihitung ulang dari DAY_START; false: jam yang ada dipertahankan.
 * Mengembalikan null bila jumlah leg tidak sesuai (pemanggil tetap memakai perkiraan lama).
 */
export function applyRoadLegs<S extends { start: number; duration: number }>(
    stops: S[],
    legs: RoadLeg[],
    hasStay: boolean,
    reschedule: boolean,
    trafficFactor = TRAFFIC_FACTOR,
): { stops: (S & { travelMinutes: number; travelKm: number })[]; returnMinutes: number; returnKm: number } | null {
    if (stops.length === 0) return null;
    const expected = stops.length - 1 + (hasStay ? 2 : 0);
    if (legs.length !== expected) return null;
    let next = 0;
    let time = DAY_START;
    const out = stops.map((stop, i) => {
        const l: Leg = i > 0 || hasStay ? legFromRoad(legs[next++], trafficFactor) : { km: 0, minutes: 0 };
        let start = stop.start;
        if (reschedule) {
            time += l.minutes;
            start = time;
            time += stop.duration;
        }
        return { ...stop, start, travelMinutes: l.minutes, travelKm: l.km };
    });
    const back: Leg = hasStay ? legFromRoad(legs[next], trafficFactor) : { km: 0, minutes: 0 };
    return { stops: out, returnMinutes: back.minutes, returnKm: back.km };
}

export const formatKm = (km: number) => (km < 10 ? km.toFixed(1) : String(Math.round(km)));

// ---------------------------------------------------------------------------
// Urutan kunjungan: tetangga terdekat + 2-opt
// ---------------------------------------------------------------------------

function pathCost(order: Destination[], anchor: Destination | null, geo: Geo): number {
    let sum = anchor && order.length ? leg(anchor, order[0], geo).minutes : 0;
    for (let i = 1; i < order.length; i++) sum += leg(order[i - 1], order[i], geo).minutes;
    return sum;
}

/** Urutan terpendek (perkiraan) melewati semua tempat; mulai dekat penginapan jika ada. */
export function orderStops(visits: Destination[], anchor: Destination | null, geo: Geo): Destination[] {
    if (visits.length <= 2) {
        return anchor && visits.length === 2 && leg(anchor, visits[1], geo).minutes < leg(anchor, visits[0], geo).minutes
            ? [visits[1], visits[0]]
            : [...visits];
    }

    let best: Destination[] = [];
    let bestCost = Infinity;

    // Coba setiap titik awal (jumlah tempat kecil), ambil yang terbaik
    for (const start of visits) {
        const left = visits.filter((v) => v.id !== start.id);
        const order = [start];
        while (left.length) {
            const last = order[order.length - 1];
            let k = 0;
            for (let i = 1; i < left.length; i++) {
                if (leg(last, left[i], geo).minutes < leg(last, left[k], geo).minutes) k = i;
            }
            order.push(left.splice(k, 1)[0]);
        }

        // 2-opt: balik potongan rute selama membuat total lebih pendek
        let improved = true;
        let guard = 0;
        while (improved && guard++ < 20) {
            improved = false;
            for (let i = 0; i < order.length - 1; i++) {
                for (let k = i + 1; k < order.length; k++) {
                    const candidate = [...order.slice(0, i), ...order.slice(i, k + 1).reverse(), ...order.slice(k + 1)];
                    if (pathCost(candidate, anchor, geo) < pathCost(order, anchor, geo)) {
                        order.splice(0, order.length, ...candidate);
                        improved = true;
                    }
                }
            }
        }

        const cost = pathCost(order, anchor, geo);
        if (cost < bestCost) {
            bestCost = cost;
            best = order;
        }
    }
    return best;
}

// ---------------------------------------------------------------------------
// Pembagian ke hari + jadwal
// ---------------------------------------------------------------------------

export type PlannedStop = { destination: Destination; start: number; duration: number; travelMinutes: number; travelKm: number };
export type PlannedDay = { stops: PlannedStop[]; returnMinutes: number; returnKm: number; endMinutes: number };

function dayLoad(seg: Destination[], anchor: Destination | null, geo: Geo, reserve = 0): number {
    let load = reserve + seg.reduce((s, d) => s + durationOf(d), 0);
    if (anchor) load += leg(anchor, seg[0], geo).minutes + leg(seg[seg.length - 1], anchor, geo).minutes;
    for (let i = 1; i < seg.length; i++) load += leg(seg[i - 1], seg[i], geo).minutes;
    return load;
}

/** Bagi rute menjadi paling banyak `days` bagian berurutan dengan beban terberat sekecil mungkin. */
function partition(
    order: Destination[],
    days: number,
    anchor: Destination | null,
    geo: Geo,
    reserve = 0,
): Destination[][] | null {
    const n = order.length;
    const INF = Number.POSITIVE_INFINITY;
    const load: number[][] = Array.from({ length: n + 1 }, () => Array(n + 1).fill(INF));
    for (let i = 0; i < n; i++) {
        for (let j = i + 1; j <= n; j++) {
            const l = dayLoad(order.slice(i, j), anchor, geo, reserve);
            load[i][j] = l <= DAY_MAX_MINUTES ? l : INF;
        }
    }
    const best: number[][] = Array.from({ length: days + 1 }, () => Array(n + 1).fill(INF));
    const cut: number[][] = Array.from({ length: days + 1 }, () => Array(n + 1).fill(0));
    best[0][0] = 0;
    for (let k = 1; k <= days; k++) {
        for (let j = 1; j <= n; j++) {
            for (let i = 0; i < j; i++) {
                const v = Math.max(best[k - 1][i], load[i][j]);
                if (v < best[k][j]) {
                    best[k][j] = v;
                    cut[k][j] = i;
                }
            }
        }
    }
    if (!Number.isFinite(best[days][n])) return null;
    const segments: Destination[][] = [];
    let j = n;
    for (let k = days; k >= 1 && j > 0; k--) {
        const i = cut[k][j];
        if (i < j) segments.unshift(order.slice(i, j));
        j = i;
    }
    return segments;
}

export type Plan = { days: PlannedDay[]; unscheduled: Destination[] };

/** Jarak garis lurus terdekat (km) dari tempat makan ke salah satu tempat pada satu hari. */
function nearestKm(d: Destination, seg: Destination[], geo: Geo): number {
    const a = geo(d);
    if (!a) return 1e6;
    let best = 1e6;
    for (const o of seg) {
        const b = geo(o);
        if (b) best = Math.min(best, haversineKm(a, b));
    }
    return best;
}

/** Tiap hari paling banyak 2 tempat makan (siang, malam). Hari tanpa tempat makan diutamakan, tapi jarak lebih penting. */
function assignMeals(segments: Destination[][], meals: Destination[], geo: Geo) {
    const byDay: Destination[][] = segments.map(() => []);
    const leftover: Destination[] = [];
    for (const meal of [...meals].sort((a, b) => b.rating - a.rating)) {
        let best = -1;
        let bestScore = Number.POSITIVE_INFINITY;
        segments.forEach((seg, i) => {
            if (byDay[i].length >= 2) return;
            const score = nearestKm(meal, seg, geo) + byDay[i].length * 20;
            if (score < bestScore) {
                bestScore = score;
                best = i;
            }
        });
        if (best < 0) leftover.push(meal);
        else byDay[best].push(meal);
    }
    return { byDay, leftover };
}

/**
 * Susun jadwal. Tempat yang tidak muat dalam jumlah hari yang dipilih (berdasarkan jarak dan durasi)
 * dikeluarkan satu per satu, mulai dari yang ratingnya terendah, dan dilaporkan di `unscheduled`.
 * Tempat makan (isDining) dipisahkan dari kunjungan: dipasang sebagai makan siang (dan makan malam bila ada
 * dua) pada hari yang tempat kunjungannya paling dekat.
 */
export function planDays(allVisits: Destination[], days: number, stay: Destination | null, geo: Geo): Plan {
    let meals = allVisits.filter(isDining);
    let pool = allVisits.filter((d) => !isDining(d));
    if (pool.length === 0) {
        // hanya tempat makan yang dipilih: jadwalkan seperti kunjungan biasa
        pool = meals;
        meals = [];
    }
    const dayCount = Math.max(1, days);
    const reserve = Math.min(2, Math.ceil(meals.length / dayCount)) * MEAL_MINUTES;
    const unscheduled: Destination[] = [];

    while (pool.length > 0) {
        const order = orderStops(pool, stay, geo);
        const segments = partition(order, dayCount, stay, geo, reserve);
        if (segments) {
            const { byDay, leftover } = assignMeals(segments, meals, geo);
            unscheduled.push(...leftover);
            return { days: segments.map((seg, i) => schedule(seg, stay, geo, byDay[i])), unscheduled };
        }
        // tidak muat: buang yang ratingnya terendah lalu coba lagi
        // rating terendah dulu; jika sama, yang paling jauh dari penginapan (atau dari tempat lain)
        const far = (d: Destination) =>
            stay ? leg(stay, d, geo).minutes : pool.reduce((sum, o) => sum + leg(o, d, geo).minutes, 0);
        const worst = pool.reduce((w, d) => (d.rating < w.rating || (d.rating === w.rating && far(d) > far(w)) ? d : w), pool[0]);
        pool = pool.filter((d) => d.id !== worst.id);
        unscheduled.push(worst);
    }
    unscheduled.push(...meals);
    return { days: [], unscheduled };
}

function schedule(seg: Destination[], stay: Destination | null, geo: Geo, meals: Destination[] = []): PlannedDay {
    const [lunch, dinner] = meals;
    let time = DAY_START;
    let prev: Destination | null = stay;
    const stops: PlannedStop[] = [];

    const add = (destination: Destination, earliest = 0) => {
        const l = prev ? leg(prev, destination, geo) : { km: 0, minutes: 0 };
        time = Math.max(time + l.minutes, earliest);
        const duration = durationOf(destination);
        stops.push({ destination, start: time, duration, travelMinutes: l.minutes, travelKm: l.km });
        time += duration;
        prev = destination;
    };

    let lunchDone = !lunch;
    for (const destination of seg) {
        if (!lunchDone) {
            const arrive = time + (prev ? leg(prev, destination, geo).minutes : 0);
            if (
                time >= LUNCH_EARLIEST ||
                arrive >= LUNCH_BEFORE_ARRIVAL ||
                arrive + durationOf(destination) > LUNCH_BEFORE_END
            ) {
                add(lunch, LUNCH_EARLIEST);
                lunchDone = true;
            }
        }
        add(destination);
    }
    if (!lunchDone) add(lunch, LUNCH_EARLIEST); // semua kunjungan selesai sebelum siang
    if (dinner) add(dinner, DINNER_EARLIEST);

    const back = stay && prev ? leg(prev, stay, geo) : { km: 0, minutes: 0 };
    return { stops, returnMinutes: back.minutes, returnKm: back.km, endMinutes: time + back.minutes };
}

// ---------------------------------------------------------------------------
// Biaya transportasi
// ---------------------------------------------------------------------------

export function totalKm(days: { stops: { travelKm?: number }[]; returnKm?: number }[]): number {
    return days.reduce((s, d) => s + d.stops.reduce((x, st) => x + (st.travelKm ?? 0), 0) + (d.returnKm ?? 0), 0);
}

/** Mobil + sopir, dibulatkan ke Rp1.000. Rombongan lebih dari CAR_SEATS memakai beberapa mobil. */
export function transportCost(km: number, travelers: number): number {
    const cars = Math.max(1, Math.ceil(travelers / CAR_SEATS));
    return Math.round((km * cars * COST_PER_KM) / 1000) * 1000;
}

export const carsNeeded = (travelers: number) => Math.max(1, Math.ceil(travelers / CAR_SEATS));