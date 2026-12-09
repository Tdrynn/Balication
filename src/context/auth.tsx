/**
 * AuthProvider terhubung ke backend Balication (Supabase Auth di belakangnya).
 * Pengganti src/context/auth.tsx.
 *
 * - Token disimpan di SecureStore (lihat lib/http.ts), BUKAN password.
 * - Sesi disimpan: pengguna langsung masuk sampai menekan Sign Out atau sesi habis.
 * - Data akun (wishlist, preferensi, itinerary) dimuat dari server saat masuk.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';

import { useLanguage } from '@/context/language';
import {
    ApiError,
    api,
    clearTokens,
    hasTokens,
    loadTokens,
    saveTokens,
    setApiLanguage,
    setSessionExpiredHandler,
} from '@/lib/http';
import { bootstrapUserData, clearUserData, loadPrefsCache } from '@/lib/user-data';
import type { TranslationKey } from '@/lib/translations';

const ACCOUNT_KEY = 'auth_account_v2';

export type Account = {
    id: string;
    name: string;
    email: string;
    /** id gambar profil pilihan (lihat components/profile/avatar.tsx); kosong = huruf pertama nama */
    avatar?: string;
};
export type AuthMode = 'login' | 'register';
export type AuthResult = { ok: true } | { ok: false; error: string };

type SignUpData = { name: string; email: string; password: string };
type SignInData = { email: string; password: string };

