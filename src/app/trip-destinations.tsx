import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { PickScreen } from '@/components/trip/pick-screen';
import { BudgetNote } from '@/components/trip/budget-note';
import { useLanguage } from '@/context/language';
import { useRemote } from '@/hooks/use-remote';
import { fetchDestinations, type Destination } from '@/lib/destinations';
import { formatDuration, setTripDraft, useTripDraft } from '@/lib/itinerary';
import {
    budgetLeft,
    cheapestCost,
    costOf,
    transportEstimate,
    destinationCandidates,
    diningCandidates,
    minutesBetween,
    preselectDestinations,
    sortBy,
    type SortMode,
} from '@/lib/trip-steps';

export default function TripDestinationsScreen() {
    const router = useRouter();
    const { t, language } = useLanguage();
    const draft = useTripDraft();
    const skipStay = draft.extend && !draft.moveStay;
    const { data, loading, error, reload } = useRemote(fetchDestinations);

    const [picked, setPicked] = useState<string[] | null>(null);
    const [sort, setSort] = useState<SortMode>('rating');
    const [notice, setNotice] = useState<string | null>(null);

    const stay = useMemo(
        () => (data && draft.stayId ? (data.find((d) => d.id === draft.stayId) ?? null) : null),
        [data, draft.stayId],
    );
    const pool = useMemo(() => (data ? destinationCandidates(data, draft) : null), [data, draft]);
    const reserve = useMemo(
        () => (data ? cheapestCost(diningCandidates(data, draft), draft) : 0),
        [data, draft],
    );
    const auto = useMemo(
        () => (data && pool ? preselectDestinations(pool, draft, stay, data, reserve) : []),
        [data, pool, draft, stay, reserve],
    );
    const selectedIds = picked ?? auto;

    useEffect(() => {
        if (!notice) return;
        const timer = setTimeout(() => setNotice(null), 2500);
        return () => clearTimeout(timer);
    }, [notice]);

    const all = data ?? [];
    const stayIds = draft.stayId ? [draft.stayId] : [];
    const remaining = budgetLeft(all, draft, [...stayIds, ...selectedIds]);
    const left = remaining - reserve;
    const wouldExceed = (d: Destination) => costOf(d, draft) > left;

    const items = useMemo(() => (pool ? sortBy(pool, sort, stay ? [stay] : []) : null), [pool, sort, stay]);

    const toggle = (id: string) => {
        const target = all.find((x) => x.id === id);
        if (target && !selectedIds.includes(id) && wouldExceed(target)) {
            setNotice(t('trip.overBudget'));
            return;
        }
        setPicked((current) => {
            const base = current ?? selectedIds;
            return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
        });
    };

    return (
        <PickScreen
            step={skipStay ? 1 : 2}
            totalSteps={skipStay ? 2 : 3}
            title={t('trip.dest.title')}
            subtitle={t('trip.dest.subtitle')}
            items={items}
            loading={loading}
            error={error}
            onRetry={reload}
            selectedIds={selectedIds}
            onToggle={toggle}
            isBlocked={(d) => !selectedIds.includes(d.id) && wouldExceed(d)}
            onBlocked={() => setNotice(t('trip.overBudget'))}
            summary={
                <BudgetNote
                    label={t('trip.budgetLeft')}
                    left={remaining}
                    notice={notice}
                    extra={[
                        { label: t('trip.budgetTransport'), value: transportEstimate(draft) },
                        { label: t('trip.budgetReserved'), value: reserve },
                    ]}
                />}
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