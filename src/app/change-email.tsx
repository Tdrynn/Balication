/** Tempat: src/app/change-email.tsx  (rute: /change-email; dibuka dari tombol "Ubah email" di dialog Akun) */
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { AuthScreen, Field, LinkButton, OTP_LENGTH, OtpInput, PrimaryButton, SuccessView, useCountdown } from '@/components/auth/auth-kit';
import { useAuth } from '@/context/auth';
import { useLanguage } from '@/context/language';
import { useOnboarding } from '@/context/onboarding';
import { confirmEmailChange, errorText, requestEmailChange } from '@/lib/password-api';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_SECONDS = 60;

export default function ChangeEmailScreen() {
    const router = useRouter();
    const { t } = useLanguage();
    const { account, signOut } = useAuth();
    const { reset } = useOnboarding();

    const [step, setStep] = useState<'form' | 'code' | 'done'>('form');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const { left, start } = useCountdown(RESEND_SECONDS);

    const run = async (task: () => Promise<void>) => {
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            await task();
        } catch (e) {
            setError(errorText(e, t('auth.forgot.error.network')));
        } finally {
            setBusy(false);
        }
    };

    const send = () => {
        if (!EMAIL.test(email.trim())) return setError(t('auth.forgot.error.email'));
        if (!password) return setError(t('profile.changePassword.error.current'));
        run(async () => {
            await requestEmailChange(email, password);
            setCode('');
            setStep('code');
            start();
        });
    };

    const resend = () =>
        run(async () => {
            await requestEmailChange(email, password);
            start();
        });

    const confirm = () => {
        if (code.length !== OTP_LENGTH) return setError(t('auth.forgot.error.code'));
        run(async () => {
            await confirmEmailChange(email, code);
            setStep('done');
        });
    };

    // Keluar lalu kembali ke onboarding; data akun di aplikasi masih memuat email lama.
    const backToStart = async () => {
        await signOut();
        await reset();
        router.replace('/');
    };

    const back = () => {
        if (step === 'code') {
            setStep('form');
            setError(null);
        } else {
            router.back();
        }
    };

    const form = step === 'form';
    return (
        <AuthScreen
            stepKey={step}
            icon={step === 'done' ? 'checkmark-circle-outline' : form ? 'at-outline' : 'mail-open-outline'}
            title={t('profile.changeEmail')}
            subtitle={
                form ? t('profile.changeEmail.current', { email: account?.email ?? '' }) : step === 'code' ? t('auth.forgot.codeSent', { email: email.trim() }) : undefined
            }
            backLabel={t('common.back')}
            onBack={back}
            step={step === 'done' ? undefined : { current: form ? 1 : 2, total: 2, label: t('auth.step', { current: form ? 1 : 2, total: 2 }) }}
            error={error}
        >
            {form ? (
                <>
                    <Field label={t('profile.changeEmail.new')} icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" placeholder="nama@email.com" />
                    <Field label={t('profile.changeEmail.password')} icon="lock-closed-outline" secret showLabel={t('auth.password.show')} hideLabel={t('auth.password.hide')} value={password} onChangeText={setPassword} returnKeyType="send" onSubmitEditing={send} />
                    <PrimaryButton label={t('auth.forgot.send')} onPress={send} busy={busy} />
                </>
            ) : step === 'code' ? (
                <>
                    <OtpInput value={code} onChange={setCode} error={!!error && code.length === OTP_LENGTH} />
                    <PrimaryButton label={t('profile.changeEmail.confirm')} onPress={confirm} busy={busy} disabled={code.length !== OTP_LENGTH} />
                    <LinkButton label={left > 0 ? t('auth.otp.resendIn', { seconds: left }) : t('auth.forgot.resend')} onPress={resend} disabled={left > 0 || busy} />
                    <LinkButton label={t('auth.otp.changeEmail')} onPress={back} />
                </>
            ) : (
                <SuccessView message={t('profile.changeEmail.success')} buttonLabel={t('profile.changeEmail.signIn')} onPress={backToStart} />
            )}
        </AuthScreen>
    );
}
