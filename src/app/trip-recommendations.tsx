import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useMemo, useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HOME } from '@/components/home/home-theme';
import { PickScreen } from '@/components/trip/pick-screen';
import { useLanguage } from '@/context/language';
import { useRemote } from '@/hooks/use-remote';
import { fetchDestinations, shortPrice } from '@/lib/destinations';
import { setTripDraft, useTripDraft } from '@/lib/itinerary';
import { DEFAULT_VEHICLE, VEHICLES, getVehicle, vehiclesNeeded, type VehicleId } from '@/lib/trip-planner';
import { preselectStay, stayCandidates } from '@/lib/trip-steps';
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
}: {
  value: string;
  onChange: (id: VehicleId) => void;
  travelers: number;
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
          const price =
            v.perDay > 0
              ? t('vehicle.price.day', { price: shortPrice(v.perDay) })
              : t('vehicle.price.km', { price: shortPrice(v.perKm) });
          return (
            <Pressable
              key={v.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(v.id)}
              style={[styles.vehicle, on && styles.vehicleOn]}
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

/** Langkah 1 dari 3: pilih penginapan (dan kendaraan). Berkas ini menggantikan layar rekomendasi lama. */
export default function TripStayScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const draft = useTripDraft();
  const { data, loading, error, reload } = useRemote(fetchDestinations);

  // undefined = ikuti pilihan otomatis, null = pengguna memilih tanpa penginapan
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const [vehicleId, setVehicleId] = useState<string>(draft.vehicleId ?? DEFAULT_VEHICLE);

  const list = useMemo(() => (data ? stayCandidates(data, draft) : null), [data, draft]);
  const auto = list ? preselectStay(list, draft) : null;
  const stayId = picked === undefined ? auto : picked;

  const go = (id: string | null) => {
    // pilihan langkah berikutnya dihitung ulang dari penginapan ini
    setTripDraft({ stayId: id, vehicleId, destinationIds: [] });
    router.push('/trip-destinations' as Href);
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
      selectedIds={stayId ? [stayId] : []}
      onToggle={(id) => setPicked(stayId === id ? null : id)}
      header={<VehicleChooser value={vehicleId} onChange={setVehicleId} travelers={draft.travelers} />}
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
});