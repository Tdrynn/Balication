import { PreferencePicker } from '@/components/preferences/preference-picker';
import { useLanguage } from '@/context/language';
import { usePreferences } from '@/context/preferences';

export default function PreferencesScreen() {
    const { t } = useLanguage();
    const { save } = usePreferences();

    return <PreferencePicker initial={[]} submitLabel={t('pref.next')} onSubmit={save} />;
}