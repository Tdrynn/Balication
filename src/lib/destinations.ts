import { api } from '@/lib/http';
import { findRegencyByText } from '@/lib/regencies';
import type { TranslationKey } from '@/lib/translations';

export type Kind = 'Destination' | 'Activity' | 'Accommodation';
export const KINDS: Kind[] = ['Destination', 'Activity', 'Accommodation'];

export type Destination = {
  id: string;
  name: string;
  kind: Kind;
  category: string;
  area: string;
  regencyId?: string;
  rating: number;
  reviews?: number;
  price: number;
  priceUnit: 'person' | 'night';
  hours: string;
  description: string;
  tags: string[];
  images: string[];
  latitude?: number;
  longitude?: number;
  mapsUrl?: string;
  translations?: { id?: Partial<Localized> };
};

export type Localized = { description: string; category: string; tags: string[] };

export function localize(d: Destination, language: 'id' | 'en'): Localized {
  const id = language === 'id' ? d.translations?.id : undefined;
  return {
    description: id?.description || d.description,
    category: id?.category || d.category,
    tags: id?.tags && id.tags.length === d.tags.length ? id.tags : d.tags,
  };
}

export const categoryParts = (category: string): string[] =>
  category.split(',').map((c) => c.trim()).filter(Boolean);

export function categoryLabelMap(all: Destination[], language: 'id' | 'en'): Map<string, string> {
  const map = new Map<string, string>();
  for (const d of all) {
    const en = categoryParts(d.category);
    const local = categoryParts(localize(d, language).category);
    en.forEach((part, i) => {
      if (!map.has(part)) map.set(part, local.length === en.length ? local[i] : part);
    });
  }
  return map;
}

const DESTINATIONS_PATH = '/destinations?limit=1000';

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : undefined;

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};

function parseTranslations(raw: unknown): Destination['translations'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const id = (raw as Record<string, unknown>).id;
  if (!id || typeof id !== 'object') return undefined;
  const r = id as Record<string, unknown>;
  return {
    id: {
      description: str(r.description),
      category: str(r.category),
      tags: Array.isArray(r.tags) ? r.tags.filter((x): x is string => typeof x === 'string') : undefined,
    },
  };
}

export function normalize(raw: unknown, index: number): Destination | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const name = str(r.name) ?? str(r.title);
  if (!name) return null;

  const categoryField = r.category;
  const category =
    str(categoryField) ??
    (categoryField && typeof categoryField === 'object'
      ? str((categoryField as Record<string, unknown>).name)
      : undefined) ??
    'Destination';

  const kindText = (str(r.kind) ?? str(r.type) ?? '').toLowerCase();
  const kind = KINDS.find((k) => k.toLowerCase() === kindText) ?? 'Destination';

  const area = str(r.area) ?? str(r.location) ?? str(r.regency) ?? '';
  const images = Array.isArray(r.images)
    ? r.images.filter((x): x is string => typeof x === 'string')
    : [];
  const single = str(r.image) ?? str(r.imageUrl) ?? str(r.thumbnail);
  if (images.length === 0 && single) images.push(single);

  const tags = Array.isArray(r.tags)
    ? r.tags.filter((x): x is string => typeof x === 'string')
    : [category];

  return {
    id: String(r.id ?? r._id ?? index),
    name,
    kind,
    category,
    area,
    regencyId: str(r.regencyId) ?? findRegencyByText(str(r.regency) ?? area)?.id,
    rating: num(r.rating) ?? 0,
    reviews: num(r.reviews) ?? num(r.reviewCount),
    price: num(r.price) ?? 0,
    priceUnit: r.priceUnit === 'night' ? 'night' : 'person',
    hours: str(r.hours) ?? str(r.openHours) ?? '-',
    description: str(r.description) ?? '',
    tags,
    images,
    latitude: num(r.latitude) ?? num(r.lat),
    longitude: num(r.longitude) ?? num(r.lng) ?? num(r.lon),
    mapsUrl: str(r.mapsUrl)?.startsWith('https://') ? str(r.mapsUrl) : undefined,
    translations: parseTranslations(r.translations),
  };
}

async function fetchRemote(signal?: AbortSignal): Promise<Destination[]> {
  const json = await api<unknown>(DESTINATIONS_PATH, { auth: false, signal });
  const list = Array.isArray(json)
    ? json
    : Array.isArray((json as { data?: unknown }).data)
      ? (json as { data: unknown[] }).data
      : [];
  return list.map(normalize).filter((d): d is Destination => d !== null);
}

let cache: { at: number; data: Destination[] } | null = null;
const CACHE_MS = 60_000;

export async function fetchDestinations(signal?: AbortSignal): Promise<Destination[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.data;

  const data = await fetchRemote(signal);

  cache = { at: Date.now(), data };
  return data;
}

export type Option = { id: string; label: string };

export const PRICE_OPTIONS: (Option & {
  labelKey: TranslationKey;
  test: (price: number) => boolean;
})[] = [
  { id: 'any', label: 'Any price', labelKey: 'filter.price.any', test: () => true },
  { id: 'free', label: 'Free', labelKey: 'filter.price.free', test: (p) => p === 0 },
  {
    id: 'low',
    label: 'Under IDR 100K',
    labelKey: 'filter.price.low',
    test: (p) => p > 0 && p < 100_000,
  },
  {
    id: 'mid',
    label: 'IDR 100K - 300K',
    labelKey: 'filter.price.mid',
    test: (p) => p >= 100_000 && p <= 300_000,
  },
  { id: 'high', label: 'Above IDR 300K', labelKey: 'filter.price.high', test: (p) => p > 300_000 },
];

export const RATING_OPTIONS: (Option & { labelKey: TranslationKey; min: number })[] = [
  { id: 'any', label: 'Any rating', labelKey: 'filter.rating.any', min: 0 },
  { id: '4', label: '4.0 and up', labelKey: 'filter.rating.4', min: 4 },
  { id: '4.5', label: '4.5 and up', labelKey: 'filter.rating.45', min: 4.5 },
];

export function shortPrice(price: number): string {
  if (price >= 1_000_000) return `IDR ${+(price / 1_000_000).toFixed(1)}M`;
  if (price >= 1_000) return `IDR ${+(price / 1_000).toFixed(0)}K`;
  return `IDR ${price}`;
}

export function priceLabel(d: Destination): string {
  return `${shortPrice(d.price)} /${d.priceUnit}`;
}

export function formatCount(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
