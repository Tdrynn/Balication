/**
 * Atur lama di satu tempat (kelipatan 15 menit, minimal 30, maksimum sesuai jenis tempat).
 * Tempat: src/components/itinerary/stop-duration.tsx
 *
 *   <StopDuration stop={stop} onChange={(m) => replaceDay(index, setStopDuration(day, i, m))} />
 */
import { TimeStepper } from '@/components/itinerary/time-stepper';
import { useLanguage } from '@/context/language';
import { formatDuration, type Stop } from '@/lib/itinerary';
import { MIN_STAY_MINUTES, STAY_STEP, maxStayOf } from '@/lib/trip-planner';

export function StopDuration({ stop, onChange }: { stop: Stop; onChange: (minutes: number) => void }) {
    const { t, language } = useLanguage();
    const max = maxStayOf(stop.destination);
    return (
        <TimeStepper
            label={t('itin.stayFor')}
            value={formatDuration(stop.duration, language)}
            hint={t('itin.stayMax', { time: formatDuration(max, language) })}
            onMinus={() => onChange(stop.duration - STAY_STEP)}
            onPlus={() => onChange(stop.duration + STAY_STEP)}
            minusDisabled={stop.duration <= MIN_STAY_MINUTES}
            plusDisabled={stop.duration >= max}
        />
    );
}
