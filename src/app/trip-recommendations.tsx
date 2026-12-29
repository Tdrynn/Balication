import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HOME } from '@/components/home/home-theme';
import { PickScreen } from '@/components/trip/pick-screen';
import { BudgetNote } from '@/components/trip/budget-note';
import { useLanguage } from '@/context/language';
import { useRemote } from '@/hooks/use-remote';
import { fetchDestinations, shortPrice, type Destination } from '@/lib/destinations';
import { setTripDraft, useTripDraft } from '@/lib/itinerary';
import { DEFAULT_VEHICLE, VEHICLES, getVehicle, vehiclesNeeded, type VehicleId } from '@/lib/trip-planner';
import {
  budgetLeft,
  cheapestCost,
  costOf,
  vehicleFits,
  transportEstimate,
  destinationCandidates,
  diningCandidates,
  preselectStay,
  stayCandidates,
} from '@/lib/trip-steps';
import type { TranslationKey } from '@/lib/translations';

const VEHICLE_ICON: Record<VehicleId, ComponentProps<typeof Ionicons>['name']> = {
  car: 'car',
  motor: 'bicycle',
  taxi: 'car-sport',
};
const VEHICLE_LABEL: Record<VehicleId, TranslationKey> = {
  car: 'vehicle.car',
  motor: 'vehicle.motor',
  taxi: 'vehicle.taxi',
};
const VEHICLE_DESC: Record<VehicleId, TranslationKey> = {
  car: 'vehicle.car.desc',
  motor: 'vehicle.motor.desc',
  taxi: 'vehicle.taxi.desc',
};

function VehicleChooser({
  value,
  onChange,
  travelers,
  isBlocked,
  onBlocked,
}: {
  value: string;
  onChange: (id: VehicleId) => void;
  travelers: number;
  isBlocked: (id: VehicleId) => boolean;
  onBlocked: () => void;
}) {
  const { t } = useLanguage();
  const current = getVehicle(value);
  const count = vehiclesNeeded(current, Math.max(1, travelers));
  return (
    <View style={styles.vehicleBox}>
      <Text style={styles.vehicleTitle}>{t('vehicle.title')}</Text>
      <View style={styles.vehicleRow}>
        {VEHICLES.map((v) => {
          const on = v.id === current.id;
          const blocked = !on && isBlocked(v.id);
          const price =
            v.perDay > 0
              ? t('vehicle.price.day', { price: shortPrice(v.perDay) })
              : t('vehicle.price.km', { price: shortPrice(v.perKm) });
          return (
            <Pressable
              key={v.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, disabled: blocked }}
              onPress={() => (blocked ? onBlocked() : onChange(v.id))}
              style={[styles.vehicle, on && styles.vehicleOn, blocked && styles.vehicleOff]}
            >
              <Ionicons name={VEHICLE_ICON[v.id]} size={22} color={on ? '#FFFFFF' : HOME.primary} />
              <Text style={[styles.vehicleName, on && styles.vehicleTextOn]} numberOfLines={1}>
                {t(VEHICLE_LABEL[v.id])}
              </Text>
              <Text style={[styles.vehicleDesc, on && styles.vehicleTextOn]} numberOfLines={2}>
                {t(VEHICLE_DESC[v.id])}
              </Text>
              <Text style={[styles.vehiclePrice, on && styles.vehicleTextOn]}>{price}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.vehicleNote}>
        {count > 1 ? `${t('vehicle.count', { n: count, travelers })} · ` : ''}
        {t('vehicle.note')}
      </Text>
    </View>
  );
}

export default function TripStayScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const draft = useTripDraft();
  const { data, loading, error, reload } = useRemote(fetchDestinations);

  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const [vehicleId, setVehicleId] = useState<string>(draft.vehicleId ?? DEFAULT_VEHICLE);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  const planDraft = useMemo(() => ({ ...draft, vehicleId }), [draft, vehicleId]);
  const list = useMemo(() => (data ? stayCandidates(data, planDraft) : null), [data, planDraft]);
  const all = data ?? [];
  const reserve = useMemo(
    () =>
      data
        ? cheapestCost(diningCandidates(data, planDraft), planDraft) +
          cheapestCost(destinationCandidates(data, planDraft), planDraft)
        : 0,
    [data, planDraft],
  );
  const limit = budgetLeft(all, planDraft, []) - reserve;
  const tooExpensive = (d: Destination) => costOf(d, planDraft) > limit;

  const autoId = list ? preselectStay(list, planDraft) : null;
  const auto = autoId && list?.some((d) => d.id === autoId && !tooExpensive(d)) ? autoId : null;
  const stayId = picked === undefined ? auto : picked;
  const stayIds = stayId ? [stayId] : [];
  const remaining = budgetLeft(all, planDraft, stayIds);
  const vehicleBlocked = (id: VehicleId) => !vehicleFits(all, planDraft, id, stayIds, reserve);

  const go = (id: string | null) => {
    setTripDraft({ stayId: id, vehicleId, destinationIds: [] });
    router.push('/trip-destinations' as Href);
  };

  const toggle = (id: string) => {
    const target = all.find((x) => x.id === id);
    if (target && stayId !== id && tooExpensive(target)) {
      setNotice(t('trip.overBudget'));
      return;
    }
    setPicked(stayId === id ? null : id);
  };

  return (
    <PickScreen
      step={1}
      totalSteps={3}
      title={t('trip.stay.title')}
      subtitle={t('trip.stay.subtitle')}
      items={list}
      loading={loading}
      error={error}
      onRetry={reload}
      selectedIds={stayIds}
      onToggle={toggle}
      isBlocked={(d) => stayId !== d.id && tooExpensive(d)}
      onBlocked={() => setNotice(t('trip.overBudget'))}
      summary={
        <BudgetNote
          label={t('trip.budgetLeft')}
          left={remaining}
          notice={notice}
          extra={[
            { label: t('trip.budgetTransport'), value: transportEstimate(planDraft) },
            { label: t('trip.budgetReserved'), value: reserve },
          ]}
        />
      }
      header={
        draft.extend ? undefined : (
          <VehicleChooser
            value={vehicleId}
            onChange={setVehicleId}
            travelers={draft.travelers}
            isBlocked={vehicleBlocked}
            onBlocked={() => setNotice(t('trip.overBudget'))}
          />
        )
      }
      emptyText={t('trip.rec.empty')}
      nextLabel={t('trip.next')}
      onNext={() => go(stayId)}
      skipLabel={t('trip.skip.stay')}
      onSkip={stayId ? () => go(null) : undefined}
    />
  );
}

const styles = StyleSheet.create({
  vehicleBox: { gap: 8, paddingBottom: 14 },
  vehicleTitle: { color: HOME.title, fontSize: 14, fontWeight: '800' },
  vehicleRow: { flexDirection: 'row', gap: 8 },
  vehicle: {
    flex: 1,
    gap: 3,
    padding: 10,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: HOME.border,
    backgroundColor: HOME.card,
  },
  vehicleOn: { backgroundColor: HOME.primary, borderColor: HOME.primary },
  vehicleName: { color: HOME.title, fontSize: 13, fontWeight: '800' },
  vehicleDesc: { color: HOME.body, fontSize: 10 },
  vehiclePrice: { color: HOME.title, fontSize: 11, fontWeight: '700' },
  vehicleTextOn: { color: '#FFFFFF' },
  vehicleNote: { color: HOME.muted, fontSize: 11 },
    vehicleOff: { opacity: 0.45 },
});