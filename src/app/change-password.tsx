import { useRouter } from 'expo-router';

import { ResetPasswordFlow } from '@/components/auth/reset-password-flow';
import { useAuth } from '@/context/auth';
import { useLanguage } from '@/context/language';

export default function ChangePasswordScreen() {
    const router = useRouter();
    const { t } = useLanguage();
    const { account } = useAuth();

    return (
        <ResetPasswordFlow
            lockedEmail={account?.email ?? ''}
            title={t('profile.changePassword')}
            onExit={() => router.back()}
            finishLabel={t('common.back')}
            onFinish={() => router.back()}
        />
    );
}
