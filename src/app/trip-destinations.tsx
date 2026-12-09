import { useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';

import { PickScreen } from '@/components/trip/pick-screen';
import { useLanguage } from '@/context/language';
import { useRemote } from '@/hooks/use-remote';
import { fetchDestinations } from '@/lib/destinations';
import { formatDuration, setTripDraft, useTripDraft } from '@/lib/itinerary';
import {
    destinationCandidates,
    minutesBetween,
    preselectDestinations,
    sortBy,
    type SortMode,
} from '@/lib/trip-steps';

/** Langkah 2 dari 3: pilih destinasi dan aktivitas. Daftar bisa diurutkan menurut jarak dari penginapan. */
export default function TripDestinationsScreen() {
    const router = useRouter();
    const { t, language } = useLanguage();
    const draft = useTripDraft();
    const { data, loading, error, reload } = useRemote(fetchDestinations);

    const [picked, setPicked] = useState<string[] | null>(null); // null = pilihan otomatis
    const [sort, setSort] = useState<SortMode>('rating');

    const stay = useMemo(
        () => (data && draft.stayId ? (data.find((d) => d.id === draft.stayId) ?? null) : null),
        [data, draft.stayId],
    );
    const pool = useMemo(() => (data ? destinationCandidates(data, draft) : null), [data, draft]);
    const auto = useMemo(
        () => (data && pool ? preselectDestinations(pool, draft, stay, data) : []),
        [data, pool, draft, stay],
    );
    const selectedIds = picked ?? auto;
    const items = useMemo(() => (pool ? sortBy(pool, sort, stay ? [stay] : []) : null), [pool, sort, stay]);

    const toggle = (id: string) =>
        setPicked((current) => {
            const base = current ?? selectedIds;
            return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
        });

    return (
        <PickScreen
            step={2}
            totalSteps={3}
            title={t('trip.dest.title')}
            subtitle={t('trip.dest.subtitle')}
            items={items}
            loading={loading}
            error={error}
            onRetry={reload}
            selectedIds={selectedIds}
            onToggle={toggle}
            distanceText={(d) => {
                const m = stay ? minutesBetween(stay, d) : null;
                return m === null ? null : t('trip.fromStay', { time: formatDuration(m, language) });
            }}
            sort={stay ? { mode: sort, onChange: setSort, nearLabel: t('trip.sort.nearStay') } : undefined}
            emptyText={t('trip.rec.empty')}
            nextLabel={t('trip.next')}
            nextDisabled={selectedIds.length === 0}
            onNext={() => {
                setTripDraft({ destinationIds: selectedIds });
                router.push('/trip-dining' as Href);
            }}
        />
    );
}