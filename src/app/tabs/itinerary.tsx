import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ComponentProps } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cover } from '@/components/destination/cover';
import { HOME, SIDE } from '@/components/home/home-theme';
import { AddDaysSheet, type AddDaysChoice } from '@/components/itinerary/add-days-sheet';
import { DaySummary } from '@/components/itinerary/day-summary';
import { NameDialog } from '@/components/itinerary/name-dialog';
import { StopDuration } from '@/components/itinerary/stop-duration';
import { useLanguage } from '@/context/language';
import { localize, shortPrice, type Destination } from '@/lib/destinations';
import {
  formatClock,
  formatDuration,
  resetTripDraft,
  saveCurrentItinerary,
  setTripDraft,
  stayOf,
  stopCost,
  updateItinerary,
  useItinerary,
  moveStop,
  type Day,
  type Itinerary,
  type Stop,
} from '@/lib/itinerary';
import { LANGUAGES, type TranslationKey } from '@/lib/translations';
import {
  dayEndMinutes,
  dayFits,
  dayTotalMinutes,
  dayWindowOf,
  formatKm,
  getVehicle,
  isDining,
  setStopDuration,
} from '@/lib/trip-planner';

const NAV_SPACE = 110;
const DOT_COL = 20;
const IMAGE_SIZE = 56;
const MAX_DAYS = 21;

type IconName = ComponentProps<typeof Ionicons>['name'];

const VEHICLE_ICON: Record<string, IconName> = {
  car: 'car-outline',
  motor: 'bicycle-outline',
  taxi: 'car-outline',
};

function openMap(d: Destination) {
  const query =
    d.latitude != null && d.longitude != null ? `${d.latitude},${d.longitude}` : encodeURIComponent(`${d.name} ${d.area} Bali`);
  const url = d.mapsUrl ?? `https://www.google.com/maps/search/?api=1&query=${query}`;
  Linking.openURL(url).catch(() => { });
}

function IconButton({ icon, label, onPress, active }: { icon: IconName; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.iconBtn, active && styles.iconBtnOn, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={20} color={active ? '#FFFFFF' : HOME.title} />
    </Pressable>
  );
}

