/**
 * Jarak jalan sebenarnya dari backend (OSRM). Tempat: src/lib/routes.ts
 * Gagal / offline / server mati -> null, dan itinerary tetap memakai perkiraan garis lurus.
 */
import { api } from '@/lib/http';
import type { Point, RoadLeg } from '@/lib/trip-planner';

const cache = new Map<string, RoadLeg[]>();
const key = (points: Point[]) => points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';');

/** legs[i] = perjalanan dari points[i] ke points[i+1]. Maksimal 15 titik per panggilan. */
export async function fetchRoadLegs(points: Point[]): Promise<RoadLeg[] | null> {
    if (points.length < 2 || points.length > 15) return null;
    const k = key(points);
    const hit = cache.get(k);
    if (hit) return hit;
    try {
        const res = await api<{ legs?: RoadLeg[] }>('/routes/legs', {
            method: 'POST',
            body: { points },
            timeoutMs: 12_000,
        });
        if (!Array.isArray(res.legs) || res.legs.length !== points.length - 1) return null;
        cache.set(k, res.legs);
        return res.legs;
    } catch {
        return null;
    }
}