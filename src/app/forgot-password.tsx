/** Tempat: src/app/forgot-password.tsx  (rute: /forgot-password; dibuka dari "Lupa password?" di halaman login) */
import { useLocalSearchParams, useRouter } from 'expo-router';

import { ResetPasswordFlow } from '@/components/auth/reset-password-flow';
import { useLanguage } from '@/context/language';

export default function ForgotPasswordScreen() {
    const router = useRouter();
    const { t } = useLanguage();
    const params = useLocalSearchParams<{ email?: string }>();

    return (
        <ResetPasswordFlow
            title={t('auth.forgot.title')}
            initialEmail={params.email}
            onExit={() => router.back()}
            finishLabel={t('auth.forgot.backToLogin')}
            onFinish={() => router.replace('/')}
        />
    );
}