function Summary({ trip }: { trip: Itinerary }) {
  const { t, language } = useLanguage();
  const vehicle = getVehicle(trip.vehicleId);
  const places = trip.days.reduce((sum, d) => sum + d.stops.length, 0);
  const totalTripMinutes = trip.days.reduce((sum, d) => sum + dayTotalMinutes(d), 0);

  return (
    <View style={styles.summary}>
      <View style={styles.costBlock}>
        <Text style={styles.costLabel}>{t('trip.cost')}</Text>
        <Text style={styles.cost}>{shortPrice(trip.totalCost)}</Text>
      </View>

      <View style={styles.statRow}>
        <Stat icon="location" value={String(places)} label={t('trip.stops')} />
        <View style={styles.statDivider} />
        <Stat icon="time" value={formatDuration(totalTripMinutes, language)} label={t('trip.duration.short')} />
        <View style={styles.statDivider} />
        <Stat icon="people" value={String(trip.travelers)} label={t('trip.travelers.short')} />
      </View>

      {trip.transportCost !== undefined ? (
        <View style={styles.noteRow}>
          <Ionicons name={VEHICLE_ICON[vehicle.id]} size={15} color={HOME.primary} />
          <Text style={styles.noteText}>
            {t('trip.transport.v', {
              vehicle: t(('vehicle.' + vehicle.id) as TranslationKey),
              count: Math.max(1, Math.ceil(trip.travelers / vehicle.seats)),
              cost: shortPrice(trip.transportCost),
              km: formatKm(trip.totalKm ?? 0),
            })}
          </Text>
        </View>
      ) : null}

      {trip.unscheduled && trip.unscheduled.length > 0 ? (
        <View style={styles.noteRow}>
          <Ionicons name="warning" size={15} color="#B26A00" />
          <Text style={[styles.noteText, { color: '#8A5300' }]}>
            {t('trip.unscheduled', { names: trip.unscheduled.map((d) => d.name).join(', ') })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Stat({ icon, value, label }: { icon: IconName; value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={16} color={HOME.primary} />
      <Text style={styles.statValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function StopCard({ stop, trip, onPress }: { stop: Stop; trip: Itinerary; onPress: () => void }) {
  const { t, language } = useLanguage();
  const d = stop.destination;
  const cost = stopCost(d, trip.travelers, 1);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('card.viewDetailOf', { name: d.name })}
      onPress={onPress}
      style={({ pressed }) => [styles.stopCard, pressed && styles.pressed]}
    >
      <Cover uri={d.images[0]} kind={d.kind} width={IMAGE_SIZE} height={IMAGE_SIZE} radius={12} />

      <View style={styles.stopBody}>
        <Text style={styles.stopName} numberOfLines={1}>
          {d.name}
        </Text>
        <View style={styles.row}>
          {isDining(d) ? <Ionicons name="restaurant" size={11} color={HOME.primary} /> : null}
          <Text style={styles.stopCategory} numberOfLines={1}>
            {localize(d, language).category}
          </Text>
        </View>
        <View style={styles.row}>
          <Ionicons name="location" size={11} color={HOME.primary} />
          <Text style={styles.stopArea} numberOfLines={1}>
            {d.area}
          </Text>
          <Ionicons name="star" size={11} color="#F0A93A" style={{ marginLeft: 4 }} />
          <Text style={styles.stopRating}>{d.rating.toFixed(1)}</Text>
        </View>
      </View>

      <View style={styles.stopSide}>
        <View style={styles.durationBadge}>
          <Ionicons name="hourglass-outline" size={11} color={HOME.primary} />
          <Text style={styles.durationText}>{formatDuration(stop.duration, language)}</Text>
        </View>
        <Text style={styles.sideText} numberOfLines={1}>
          {cost === 0 ? t('filter.price.free') : shortPrice(cost)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('trip.viewLocation')}
          hitSlop={8}
          onPress={() => openMap(d)}
          style={styles.mapButton}
        >
          <Ionicons name="navigate" size={13} color={HOME.title} />
        </Pressable>
      </View>
    </Pressable>
  );
}

function MoveButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: IconName;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.moveBtn, disabled && styles.moveBtnOff, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={16} color={HOME.title} />
      <Text style={styles.moveText}>{label}</Text>
    </Pressable>
  );
}

function TravelRow({ label, withLine, icon }: { label: string; withLine: boolean; icon: IconName }) {
  return (
    <View style={styles.timelineRow}>
      <View style={styles.dotCol}>{withLine ? <View style={styles.line} /> : null}</View>
      <View style={styles.travelChip}>
        <Ionicons name={icon} size={13} color={HOME.muted} />
        <Text style={styles.travelText} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </View>
  );
}

function EdgeRow({ time, label, position }: { time: string; label: string; position: 'start' | 'end' }) {
  return (
    <View style={styles.timelineRow}>
      <View style={styles.dotCol}>
        <View style={[styles.line, position === 'start' ? { top: 14 } : { bottom: undefined, height: 14 }]} />
        <View style={styles.edgeDot}>
          <Ionicons name="bed" size={10} color="#FFFFFF" />
        </View>
      </View>
      <Text style={styles.edgeText} numberOfLines={1}>
        <Text style={styles.edgeTime}>{time}</Text>
        {'  '}
        {label}
      </Text>
    </View>
  );
}

function DayCard({
  day,
  index,
  trip,
  onOpen,
  onChange,
}: {
  day: Day;
  index: number;
  trip: Itinerary;
  onOpen: (id: string) => void;
  onChange: (next: Day) => void;
}) {
  const { t, language } = useLanguage();
  const [editing, setEditing] = useState(false);
  const stay = stayOf(trip, day);
  const w = dayWindowOf(day);
  const fits = dayFits(day);
  const icon = VEHICLE_ICON[getVehicle(trip.vehicleId).id];

  return (
    <View style={styles.dayCard}>
      <View style={styles.dayHeader}>
        <View style={styles.dayPill}>
          <Text style={styles.dayPillText}>{t('trip.dayLabel', { n: index + 1 })}</Text>
        </View>
        <Text style={styles.dayTitle} numberOfLines={1}>
          {day.title}
        </Text>
        <IconButton
          icon={editing ? 'checkmark' : 'create-outline'}
          label={editing ? t('itin.editDone') : t('itin.edit')}
          onPress={() => setEditing((v) => !v)}
          active={editing}
        />
      </View>

      <View style={styles.metaRow}>
        <View style={[styles.metaChip, !fits && styles.metaChipBad]}>
          <Ionicons name="time" size={13} color={fits ? HOME.primary : HOME.error} />
          <Text style={[styles.metaText, !fits && { color: HOME.error }]}>
            {t('itin.dayTotal', { time: formatDuration(dayTotalMinutes(day), language) })}
          </Text>
        </View>
        <Text style={styles.metaRange}>
          {formatClock(w.depart, language)} – {formatClock(dayEndMinutes(day), language)}
        </Text>
      </View>

      {editing ? (
        <View style={styles.editPanel}>
          <DaySummary day={day} onChange={onChange} />
        </View>
      ) : !fits ? (
        <Text style={styles.badNote}>{t('itin.tooLong')}</Text>
      ) : null}

      {stay ? <EdgeRow position="start" time={formatClock(w.depart, language)} label={t('itin.leaveFrom', { name: stay.name })} /> : null}

      {day.stops.map((stop, i) => (
        <View key={`${stop.destination.id}-${i}`}>
          {stop.travelMinutes ? (
            <TravelRow
              icon={icon}
              withLine
              label={t(i === 0 ? 'trip.travelFromStay' : 'trip.travel', {
                time: formatDuration(stop.travelMinutes, language),
                km: formatKm(stop.travelKm ?? 0),
              })}
            />
          ) : null}
          <View style={styles.timelineRow}>
            <View style={styles.dotCol}>
              <View
                style={[
                  styles.line,
                  !stay && i === 0 && { top: 12 },
                  !stay && i === day.stops.length - 1 && { bottom: undefined, height: i === 0 ? 0 : 12 },
                ]}
              />
              <View style={styles.dot} />
            </View>
            <View style={styles.stopWrap}>
              <View style={styles.visitRow}>
                <Ionicons name="time-outline" size={13} color={HOME.primary} />
                <Text style={styles.visitText} numberOfLines={1}>
                  {t('itin.visitRange', {
                    from: formatClock(stop.start, language),
                    to: formatClock(stop.start + stop.duration, language),
                  })}
                </Text>
              </View>

              <StopCard stop={stop} trip={trip} onPress={() => onOpen(stop.destination.id)} />
              {editing ? (
                <View style={styles.moveRow}>
                  <MoveButton
                    icon="arrow-up"
                    label={t('itin.moveUp')}
                    disabled={i === 0}
                    onPress={() => onChange(moveStop(day, i, i - 1, stay))}
                  />
                  <MoveButton
                    icon="arrow-down"
                    label={t('itin.moveDown')}
                    disabled={i === day.stops.length - 1}
                    onPress={() => onChange(moveStop(day, i, i + 1, stay))}
                  />
                </View>
              ) : null}
            </View>
          </View>
        </View>
      ))}

      {day.returnMinutes ? (
        <TravelRow
          icon={icon}
          withLine={Boolean(stay)}
          label={t('trip.travelBack', {
            time: formatDuration(day.returnMinutes, language),
            km: formatKm(day.returnKm ?? 0),
          })}
        />
      ) : null}

      {stay ? <EdgeRow position="end" time={formatClock(dayEndMinutes(day), language)} label={t('itin.backAt', { name: stay.name })} /> : null}
    </View>
  );
}

export default function ItineraryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t, language } = useLanguage();
  const trip = useItinerary();

  const [adding, setAdding] = useState(false);
  const [naming, setNaming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(false), 5000);
    return () => clearTimeout(id);
  }, [notice]);

  const replaceDay = (index: number, next: Day) => {
    if (!trip) return;
    updateItinerary({ ...trip, days: trip.days.map((d, k) => (k === index ? next : d)) });
  };

  const startExtend = (choice: AddDaysChoice) => {
    if (!trip) return;
    setAdding(false);
    resetTripDraft();
    const lastStay = stayOf(trip, trip.days[trip.days.length - 1]) ?? trip.stay;
    setTripDraft({
      extend: true,
      moveStay: choice.move,
      days: choice.days,
      travelers: trip.travelers,
      vehicleId: trip.vehicleId,
      departMinutes: choice.depart,
      returnMinutes: choice.end,
      stayId: choice.move ? null : (lastStay?.id ?? null),
      regencyIds: !choice.move && lastStay?.regencyId ? [lastStay.regencyId] : [],
    });
    router.push('/trip-preferences');
  };

  const plan = () => {
    resetTripDraft();
    router.push('/trip-preferences');
  };

  const open = (id: string) => router.push({ pathname: '/destination/[id]', params: { id } });
  const openHistory = () => router.push('/itinerary-history' as never);

  const defaultName = trip
    ? (trip.name ??
      t('hist.defaultName', {
        date: new Date().toLocaleDateString(language === 'id' ? 'id-ID' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
      }))
    : '';

  const save = async (name: string) => {
    setSaving(true);
    setSaveError(null);
    const res = await saveCurrentItinerary(name);
    setSaving(false);
    if (res.ok) {
      setNaming(false);
      setNotice(true);
    } else {
      setSaveError(
        res.reason === 'overflow' ? t('hist.err.overflow') : res.reason === 'server' && res.message ? res.message : t('hist.err.network'),
      );
    }
  };

  const askName = () => {
    setSaveError(null);
    setNaming(true);
  };

  const places = trip ? trip.days.reduce((sum, d) => sum + d.stops.length, 0) : 0;
  const saved = Boolean(trip?.savedAt);

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + NAV_SPACE, flexGrow: 1 }}
      >
        <View style={[styles.pad, styles.header]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.screenTitle} numberOfLines={2}>
              {trip?.name ?? t('itin.title')}
            </Text>
            {trip ? <Text style={styles.screenSub}>{t('itin.subtitle', { days: trip.days.length, places })}</Text> : null}
          </View>
          {trip ? (
            <IconButton icon={saved ? 'bookmark' : 'bookmark-outline'} label={t('hist.save')} onPress={askName} active={saved} />
          ) : null}
          <IconButton icon="time-outline" label={t('hist.open')} onPress={openHistory} />
        </View>

        {!trip ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Ionicons name="calendar" size={34} color={HOME.primary} />
            </View>
            <Text style={styles.emptyTitle}>{t('trip.empty.title')}</Text>
            <Text style={styles.emptyText}>{t('trip.empty.text')}</Text>
            <Pressable accessibilityRole="button" onPress={plan} style={({ pressed }) => [styles.cta, pressed && styles.pressed]}>
              <Text style={styles.ctaText}>{t('trip.empty.cta')}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={openHistory} hitSlop={8}>
              <Text style={styles.linkText}>{t('hist.title')}</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.pad}>
              <Summary trip={trip} />

              {trip.stay ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={trip.stay.name}
                  onPress={() => open((trip.stay as Destination).id)}
                  style={({ pressed }) => [styles.stayCard, pressed && styles.pressed]}
                >
                  <View style={styles.stayIcon}>
                    <Ionicons name="bed" size={18} color={HOME.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stayLabel}>{t('trip.stay')}</Text>
                    <Text style={styles.stayName} numberOfLines={1}>
                      {trip.stay.name} · {trip.stay.area}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={HOME.muted} />
                </Pressable>
              ) : null}
            </View>

            {trip.days.map((day, index) => (
              <DayCard key={index} day={day} index={index} trip={trip} onOpen={open} onChange={(next) => replaceDay(index, next)} />
            ))}

            <View style={[styles.pad, styles.actions]}>
              {notice ? (
                <View style={styles.notice}>
                  <Ionicons name="checkmark-circle" size={18} color={HOME.primary} />
                  <Text style={styles.noticeText}>{t('hist.done')}</Text>
                  <Pressable accessibilityRole="button" onPress={openHistory} hitSlop={8}>
                    <Text style={styles.linkText}>{t('hist.view')}</Text>
                  </Pressable>
                </View>
              ) : null}

              <View style={styles.pair}>
                {trip.days.length < MAX_DAYS ? (
                  <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
                    <Ionicons name="add" size={23} color={HOME.title} />
                    <Text style={styles.secondaryText}>{t('itin.addDays')}</Text>
                  </Pressable>
                ) : null}
                <Pressable accessibilityRole="button" onPress={plan} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
                  <Ionicons name="refresh" size={20} color={HOME.title} />
                  <Text style={styles.secondaryText}>{t('trip.replan')}</Text>
                </Pressable>
              </View>
              {trip.days.length >= MAX_DAYS ? <Text style={styles.badNote}>{t('itin.max')}</Text> : null}
            </View>
          </>
        )}
      </ScrollView>

      {trip ? (
        <>
          <AddDaysSheet
            visible={adding}
            onClose={() => setAdding(false)}
            currentDays={trip.days.length}
            stayName={stayOf(trip, trip.days[trip.days.length - 1])?.name ?? trip.stay?.name}
            onConfirm={startExtend}
          />
          <NameDialog
            visible={naming}
            title={t('hist.saveAs')}
            initial={defaultName}
            confirmLabel={t('hist.confirmSave')}
            busy={saving}
            error={saveError}
            onCancel={() => setNaming(false)}
            onConfirm={save}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: HOME.bg },
  pad: { paddingHorizontal: SIDE, gap: 12 },
  pressed: { opacity: 0.85 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 4 },
  screenTitle: { color: HOME.title, fontSize: 24, lineHeight: 30, fontWeight: '800' },
  screenSub: { color: HOME.body, fontSize: 13, marginTop: 2 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: HOME.border, backgroundColor: HOME.card, alignItems: 'center', justifyContent: 'center' },
  iconBtnOn: { backgroundColor: HOME.primary, borderColor: HOME.primary },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 36, paddingVertical: 40 },
  emptyIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#D7ECE8', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: HOME.title, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  emptyText: { color: HOME.body, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  cta: { marginTop: 8, height: 50, paddingHorizontal: 28, borderRadius: 25, backgroundColor: HOME.dark, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  linkText: { color: HOME.primary, fontSize: 13, fontWeight: '800' },

  summary: { marginTop: 10, padding: 16, borderRadius: 20, backgroundColor: '#C9E2DD', gap: 14 },
  costBlock: { gap: 2 },
  costLabel: { color: HOME.body, fontSize: 12 },
  cost: { color: HOME.title, fontSize: 28, lineHeight: 34, fontWeight: '800' },
  statRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.55)' },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { width: 1, height: 32, backgroundColor: 'rgba(0,0,0,0.08)' },
  statValue: { color: HOME.title, fontSize: 15, fontWeight: '800' },
  statLabel: { color: HOME.body, fontSize: 11 },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  noteText: { flex: 1, color: HOME.body, fontSize: 12, lineHeight: 17 },

  stayCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: HOME.border, backgroundColor: HOME.card },
  stayIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#D7ECE8', alignItems: 'center', justifyContent: 'center' },
  stayLabel: { color: HOME.body, fontSize: 11 },
  stayName: { color: HOME.title, fontSize: 14, fontWeight: '800' },

  dayCard: { marginTop: 16, marginHorizontal: SIDE, padding: 14, borderRadius: 22, backgroundColor: HOME.card, borderWidth: 1, borderColor: HOME.border },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  dayPill: { paddingHorizontal: 14, height: 32, borderRadius: 16, backgroundColor: HOME.primary, alignItems: 'center', justifyContent: 'center' },
  dayPillText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  dayTitle: { flex: 1, color: HOME.title, fontSize: 16, fontWeight: '800' },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: '#D7ECE8' },
  metaChipBad: { backgroundColor: '#FBE3E6' },
  metaText: { color: HOME.title, fontSize: 12, fontWeight: '800' },
  metaRange: { color: HOME.body, fontSize: 12, fontVariant: ['tabular-nums'] },
  editPanel: { marginBottom: 12 },
  durationPanel: { marginTop: 6, paddingHorizontal: 12, borderRadius: 12, backgroundColor: HOME.bg, borderWidth: 1, borderColor: HOME.border },
  badNote: { color: HOME.error, fontSize: 12, fontWeight: '700', marginBottom: 10 },

  timelineRow: { flexDirection: 'row', alignItems: 'flex-start', paddingBottom: 8 },
  visitRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6, minHeight: 18 },
  visitText: { flex: 1, color: HOME.title, fontSize: 12.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  edgeTime: { color: HOME.title, fontWeight: '800', fontVariant: ['tabular-nums'] },
  dotCol: { width: DOT_COL, alignSelf: 'stretch', alignItems: 'center' },
  line: { position: 'absolute', top: 0, bottom: -8, width: 2, backgroundColor: '#B9D6D0' },
  dot: { marginTop: 6, width: 10, height: 10, borderRadius: 5, backgroundColor: HOME.dark },
  edgeDot: { marginTop: 4, width: 14, height: 14, borderRadius: 7, backgroundColor: HOME.primary, alignItems: 'center', justifyContent: 'center' },
  edgeText: { flex: 1, marginTop: 2, color: HOME.title, fontSize: 12.5, fontWeight: '700' },
  stopWrap: { flex: 1 },
  travelChip: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, paddingBottom: 2 },
  travelText: { flexShrink: 1, color: HOME.muted, fontSize: 12 },

  stopCard: { flexDirection: 'row', gap: 10, padding: 8, borderRadius: 14, backgroundColor: HOME.bg, alignItems: 'center' },
  stopBody: { flex: 1, gap: 3 },
  stopName: { color: HOME.title, fontSize: 14, fontWeight: '800' },
  stopCategory: { color: HOME.body, fontSize: 11 },
  stopArea: { flexShrink: 1, color: HOME.body, fontSize: 11 },
  stopRating: { flexShrink: 0, color: HOME.body, fontSize: 11 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  stopSide: { alignItems: 'flex-end', gap: 5 },
  durationBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, height: 22, borderRadius: 11, backgroundColor: '#D7ECE8' },
  durationText: { color: HOME.title, fontSize: 11, fontWeight: '800' },
  sideText: { color: HOME.body, fontSize: 11 },
  mapButton: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#C9E2DD', alignItems: 'center', justifyContent: 'center' },

  actions: { marginTop: 22 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, backgroundColor: '#D7ECE8' },
  noticeText: { flex: 1, color: HOME.title, fontSize: 13, fontWeight: '700' },
  primaryBtn: { height: 52, borderRadius: 26, backgroundColor: HOME.dark, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryBtnSaved: { backgroundColor: '#D7ECE8' },
  primaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  pair: { flexDirection: 'row', gap: 10 },
  secondaryBtn: { flex: 1, height: 48, borderRadius: 24, borderWidth: 1.5, borderColor: HOME.title, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  secondaryText: { color: HOME.title, fontSize: 14, fontWeight: '800' },
  moveRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  moveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: HOME.border,
    backgroundColor: HOME.card,
  },
  moveBtnOff: { opacity: 0.4 },
  moveText: { color: HOME.title, fontSize: 12, fontWeight: '700' },
});
