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