type AuthState = {
    /** true setelah sesi tersimpan selesai diperiksa */
    loaded: boolean;
    /** akun yang terakhir dipakai di perangkat ini (null = belum pernah) */
    account: Account | null;
    signedIn: boolean;
    mode: AuthMode;
    setMode: (mode: AuthMode) => void;
    signUp: (data: SignUpData) => Promise<AuthResult>;
    signIn: (data: SignInData) => Promise<AuthResult>;
    signOut: () => Promise<void>;
    updateAccount: (patch: Partial<Pick<Account, 'name' | 'avatar'>>) => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

type ServerUser = { id: string; name: string; email: string; avatar?: string | null };
type AuthPayload = { user: ServerUser; accessToken: string; refreshToken: string };

const toAccount = (u: ServerUser): Account => ({
    id: u.id,
    name: u.name,
    email: u.email,
    avatar: u.avatar ?? undefined,
});

function parseAccount(raw: string | null): Account | null {
    if (!raw) return null;
    try {
        const v = JSON.parse(raw);
        if (typeof v?.id === 'string' && typeof v?.name === 'string' && typeof v?.email === 'string') {
            return { id: v.id, name: v.name, email: v.email, avatar: typeof v.avatar === 'string' ? v.avatar : undefined };
        }
    } catch {
        // rusak: anggap kosong
    }
    return null;
}

const saveAccount = (account: Account) =>
    AsyncStorage.setItem(ACCOUNT_KEY, JSON.stringify(account)).catch(() => {
        // tidak fatal
    });

export function AuthProvider({ children }: { children: ReactNode }) {
    const { language, t } = useLanguage();
    const [loaded, setLoaded] = useState(false);
    const [account, setAccount] = useState<Account | null>(null);
    const [signedIn, setSignedIn] = useState(false);
    const [mode, setMode] = useState<AuthMode>('register');

    // Header Accept-Language mengikuti bahasa aplikasi (deskripsi destinasi, pesan server)
    useEffect(() => {
        setApiLanguage(language);
    }, [language]);

    // t terbaru tanpa membuat callback di bawah berubah-ubah
    const tRef = useRef(t);
    useEffect(() => {
        tRef.current = t;
    }, [t]);

    const message = useCallback((e: unknown): string => {
        const tr = tRef.current;
        if (e instanceof ApiError) {
            const map: Record<string, TranslationKey> = {
                EMAIL_TAKEN: 'api.error.emailTaken',
                INVALID_CREDENTIALS: 'api.error.invalidCredentials',
                EMAIL_CONFIRMATION_REQUIRED: 'api.error.confirmEmail',
                EMAIL_NOT_CONFIRMED: 'api.error.confirmEmail',
                RATE_LIMITED: 'api.error.rateLimited',
                VALIDATION: 'api.error.validation',
                NETWORK: 'api.error.network',
                NO_API_URL: 'api.error.network',
            };
            const key = map[e.code];
            if (key) return tr(key);
        }
        return tr('api.error.generic');
    }, []);

    const startSession = useCallback(async (payload: AuthPayload) => {
        await saveTokens(payload.accessToken, payload.refreshToken);
        const next = toAccount(payload.user);
        await saveAccount(next);
        // Muat data akun SEBELUM masuk, supaya wishlist/preferensi tidak "berkedip" kosong
        await bootstrapUserData(next.id);
        setAccount(next);
        setSignedIn(true);
    }, []);

    const endSession = useCallback(async () => {
        await clearTokens();
        clearUserData();
        setSignedIn(false);
        setMode('login');
    }, []);

    // Sesi berakhir di tengah pemakaian (refresh token ditolak) -> kembali ke Login
    useEffect(() => {
        setSessionExpiredHandler(() => {
            endSession();
        });
        return () => setSessionExpiredHandler(null);
    }, [endSession]);

    // Pulihkan sesi saat aplikasi dibuka
    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const [raw] = await Promise.all([AsyncStorage.getItem(ACCOUNT_KEY), loadTokens(), loadPrefsCache()]);
                if (!active) return;
                const saved = parseAccount(raw);
                setAccount(saved);
                setMode(saved ? 'login' : 'register');

                if (!hasTokens() || !saved) return;

                try {
                    const me = await api<ServerUser>('/me', { timeoutMs: 8000 });
                    if (!active) return;
                    const fresh = toAccount(me);
                    setAccount(fresh);
                    saveAccount(fresh);
                } catch (e) {
                    // 401 yang tak bisa dipulihkan sudah ditangani handler (kembali ke Login)
                    if (e instanceof ApiError && e.status !== 0 && e.code === 'UNAUTHORIZED') return;
                    // Server mati / offline: tetap masuk memakai data tersimpan
                }
                if (!active || !hasTokens()) return;
                setSignedIn(true);
                bootstrapUserData(saved.id); // di latar belakang, tidak memblokir layar
            } finally {
                if (active) setLoaded(true);
            }
        })();
        return () => {
            active = false;
        };
    }, []);

    const signUp = useCallback(
        async (data: SignUpData): Promise<AuthResult> => {
            try {
                const payload = await api<AuthPayload>('/auth/register', {
                    method: 'POST',
                    auth: false,
                    body: { name: data.name.trim(), email: data.email.trim(), password: data.password },
                });
                await startSession(payload);
                return { ok: true };
            } catch (e) {
                return { ok: false, error: message(e) };
            }
        },
        [startSession, message],
    );

    const signIn = useCallback(
        async (data: SignInData): Promise<AuthResult> => {
            try {
                const payload = await api<AuthPayload>('/auth/login', {
                    method: 'POST',
                    auth: false,
                    body: { email: data.email.trim(), password: data.password },
                });
                await startSession(payload);
                return { ok: true };
            } catch (e) {
                return { ok: false, error: message(e) };
            }
        },
        [startSession, message],
    );

    const signOut = useCallback(async () => {
        api('/auth/logout', { method: 'POST', timeoutMs: 4000 }).catch(() => {
            // tidak fatal: token dibuang dari perangkat apa pun hasilnya
        });
        await endSession();
    }, [endSession]);

    const updateAccount = useCallback(
        async (patch: Partial<Pick<Account, 'name' | 'avatar'>>) => {
            if (!account) return;
            const previous = account;
            const next: Account = { ...account, ...patch };
            setAccount(next); // langsung terlihat
            saveAccount(next);
            try {
                await api('/me', { method: 'PATCH', body: patch });
            } catch {
                // gagal tersimpan di server: kembalikan agar tidak menipu pengguna
                setAccount(previous);
                saveAccount(previous);
            }
        },
        [account],
    );

    const value = useMemo(
        () => ({ loaded, account, signedIn, mode, setMode, signUp, signIn, signOut, updateAccount }),
        [loaded, account, signedIn, mode, signUp, signIn, signOut, updateAccount],
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth harus dipakai di dalam <AuthProvider>');
    return ctx;
}
