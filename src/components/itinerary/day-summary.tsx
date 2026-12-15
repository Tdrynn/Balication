/**
 * Kartu pengaturan satu hari: jam berangkat, jam kembali, dan total waktu dari berangkat sampai pulang.
 * Tempat: src/components/itinerary/day-summary.tsx
 *
 * Pemakaian di layar itinerary (per hari):
 *   <DaySummary day={day} onChange={(next) => replaceDay(index, next)} />
 * lalu panggil updateItinerary({ ...itinerary, days: [...] }) dari '@/lib/itinerary'.
 */
import { StyleSheet, Text, View } from 'react-native';

import { HOME } from '@/components/home/home-theme';
import { TimeStepper } from '@/components/itinerary/time-stepper';
import { useLanguage } from '@/context/language';
import { formatClock, formatDuration, type Day } from '@/lib/itinerary';
import {
    DAY_EARLIEST,
    DAY_LATEST,
    MIN_WINDOW,
    dayEndMinutes,
    dayFits,
    dayTotalMinutes,
    dayWindowOf,
    setDepart,
    setReturnAt,
} from '@/lib/trip-planner';

const STEP = 30;

export function DaySummary({ day, onChange }: { day: Day; onChange: (next: Day) => void }) {
    const { t, language } = useLanguage();
    const w = dayWindowOf(day);
    const used = dayTotalMinutes(day);
    const available = w.end - w.depart;
    const fits = dayFits(day);
    const ratio = Math.min(1, available > 0 ? used / available : 0);
    const back = dayEndMinutes(day);

    return (
        <View style={styles.card}>
            <TimeStepper
                label={t('itin.depart')}
                value={formatClock(w.depart, language)}
                onMinus={() => onChange(setDepart(day, w.depart - STEP))}
                onPlus={() => onChange(setDepart(day, w.depart + STEP))}
                minusDisabled={w.depart - STEP < DAY_EARLIEST}
                plusDisabled={w.end - (w.depart + STEP) < MIN_WINDOW}
            />
            <TimeStepper
                label={t('itin.return')}
                value={formatClock(w.end, language)}
                hint={t('itin.returnHint')}
                onMinus={() => onChange(setReturnAt(day, w.end - STEP))}
                onPlus={() => onChange(setReturnAt(day, w.end + STEP))}
                minusDisabled={w.end - STEP - w.depart < MIN_WINDOW}
                plusDisabled={w.end + STEP > DAY_LATEST}
            />

            <View style={styles.bar}>
                <View style={[styles.fill, { width: `${Math.round(ratio * 100)}%` }, !fits && styles.fillOver]} />
            </View>
            <View style={styles.totals}>
                <Text style={styles.total}>{t('itin.total', { time: formatDuration(used, language) })}</Text>
                <Text style={styles.sub}>{t('itin.ofAvailable', { time: formatDuration(available, language) })}</Text>
            </View>
            <Text style={[styles.sub, !fits && styles.over]}>
                {fits ? t('itin.arriveBack', { time: formatClock(back, language) }) : t('itin.overflow', { time: formatClock(back, language) })}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    card: { backgroundColor: HOME.card, borderRadius: 16, borderWidth: 1, borderColor: HOME.border, paddingHorizontal: 14, paddingVertical: 8, gap: 2 },
    bar: { height: 8, borderRadius: 4, backgroundColor: HOME.bg, overflow: 'hidden', marginTop: 8 },
    fill: { height: '100%', borderRadius: 4, backgroundColor: HOME.primary },
    fillOver: { backgroundColor: HOME.error },
    totals: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8 },
    total: { color: HOME.title, fontSize: 15, fontWeight: '800' },
    sub: { color: HOME.muted, fontSize: 12.5, paddingBottom: 6 },
    over: { color: HOME.error, fontWeight: '700' },
});
