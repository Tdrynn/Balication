import type { Destination } from '@/lib/destinations';
import { Day } from './itinerary';

export type Point = { lat: number; lng: number };
export type Geo = (d: Destination) => Point | null;

export const ROAD_FACTOR = 1.4;
export const AVG_SPEED_KMH = 32;
export const PARKING_MIN = 10;
export const MIN_TRAVEL_MIN = 5;
export const TRAFFIC_FACTOR = 1.3;
export const CAR_SEATS = 4;
export const COST_PER_KM = 6500;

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

export type DaySlot = 'morning' | 'any' | 'sunset' | 'evening';

const SUNSET_RE = /sunset|senja/i;
const SUNRISE_RE = /sunrise|matahari terbit/i;
const EVENING_RE = /night market|pasar malam|nightlife|kecak|fire dance|night safari/i;
const BEACH_RE = /beach|pantai/i;
const WEST_COAST_LNG = 115.19;

export const SUNSET_EARLIEST = 16 * 60 + 15;
export const EVENING_EARLIEST = 18 * 60;

const SLOT_RANK: Record<DaySlot, number> = { morning: 0, any: 1, sunset: 2, evening: 3 };

export function slotOf(d: Destination): DaySlot {
    if (isDining(d) || d.kind === 'Accommodation') return 'any';
    const text = `${d.name} ${d.category} ${d.tags.join(' ')} ${d.description}`;
    if (EVENING_RE.test(text)) return 'evening';
    if (SUNRISE_RE.test(text)) return 'morning';
    if (SUNSET_RE.test(text)) return 'sunset';
    if (BEACH_RE.test(d.category) && d.longitude != null && d.longitude < WEST_COAST_LNG) return 'sunset';
    return 'any';
}

export function earliestOf(d: Destination): number {
    const slot = slotOf(d);
    return slot === 'sunset' ? SUNSET_EARLIEST : slot === 'evening' ? EVENING_EARLIEST : 0;
}

const durationOf = (d: Destination) => (isDining(d) ? MEAL_MINUTES : VISIT_MINUTES[d.kind]);

export const maxStayOf = (d: Destination): number =>
    isDining(d) ? MAX_STAY_MINUTES.dining : d.kind === 'Activity' ? MAX_STAY_MINUTES.Activity : MAX_STAY_MINUTES.Destination;

export const clampStay = (d: Destination, minutes: number): number =>
    clampInt(roundTo(minutes, STAY_STEP), MIN_STAY_MINUTES, maxStayOf(d));

export const DAY_START = 9 * 60;
export const DAY_MAX_MINUTES = 11 * 60;
export const DEFAULT_DEPART = 9 * 60;
export const DEFAULT_RETURN = 20 * 60;
export const DAY_EARLIEST = 5 * 60;
export const DAY_LATEST = 23 * 60;
export const MIN_WINDOW = 4 * 60;
export const WINDOW_STEP = 15;

export type DayWindow = { depart: number; end: number };
export const DEFAULT_WINDOW: DayWindow = { depart: DEFAULT_DEPART, end: DEFAULT_RETURN };

const clampInt = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const roundTo = (n: number, step: number) => Math.round(n / step) * step;

export function clampWindow(w: Partial<DayWindow> | undefined): DayWindow {
    let depart = roundTo(clampInt(w?.depart ?? DEFAULT_DEPART, DAY_EARLIEST, DAY_LATEST - MIN_WINDOW), WINDOW_STEP);
    let end = roundTo(clampInt(w?.end ?? DEFAULT_RETURN, DAY_EARLIEST + MIN_WINDOW, DAY_LATEST), WINDOW_STEP);
    if (end - depart < MIN_WINDOW) end = Math.min(DAY_LATEST, depart + MIN_WINDOW);
    if (end - depart < MIN_WINDOW) depart = end - MIN_WINDOW;
    return { depart, end };
}

export const STAY_STEP = 15;
export const MIN_STAY_MINUTES = 30;
export const MAX_STAY_MINUTES = { dining: 90, Destination: 240, Activity: 360 } as const;

