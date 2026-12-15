/**
 * Alur reset password 4 layar dalam satu komponen: email -> kode OTP -> password baru -> selesai.
 * Dipakai oleh "Lupa password" (email diketik) dan "Reset password" di Profil (email dikunci ke email akun).
 * Tempat: src/components/auth/reset-password-flow.tsx
 */
import { useState } from 'react';

import { AuthScreen, Field, LinkButton, OTP_LENGTH, OtpInput, PrimaryButton, SuccessView, useCountdown } from '@/components/auth/auth-kit';
import { useLanguage } from '@/context/language';
import { errorText, forgotPassword, resetPassword, verifyResetCode } from '@/lib/password-api';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_SECONDS = 60; // sama dengan batas server (1 permintaan per menit per email)
const TICKET_MS = 9 * 60 * 1000; // tiket server berlaku 10 menit; app berhenti sedikit lebih awal

type Props = {
    /** Diisi = email dikunci (mis. email akun yang sedang login). Kosong = pengguna mengetik sendiri. */
    lockedEmail?: string;
    title: string;
    onExit: () => void;
    finishLabel: string;
    onFinish: () => void;
    initialEmail?: string;
};

export function ResetPasswordFlow({ lockedEmail, title, onExit, finishLabel, onFinish, initialEmail }: Props) {
    const { t } = useLanguage();

    const [step, setStep] = useState<'email' | 'code' | 'password' | 'done'>('email');
    const [typedEmail, setTypedEmail] = useState(initialEmail ?? '');
    const [code, setCode] = useState('');
    const [ticket, setTicket] = useState<{ token: string; at: number } | null>(null);
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const { left, start } = useCountdown(RESEND_SECONDS);

    const email = (lockedEmail ?? typedEmail).trim();
    const show = t('auth.password.show');
    const hide = t('auth.password.hide');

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

    const backToEmail = (message?: string) => {
        setCode('');
        setTicket(null);
        setPassword('');
        setConfirm('');
        setStep('email');
        setError(message ?? null);
    };

    const sendCode = () => {
        if (!EMAIL.test(email)) return setError(t('auth.forgot.error.email'));
        run(async () => {
            await forgotPassword(email);
            setCode('');
            setStep('code');
            start();
        });
    };

    const resend = () =>
        run(async () => {
            await forgotPassword(email);
            setCode('');
            start();
        });

    const verify = (value: string) => {
        if (value.length !== OTP_LENGTH) return setError(t('auth.forgot.error.code'));
        run(async () => {
            const { resetToken } = await verifyResetCode(email, value);
            setTicket({ token: resetToken, at: Date.now() });
            setStep('password');
        });
    };

    const onCodeChange = (value: string) => {
        setCode(value);
        if (error) setError(null);
        if (value.length === OTP_LENGTH) verify(value); // otomatis diperiksa begitu lengkap
    };

    const submit = () => {
        if (password.length < 6) return setError(t('auth.password.short'));
        if (password !== confirm) return setError(t('auth.password.mismatch'));
        if (!ticket || Date.now() - ticket.at > TICKET_MS) return backToEmail(t('auth.forgot.expired'));
        run(async () => {
            await resetPassword(ticket.token, password);
            setStep('done');
        });
    };

    const back = () => {
        if (step === 'email' || step === 'done') onExit();
        else backToEmail();
    };

    const index = step === 'email' ? 1 : step === 'code' ? 2 : 3;
    const label = t('auth.step', { current: index, total: 3 });

    const heading =
        step === 'email'
            ? { icon: 'lock-closed-outline' as const, title, subtitle: lockedEmail ? t('auth.reset.lockedHint') : t('auth.forgot.subtitle') }
            : step === 'code'
                ? { icon: 'mail-open-outline' as const, title: t('auth.otp.title'), subtitle: t('auth.forgot.codeSent', { email }) }
                : step === 'password'
                    ? { icon: 'key-outline' as const, title: t('auth.forgot.newTitle'), subtitle: t('auth.forgot.newSubtitle') }
                    : { icon: 'checkmark-circle-outline' as const, title: t('auth.forgot.doneTitle'), subtitle: undefined };

    return (
        <AuthScreen
            stepKey={step}
            icon={heading.icon}
            title={heading.title}
            subtitle={heading.subtitle}
            backLabel={t('common.back')}
            onBack={back}
            step={step === 'done' ? undefined : { current: index, total: 3, label }}
            error={error}
        >
            {step === 'email' ? (
                <>
                    <Field
                        label="Email"
                        icon="mail-outline"
                        value={email}
                        onChangeText={setTypedEmail}
                        editable={!lockedEmail}
                        keyboardType="email-address"
                        autoComplete="email"
                        placeholder="nama@email.com"
                        returnKeyType="send"
                        onSubmitEditing={sendCode}
                    />
                    <PrimaryButton label={t('auth.forgot.send')} onPress={sendCode} busy={busy} />
                </>
            ) : step === 'code' ? (
                <>
                    <OtpInput value={code} onChange={onCodeChange} error={!!error} />
                    <PrimaryButton label={t('auth.otp.verify')} onPress={() => verify(code)} busy={busy} disabled={code.length !== OTP_LENGTH} />
                    <LinkButton label={left > 0 ? t('auth.otp.resendIn', { seconds: left }) : t('auth.forgot.resend')} onPress={resend} disabled={left > 0 || busy} />
                    {lockedEmail ? null : <LinkButton label={t('auth.otp.changeEmail')} onPress={() => backToEmail()} />}
                </>
            ) : step === 'password' ? (
                <>
                    <Field label={t('auth.forgot.newPassword')} icon="lock-closed-outline" secret showLabel={show} hideLabel={hide} value={password} onChangeText={setPassword} autoFocus />
                    <Field label={t('auth.forgot.confirmPassword')} icon="shield-checkmark-outline" secret showLabel={show} hideLabel={hide} value={confirm} onChangeText={setConfirm} returnKeyType="done" onSubmitEditing={submit} />
                    <PrimaryButton label={t('auth.forgot.submit')} onPress={submit} busy={busy} />
                </>
            ) : (
                <SuccessView message={t('auth.forgot.success')} buttonLabel={finishLabel} onPress={onFinish} />
            )}
        </AuthScreen>
    );
}
