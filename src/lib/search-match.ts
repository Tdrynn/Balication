export type Searchable = {
    name: string;
    area: string;
    category: string;
    description: string;
    tags: string[];
    rating: number;
    translations?: { id?: { category?: string; description?: string; tags?: string[] } };
};

const STOP = new Set(
    (
        'a an the in at on of for to and or with near around nearby from is are some any my me i want find show ' +
        'place places spot spots thing things activity activities attraction attractions visit trip ' +
        'di ke dari dan atau yang dengan untuk pada dekat sekitar ada cari carikan tolong ' +
        'tempat lokasi wisata aktivitas melihat lihat bali'
    ).split(' '),
);

const BEST = new Set(['best', 'top', 'popular', 'recommended', 'terbaik', 'bagus', 'populer', 'rekomendasi', 'favorit', 'favorite']);

const PHRASES: [string, string][] = [
    ['air terjun', 'waterfall'],
    ['matahari terbenam', 'sunset'],
    ['matahari terbit', 'sunrise'],
    ['gunung berapi', 'volcano'],
    ['rice field', 'sawah'],
    ['rice terrace', 'sawah'],
    ['guest house', 'penginapan'],
];

const CONCEPTS: string[][] = [
    ['sunset', 'senja', 'sundown'],
    ['sunrise', 'fajar'],
    ['beach', 'pantai', 'coast', 'pesisir'],
    ['waterfall', 'curug', 'terjun'],
    ['temple', 'pura', 'candi', 'kuil'],
    ['food', 'kuliner', 'makanan', 'culinary', 'restaurant', 'restoran', 'warung', 'dining', 'eatery'],
    ['cafe', 'kafe', 'coffee', 'kopi'],
    ['hotel', 'villa', 'penginapan', 'hostel', 'resort', 'accommodation', 'homestay', 'stay', 'menginap'],
    ['sawah', 'rice', 'padi', 'terrace', 'terasering'],
    ['view', 'pemandangan', 'panorama', 'scenic'],
    ['surf', 'surfing', 'selancar', 'ombak'],
    ['snorkel', 'snorkeling', 'diving', 'dive', 'selam', 'menyelam'],
    ['spa', 'massage', 'pijat', 'wellness'],
    ['hidden', 'tersembunyi', 'secret'],
    ['mountain', 'gunung', 'volcano', 'trekking', 'hiking'],
    ['lake', 'danau'],
    ['cheap', 'murah', 'budget'],
    ['free', 'gratis'],
    ['family', 'keluarga', 'kids', 'anak'],
    ['romantic', 'romantis', 'couple', 'pasangan'],
    ['museum', 'galeri', 'gallery'],
    ['market', 'pasar'],
];

const norm = (s: string) =>
    (s ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9 ]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

function stem(w: string): string {
    if (/(ches|shes|sses|xes)$/.test(w) && w.length > 5) return w.slice(0, -2);
    if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) return w.slice(0, -1);
    return w;
}

const CONCEPT_OF = new Map<string, string[]>();
for (const group of CONCEPTS) for (const term of group) CONCEPT_OF.set(term, group);

export type ParsedQuery = {
    concepts: string[][];
    best: boolean;
};

export function parseQuery(text: string): ParsedQuery | null {
    let q = ' ' + norm(text) + ' ';
    for (const [phrase, key] of PHRASES) q = q.split(' ' + phrase + ' ').join(' ' + key + ' ');
    const concepts: string[][] = [];
    const seen = new Set<string>();
    let best = false;
    for (const raw of q.split(' ')) {
        if (raw.length < 2) continue;
        if (BEST.has(raw)) {
            best = true;
            continue;
        }
        const w = stem(raw);
        if (STOP.has(raw) || STOP.has(w)) continue;
        const group = CONCEPT_OF.get(w) ?? CONCEPT_OF.get(raw) ?? [w];
        const key = group[0];
        if (seen.has(key)) continue;
        seen.add(key);
        concepts.push(group);
    }
    return concepts.length === 0 && !best ? null : { concepts, best };
}

const W = { name: 5, category: 3, tags: 3, area: 2, description: 1 };

type Index = { field: keyof typeof W; text: string }[];

const indexOf = (d: Searchable): Index => [
    { field: 'name', text: ' ' + norm(d.name) + ' ' },
    { field: 'category', text: ' ' + norm([d.category, d.translations?.id?.category].join(' ')) + ' ' },
    { field: 'tags', text: ' ' + norm([...(d.tags ?? []), ...(d.translations?.id?.tags ?? [])].join(' ')) + ' ' },
    { field: 'area', text: ' ' + norm(d.area) + ' ' },
    { field: 'description', text: ' ' + norm([d.description, d.translations?.id?.description].join(' ')) + ' ' },
];

function conceptWeight(idx: Index, terms: string[]): number {
    let best = 0;
    for (const { field, text } of idx) {
        if (W[field] <= best) continue;
        if (terms.some((t) => text.includes(' ' + t + (t.length <= 3 ? ' ' : '')))) best = W[field];
    }
    return best;
}

export function searchDestinations<T extends Searchable>(list: T[], text: string): T[] {
    const q = parseQuery(text);
    if (!q) return list;
    const need = q.concepts.length;
    const rows = list.map((item) => {
        const idx = indexOf(item);
        const weights = q.concepts.map((c) => conceptWeight(idx, c));
        const matched = weights.filter((w) => w > 0).length;
        const base = weights.reduce((a, b) => a + b, 0);
        const score = base + (q.best ? item.rating * 1.5 : 0) + item.rating * 0.1;
        return { item, matched, base, score };
    });
    if (need === 0) return rows.sort((a, b) => b.item.rating - a.item.rating).map((r) => r.item);
    const strict = rows.filter((r) => r.matched === need);
    const pick = strict.length > 0 ? strict : rows.filter((r) => r.matched >= Math.max(1, Math.ceil(need / 2)));
    return pick.sort((a, b) => b.score - a.score).map((r) => r.item);
}