export const VISIT_MINUTES: Record<Destination['kind'], number> = {
    Destination: 120,
    Activity: 180,
    Accommodation: 0,
};

export type Leg = { km: number; minutes: number };

export function haversineKm(a: Point, b: Point): number {
    const rad = (x: number) => (x * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const round5 = (m: number) => Math.max(MIN_TRAVEL_MIN, Math.round(m / 5) * 5);

export function leg(from: Destination, to: Destination, geo: Geo): Leg {
    if (from.id === to.id) return { km: 0, minutes: 0 };
    const a = geo(from);
    const b = geo(to);
    if (a && b) {
        const km = haversineKm(a, b) * ROAD_FACTOR;
        return { km: Math.round(km * 10) / 10, minutes: round5((km / AVG_SPEED_KMH) * 60 + PARKING_MIN) };
    }
    return from.regencyId && from.regencyId === to.regencyId ? { km: 10, minutes: 30 } : { km: 40, minutes: 80 };
}

export type RoadLeg = { km: number; driveMinutes: number };

export function legFromRoad(r: RoadLeg, trafficFactor = TRAFFIC_FACTOR): Leg {
    return {
        km: Math.round(r.km * 10) / 10,
        minutes: round5(r.driveMinutes * trafficFactor + PARKING_MIN),
    };
}

export function applyRoadLegs<S extends { start: number; duration: number }>(
    stops: S[],
    legs: RoadLeg[],
    hasStay: boolean,
    reschedule: boolean,
    trafficFactor = TRAFFIC_FACTOR,
    depart = DAY_START,
): { stops: (S & { travelMinutes: number; travelKm: number })[]; returnMinutes: number; returnKm: number } | null {
    if (stops.length === 0) return null;
    const expected = stops.length - 1 + (hasStay ? 2 : 0);
    if (legs.length !== expected) return null;
    let next = 0;
    let time = depart;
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

function pathCost(order: Destination[], anchor: Destination | null, geo: Geo): number {
    let sum = anchor && order.length ? leg(anchor, order[0], geo).minutes : 0;
    for (let i = 1; i < order.length; i++) sum += leg(order[i - 1], order[i], geo).minutes;
    return sum;
}

export function orderStops(visits: Destination[], anchor: Destination | null, geo: Geo): Destination[] {
    if (visits.length <= 2) {
        return anchor && visits.length === 2 && leg(anchor, visits[1], geo).minutes < leg(anchor, visits[0], geo).minutes
            ? [visits[1], visits[0]]
            : [...visits];
    }

    let best: Destination[] = [];
    let bestCost = Infinity;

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

export type PlannedStop = { destination: Destination; start: number; duration: number; travelMinutes: number; travelKm: number };
export type PlannedDay = {
    stops: PlannedStop[];
    returnMinutes: number;
    returnKm: number;
    endMinutes: number;
    departMinutes: number;
    returnAtMinutes: number;
};

function dayLoad(seg: Destination[], anchor: Destination | null, geo: Geo, reserve = 0): number {
    let load = reserve + seg.reduce((s, d) => s + durationOf(d), 0);
    if (anchor) load += leg(anchor, seg[0], geo).minutes + leg(seg[seg.length - 1], anchor, geo).minutes;
    for (let i = 1; i < seg.length; i++) load += leg(seg[i - 1], seg[i], geo).minutes;
    return load;
}

function partition(
    order: Destination[],
    days: number,
    anchor: Destination | null,
    geo: Geo,
    reserve = 0,
    maxLoad = DAY_MAX_MINUTES,
): Destination[][] | null {
    const n = order.length;
    const INF = Number.POSITIVE_INFINITY;
    const load: number[][] = Array.from({ length: n + 1 }, () => Array(n + 1).fill(INF));
    for (let i = 0; i < n; i++) {
        for (let j = i + 1; j <= n; j++) {
            const l = dayLoad(order.slice(i, j), anchor, geo, reserve);
            load[i][j] = l <= maxLoad ? l : INF;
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

function ensureMeals(segments: Destination[][], byDay: Destination[][], extra: Destination[], geo: Geo) {
    const used = new Set(byDay.flat().map((d) => d.id));
    const free = extra.filter((d) => isDining(d) && !used.has(d.id));
    segments.forEach((seg, i) => {
        if (byDay[i].length > 0) return;
        let pick: Destination | null = null;
        let best = Number.POSITIVE_INFINITY;
        for (const m of free) {
            if (used.has(m.id)) continue;
            const score = nearestKm(m, seg, geo) + (5 - m.rating) * 3;
            if (score < best) {
                best = score;
                pick = m;
            }
        }
        if (pick) {
            byDay[i].push(pick);
            used.add(pick.id);
            return;
        }
        const donor = byDay.findIndex((list, k) => k !== i && list.length > 1);
        if (donor >= 0) {
            const k = byDay[donor].reduce(
                (bi, m, mi, arr) => (nearestKm(m, seg, geo) < nearestKm(arr[bi], seg, geo) ? mi : bi),
                0,
            );
            byDay[i].push(byDay[donor].splice(k, 1)[0]);
        }
    });
}

function fitDay(
    seg: Destination[],
    stay: Destination | null,
    geo: Geo,
    meals: Destination[],
    w: DayWindow,
    dropped: Destination[],
): PlannedDay | null {
    let visits = [...seg];
    const mealList = [...meals];
    while (visits.length > 0) {
        const day = schedule(visits, stay, geo, mealList, w.depart);
        if (day.endMinutes <= w.end) {
            return { ...day, departMinutes: w.depart, returnAtMinutes: w.end };
        }
        if (mealList.length > 1) {
            dropped.push(mealList.pop() as Destination);
            continue;
        }
        if (visits.length > 1 || mealList.length === 0) {
            const worst = visits.reduce((a, d) => (d.rating < a.rating ? d : a), visits[0]);
            dropped.push(worst);
            visits = visits.filter((d) => d.id !== worst.id);
            continue;
        }
    }
    if (mealList.length > 0) {
        dropped.push(mealList.pop() as Destination);
    }
    return null;
}

export function planDays(
allVisits: Destination[], days: number, stay: Destination | null, geo: Geo, window?: Partial<DayWindow>, mealPool: Destination[] = [],
): Plan {
    const w = clampWindow(window);
    let meals = allVisits.filter(isDining);
    let pool = allVisits.filter((d) => !isDining(d));
    if (pool.length === 0) {
        pool = meals;
        meals = [];
    }
    const dayCount = Math.max(1, days);
    const hasMealSource = meals.length > 0 || mealPool.some(isDining);
    const mealsPerDay = Math.min(1, Math.max(hasMealSource ? 1 : 0, Math.ceil(meals.length / dayCount)));
    const reserve = mealsPerDay * MEAL_MINUTES;
    const unscheduled: Destination[] = [];

    while (pool.length > 0) {
        const order = orderStops(pool, stay, geo);
        const segments = partition(order, dayCount, stay, geo, reserve, w.end - w.depart);
        if (segments) {
            const { byDay, leftover } = assignMeals(segments, meals, geo);
            ensureMeals(segments, byDay, mealPool, geo);
            unscheduled.push(...leftover);
            const planned = segments
                .map((seg, i) => fitDay(seg, stay, geo, byDay[i], w, unscheduled))
                .filter((d): d is PlannedDay => d !== null);
            return { days: planned, unscheduled };
        }
        const far = (d: Destination) =>
            stay ? leg(stay, d, geo).minutes : pool.reduce((sum, o) => sum + leg(o, d, geo).minutes, 0);
        const worst = pool.reduce((w, d) => (d.rating < w.rating || (d.rating === w.rating && far(d) > far(w)) ? d : w), pool[0]);
        pool = pool.filter((d) => d.id !== worst.id);
        unscheduled.push(worst);
    }
    unscheduled.push(...meals);
    return { days: [], unscheduled };
}

function arrangeByTime(seg: Destination[], anchor: Destination | null, geo: Geo): Destination[] {
    const morning = seg.filter((d) => slotOf(d) === 'morning');
    const tail = seg
        .filter((d) => SLOT_RANK[slotOf(d)] >= SLOT_RANK.sunset)
        .sort((a, b) => SLOT_RANK[slotOf(a)] - SLOT_RANK[slotOf(b)]);
    if (morning.length + tail.length === 0) return seg;
    const head = orderStops(morning, anchor, geo);
    const from = head.length > 0 ? head[head.length - 1] : anchor;
    const middle = orderStops(seg.filter((d) => slotOf(d) === 'any'), from, geo);
    return [...head, ...middle, ...tail];
}

function schedule(
    seg: Destination[],
    stay: Destination | null,
    geo: Geo,
    meals: Destination[] = [],
    depart = DAY_START,
): Omit<PlannedDay, 'departMinutes' | 'returnAtMinutes'> {
    const [lunch, dinner] = meals;
    let time = depart;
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

    const ordered = arrangeByTime(seg, stay, geo);
    let lunchDone = !lunch;
    for (const destination of ordered) {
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
        add(destination, earliestOf(destination));
    }
    if (!lunchDone) add(lunch, LUNCH_EARLIEST);
    if (dinner) add(dinner, DINNER_EARLIEST);

    const back = stay && prev ? leg(prev, stay, geo) : { km: 0, minutes: 0 };
    return { stops, returnMinutes: back.minutes, returnKm: back.km, endMinutes: time + back.minutes };
}

export function totalKm(days: { stops: { travelKm?: number }[]; returnKm?: number }[]): number {
    return days.reduce((s, d) => s + d.stops.reduce((x, st) => x + (st.travelKm ?? 0), 0) + (d.returnKm ?? 0), 0);
}

export function transportCost(km: number, travelers: number): number {
    const cars = Math.max(1, Math.ceil(travelers / CAR_SEATS));
    return Math.round((km * cars * COST_PER_KM) / 1000) * 1000;
}

export const carsNeeded = (travelers: number) => Math.max(1, Math.ceil(travelers / CAR_SEATS));

export type TimedStop = { destination: Destination; start: number; duration: number; travelMinutes?: number };
export type TimedDay = {
    stops: TimedStop[];
    returnMinutes?: number;
    departMinutes?: number;
    returnAtMinutes?: number;
};

export const dayWindowOf = (day: TimedDay): DayWindow =>
    clampWindow({ depart: day.departMinutes, end: day.returnAtMinutes });

export function dayEndMinutes(day: TimedDay): number {
    const last = day.stops[day.stops.length - 1];
    return last ? last.start + last.duration + (day.returnMinutes ?? 0) : (day.departMinutes ?? DEFAULT_DEPART);
}

export function dayTotalMinutes(day: TimedDay): number {
    if (day.stops.length === 0) return 0;
    return Math.max(0, dayEndMinutes(day) - dayWindowOf(day).depart);
}

export const dayFits = (day: TimedDay): boolean => dayEndMinutes(day) <= dayWindowOf(day).end;
const totalHoursOf = (days: Day[]) => Math.round(days.reduce((sum, day) => sum + dayTotalMinutes(day), 0) / 60);

const shiftFrom = <D extends TimedDay>(day: D, from: number, delta: number): D => ({
    ...day,
    stops: day.stops.map((s, i) => (i >= from ? { ...s, start: s.start + delta } : s)),
});

export function setStopDuration<D extends TimedDay>(day: D, index: number, minutes: number): D {
    const stop = day.stops[index];
    if (!stop) return day;
    const next = clampStay(stop.destination, minutes);
    const delta = next - stop.duration;
    if (delta === 0) return day;
    const moved = shiftFrom(day, index + 1, delta);
    return { ...moved, stops: moved.stops.map((s, i) => (i === index ? { ...s, duration: next } : s)) };
}

export function setDepart<D extends TimedDay>(day: D, depart: number): D {
    const w = dayWindowOf(day);
    const next = clampWindow({ depart, end: w.end }).depart;
    const delta = next - w.depart;
    return { ...shiftFrom(day, 0, delta), departMinutes: next, returnAtMinutes: w.end };
}

export function setReturnAt<D extends TimedDay>(day: D, end: number): D {
    const w = dayWindowOf(day);
    return { ...day, departMinutes: w.depart, returnAtMinutes: clampWindow({ depart: w.depart, end }).end };
}