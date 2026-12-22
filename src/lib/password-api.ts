import { ApiError, api } from '@/lib/http';

export const errorText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

export const forgotPassword = (email: string) =>
    api<void>('/auth/forgot-password', { method: 'POST', auth: false, body: { email: email.trim() } });

export const verifyResetCode = (email: string, code: string) =>
    api<{ resetToken: string }>('/auth/verify-reset-code', {
        method: 'POST',
        auth: false,
        body: { email: email.trim(), code: code.trim() },
    });

export const resetPassword = (resetToken: string, newPassword: string) =>
    api<void>('/auth/reset-password', { method: 'POST', auth: false, body: { resetToken, newPassword } });

export const requestEmailChange = (newEmail: string, password: string) =>
    api<void>('/me/email/request', { method: 'POST', body: { newEmail: newEmail.trim(), password } });

export const confirmEmailChange = (newEmail: string, code: string) =>
    api<void>('/me/email/confirm', { method: 'POST', body: { newEmail: newEmail.trim(), code: code.trim() } });
