import { HOME } from '@/components/home/home-theme';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { BudgetNote } from '@/components/trip/budget-note';
import { PickScreen } from '@/components/trip/pick-screen';
import { useLanguage } from '@/context/language';
import { useRemote } from '@/hooks/use-remote';
import { fetchDestinations } from '@/lib/destinations';
import { finishTrip, formatDuration, setTripDraft, useTripDraft } from '@/lib/itinerary';
import {
    budgetLeft,
    costOf,
    transportEstimate,
    diningCandidates,
    nearestMinutes,
    preselectDining,
    sortBy,
    type SortMode,
} from '@/lib/trip-steps';

export default function TripDiningScreen() {
    const router = useRouter();
    const { t, language } = useLanguage();
    const draft = useTripDraft();
    const skipStay = draft.extend && !draft.moveStay;
    const { data, loading, error, reload } = useRemote(fetchDestinations);

    const [picked, setPicked] = useState<string[] | null>(null);
    const [sort, setSort] = useState<SortMode>('near');
    const [notice, setNotice] = useState<string | null>(null);

    useEffect(() => {
        if (!notice) return;
        const timer = setTimeout(() => setNotice(null), 2500);
        return () => clearTimeout(timer);
    }, [notice]);

    const stay = useMemo(
        () => (data && draft.stayId ? (data.find((d) => d.id === draft.stayId) ?? null) : null),
        [data, draft.stayId],
    );
    const destinations = useMemo(
        () => (data ? data.filter((d) => (draft.destinationIds ?? []).includes(d.id)) : []),
        [data, draft.destinationIds],
    );
    const pool = useMemo(() => (data ? diningCandidates(data, draft) : null), [data, draft]);
    const baseIds = useMemo(
        () => [...(draft.stayId ? [draft.stayId] : []), ...(draft.destinationIds ?? [])],
        [draft.stayId, draft.destinationIds],
    );
    const auto = useMemo(() => {
        if (!data || !pool) return [];
        return preselectDining(pool, draft, destinations, budgetLeft(data, draft, baseIds));
    }, [data, pool, draft, destinations, baseIds]);
    const selectedIds = picked ?? auto;

    const left = data ? budgetLeft(data, draft, [...baseIds, ...selectedIds]) : 0;
    const affordable = (pool ?? []).some((d) => costOf(d, draft) <= left);
    const needsPick = affordable && selectedIds.length === 0;
    const items = useMemo(() => (pool ? sortBy(pool, sort, destinations) : null), [pool, sort, destinations]);

    const toggle = (id: string) => {
        const target = data?.find((x) => x.id === id);
        if (target && !selectedIds.includes(id) && costOf(target, draft) > left) {
            setNotice(t('trip.overBudget'));
            return;
        }
        setPicked((current) => {
            const base = current ?? selectedIds;
            return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
        });
    };

    const generate = (diningIds: string[]) => {
        if (!data || needsPick) return;
        const ids = [...(stay ? [stay.id] : []), ...destinations.map((d) => d.id), ...diningIds];
        const chosen = data.filter((d) => ids.includes(d.id));
        setTripDraft({ selectedIds: ids });
        finishTrip(chosen, { ...draft, selectedIds: ids }, pool ?? []);
        router.navigate('/tabs/itinerary' as Href);
    };

    return (
        <PickScreen
            step={skipStay ? 2 : 3}
            totalSteps={skipStay ? 2 : 3}
            title={t('trip.dining.title')}
            subtitle={t('trip.dining.subtitle')}
            items={items}
            loading={loading}
            error={error}
            onRetry={reload}
            selectedIds={selectedIds}
            onToggle={toggle}
            isBlocked={(d) => !selectedIds.includes(d.id) && costOf(d, draft) > left}
            onBlocked={() => setNotice(t('trip.overBudget'))}
            summary={
                <>
                    <BudgetNote
                        label={t('trip.budgetLeft')}
                        left={left}
                        notice={notice}
                        extra={[{ label: t('trip.budgetTransport'), value: transportEstimate(draft) }]}
                    />
                    {needsPick ? <Text style={styles.note}>{t('trip.dining.required')}</Text> : null}
                </>
            }
            distanceText={(d) => {
                const m = nearestMinutes(d, destinations);
                return m === null ? null : t('trip.fromPlaces', { time: formatDuration(m, language) });
            }}
            sort={destinations.length > 0 ? { mode: sort, onChange: setSort, nearLabel: t('trip.sort.nearPlaces') } : undefined}
            emptyText={t('trip.rec.empty')}
            nextLabel={t('trip.generate')}
            nextDisabled={destinations.length === 0 || needsPick}
            onNext={() => generate(selectedIds)}
        />
    );
}

const styles = StyleSheet.create({
    note: { color: HOME.error, fontSize: 12, fontWeight: '600', paddingBottom: 10 },
});