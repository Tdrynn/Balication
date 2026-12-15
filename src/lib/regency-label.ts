import type { Regency } from '@/lib/regencies';
import type { TranslationKey } from '@/lib/translations';

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

export function regencyLabel(regency: Regency, t: Translate): string {
    return t(regency.id === 'denpasar' ? 'regency.city' : 'regency.regency', {
        name: regency.name,
    });
}