import { useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';

import { PickScreen } from '@/components/trip/pick-screen';
import { useLanguage } from '@/context/language';
import { useRemote } from '@/hooks/use-remote';
import { fetchDestinations } from '@/lib/destinations';
import { buildItinerary, formatDuration, saveItinerary, setTripDraft, useTripDraft } from '@/lib/itinerary';
import {
    budgetLeft,
    diningCandidates,
    nearestMinutes,
    preselectDining,
    sortBy,
    type SortMode,
} from '@/lib/trip-steps';

/** Langkah 3 dari 3: pilih tempat makan, lalu susun itinerary. Tempat makan bisa dilewati. */
export default function TripDiningScreen() {
    const router = useRouter();
    const { t, language } = useLanguage();
    const draft = useTripDraft();
    const { data, loading, error, reload } = useRemote(fetchDestinations);

    const [picked, setPicked] = useState<string[] | null>(null); // null = pilihan otomatis
    const [sort, setSort] = useState<SortMode>('near');

    const stay = useMemo(
        () => (data && draft.stayId ? (data.find((d) => d.id === draft.stayId) ?? null) : null),
        [data, draft.stayId],
    );
    const destinations = useMemo(
        () => (data ? data.filter((d) => (draft.destinationIds ?? []).includes(d.id)) : []),
        [data, draft.destinationIds],
    );
    const pool = useMemo(() => (data ? diningCandidates(data, draft) : null), [data, draft]);
    const auto = useMemo(() => {
        if (!data || !pool) return [];
        const left = budgetLeft(data, draft, [...(draft.stayId ? [draft.stayId] : []), ...(draft.destinationIds ?? [])]);
        return preselectDining(pool, draft, destinations, left);
    }, [data, pool, draft, destinations]);
    const selectedIds = picked ?? auto;
    const items = useMemo(() => (pool ? sortBy(pool, sort, destinations) : null), [pool, sort, destinations]);

    const toggle = (id: string) =>
        setPicked((current) => {
            const base = current ?? selectedIds;
            return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
        });

    const generate = (diningIds: string[]) => {
        if (!data) return;
        const ids = [...(stay ? [stay.id] : []), ...destinations.map((d) => d.id), ...diningIds];
        const chosen = data.filter((d) => ids.includes(d.id));
        setTripDraft({ selectedIds: ids });
        saveItinerary(buildItinerary(chosen, { ...draft, selectedIds: ids }));
        router.navigate('/tabs/itinerary' as Href);
    };

    return (
        <PickScreen
            step={3}
            totalSteps={3}
            title={t('trip.dining.title')}
            subtitle={t('trip.dining.subtitle')}
            items={items}
            loading={loading}
            error={error}
            onRetry={reload}
            selectedIds={selectedIds}
            onToggle={toggle}
            distanceText={(d) => {
                const m = nearestMinutes(d, destinations);
                return m === null ? null : t('trip.fromPlaces', { time: formatDuration(m, language) });
            }}
            sort={destinations.length > 0 ? { mode: sort, onChange: setSort, nearLabel: t('trip.sort.nearPlaces') } : undefined}
            emptyText={t('trip.rec.empty')}
            nextLabel={t('trip.generate')}
            nextDisabled={destinations.length === 0}
            onNext={() => generate(selectedIds)}
            skipLabel={t('trip.skip.dining')}
            onSkip={() => generate([])}
        />
    );
}