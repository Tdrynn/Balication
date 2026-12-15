/**
 * Komponen bersama layar Lupa password, Ubah email, dan Ubah password.
 * Hanya memakai Animated bawaan React Native (tanpa paket tambahan).
 * Tempat: src/components/auth/auth-kit.tsx
 */
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type ComponentProps,
    type ComponentRef,
    type ReactNode,
} from 'react';
import {
    ActivityIndicator,
    Animated,
    Easing,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
    type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HOME, SIDE } from '@/components/home/home-theme';
import { errorHaptic } from '@/lib/feedback';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Panjang kode OTP; samakan dengan "Email OTP Length" di Supabase (proyek ini 8). */
export const OTP_LENGTH = 6;

/* ------------------------------------------------------------------ */
/* Animasi kecil                                                       */
/* ------------------------------------------------------------------ */

/** Muncul pelan dari bawah. Diulang setiap `key` berubah (mis. pindah langkah). */
function useEnter(key: string, delay = 0) {
    const v = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        v.setValue(0);
        Animated.timing(v, {
            toValue: 1,
            duration: 340,
            delay,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start();
    }, [key, delay, v]);
    return {
        opacity: v,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
    };
}

/** Getar kiri-kanan, dipakai saat ada kesalahan. */
function useShake() {
    const x = useRef(new Animated.Value(0)).current;
    const shake = useCallback(() => {
        errorHaptic();
        Animated.sequence([
            Animated.timing(x, { toValue: 8, duration: 50, useNativeDriver: true }),
            Animated.timing(x, { toValue: -8, duration: 70, useNativeDriver: true }),
            Animated.timing(x, { toValue: 5, duration: 60, useNativeDriver: true }),
            Animated.timing(x, { toValue: 0, duration: 50, useNativeDriver: true }),
        ]).start();
    }, [x]);
    return { style: { transform: [{ translateX: x }] }, shake };
}

/** Hitung mundur untuk tombol "kirim ulang". */
export function useCountdown(seconds = 60) {
    const [left, setLeft] = useState(0);
    useEffect(() => {
        if (left <= 0) return;
        const id = setTimeout(() => setLeft((n) => n - 1), 1000);
        return () => clearTimeout(id);
    }, [left]);
    return { left, start: () => setLeft(seconds) };
}

/* ------------------------------------------------------------------ */
/* Kerangka layar                                                      */
/* ------------------------------------------------------------------ */

type ScreenProps = {
    title: string;
    subtitle?: string;
    icon: IconName;
    onBack: () => void;
    backLabel: string;
    /** Indikator langkah di kanan atas. Sembunyikan dengan tidak mengisinya. */
    step?: { current: number; total: number; label: string };
    /** Berubah setiap pindah langkah supaya isinya beranimasi lagi. */
    stepKey: string;
    /** Teks kesalahan; kartu bergetar setiap kali nilai baru muncul. */
    error?: string | null;
    children: ReactNode;
};

export function AuthScreen({ title, subtitle, icon, onBack, backLabel, step, stepKey, error, children }: ScreenProps) {
    const insets = useSafeAreaInsets();
    const enter = useEnter(stepKey);
    const hero = useRef(new Animated.Value(0)).current;
    const { style: shakeStyle, shake } = useShake();

    useEffect(() => {
        hero.setValue(0);
        Animated.spring(hero, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }).start();
    }, [stepKey, hero]);

    useEffect(() => {
        if (error) shake();
    }, [error, shake]);

    return (
        <View style={styles.root}>
            <StatusBar style="dark" />
            <View pointerEvents="none" style={styles.blobA} />
            <View pointerEvents="none" style={styles.blobB} />

            <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <ScrollView
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: insets.bottom + 32 }}
                >
                    <View style={styles.top}>
                        <Pressable accessibilityRole="button" accessibilityLabel={backLabel} hitSlop={10} onPress={onBack} style={styles.back}>
                            <Ionicons name="chevron-back" size={22} color={HOME.title} />
                        </Pressable>
                        {step ? <StepProgress {...step} /> : <View />}
                    </View>

                    <Animated.View style={[styles.head, enter]}>
                        <Animated.View style={[styles.hero, { transform: [{ scale: hero.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
                            <View style={styles.heroTint} />
                            <Ionicons name={icon} size={34} color={HOME.primary} />
                        </Animated.View>
                        <Text style={styles.title}>{title}</Text>
                        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
                    </Animated.View>

                    <Animated.View style={[styles.card, shakeStyle, enter]}>
                        {children}
                        {error ? (
                            <View style={styles.errorBox} accessibilityLiveRegion="polite">
                                <Ionicons name="alert-circle" size={16} color={HOME.error} />
                                <Text style={styles.errorText}>{error}</Text>
                            </View>
                        ) : null}
                    </Animated.View>
                </ScrollView>
            </KeyboardAvoidingView>
        </View>
    );
}

function StepProgress({ current, total, label }: { current: number; total: number; label: string }) {
    const fill = useRef(new Animated.Value(current / total)).current;
    useEffect(() => {
        Animated.timing(fill, { toValue: current / total, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    }, [current, total, fill]);
    return (
        <View style={styles.progressWrap} accessibilityLabel={label}>
            <Text style={styles.progressText}>{label}</Text>
            <View style={styles.progressTrack}>
                <Animated.View style={[styles.progressFill, { width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
            </View>
        </View>
    );
}

/* ------------------------------------------------------------------ */
/* Kolom isian                                                         */
/* ------------------------------------------------------------------ */

type FieldProps = TextInputProps & {
    label: string;
    icon: IconName;
    /** Kolom password: tampil titik-titik dengan tombol mata. */
    secret?: boolean;
    showLabel?: string;
    hideLabel?: string;
};

export function Field({ label, icon, secret, showLabel, hideLabel, style: _style, ...input }: FieldProps) {
    const [focused, setFocused] = useState(false);
    const [visible, setVisible] = useState(false);
    return (
        <View style={styles.fieldWrap}>
            <Text style={styles.label}>{label}</Text>
            <View style={[styles.field, focused && styles.fieldFocus, input.editable === false && styles.fieldLocked]}>
                <Ionicons name={icon} size={18} color={focused ? HOME.primary : HOME.muted} />
                <TextInput
                    {...input}
                    secureTextEntry={secret && !visible}
                    autoCapitalize="none"
                    autoCorrect={false}
                    onFocus={(e) => {
                        setFocused(true);
                        input.onFocus?.(e);
                    }}
                    onBlur={(e) => {
                        setFocused(false);
                        input.onBlur?.(e);
                    }}
                    placeholderTextColor={HOME.muted}
                    style={styles.input}
                />
                {secret ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={visible ? hideLabel : showLabel} hitSlop={10} onPress={() => setVisible((v) => !v)}>
                        <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={HOME.muted} />
                    </Pressable>
                ) : null}
            </View>
        </View>
    );
}

/* ------------------------------------------------------------------ */
/* Kode OTP berkotak                                                   */
/* ------------------------------------------------------------------ */

export function OtpInput({
    value,
    onChange,
    error,
    length = OTP_LENGTH,
    autoFocus = true,
}: {
    value: string;
    onChange: (next: string) => void;
    error?: boolean;
    length?: number;
    autoFocus?: boolean;
}) {
    const ref = useRef<ComponentRef<typeof TextInput> | null>(null);
    const [focused, setFocused] = useState(autoFocus);
    const pops = useRef(Array.from({ length }, () => new Animated.Value(1))).current;
    const caret = useRef(new Animated.Value(1)).current;
    const previous = useRef(value.length);

    // kursor berkedip
    useEffect(() => {
        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(caret, { toValue: 0, duration: 520, useNativeDriver: true }),
                Animated.timing(caret, { toValue: 1, duration: 520, useNativeDriver: true }),
            ]),
        );
        loop.start();
        return () => loop.stop();
    }, [caret]);

    // kotak yang baru terisi "membal" sedikit
    useEffect(() => {
        if (value.length > previous.current) {
            const box = pops[Math.min(value.length, length) - 1];
            box?.setValue(0.82);
            Animated.spring(box, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
        }
        previous.current = value.length;
    }, [value, length, pops]);

    const active = Math.min(value.length, length - 1);
    const compact = length > 6;

    return (
        <Pressable onPress={() => ref.current?.focus()} accessibilityLabel={`Kode ${length} digit`}>
            <View style={[styles.otpRow, compact && styles.otpRowCompact]}>
                {Array.from({ length }, (_, i) => {
                    const digit = value[i] ?? '';
                    const isActive = focused && i === active && !error;
                    return (
                        <Animated.View
                            key={i}
                            style={[
                                styles.otpBox,
                                compact && styles.otpBoxCompact,
                                digit ? styles.otpFilled : null,
                                isActive && styles.otpActive,
                                error && styles.otpError,
                                { transform: [{ scale: pops[i] }] },
                            ]}
                        >
                            {digit ? (
                                <Text style={[styles.otpDigit, compact && styles.otpDigitCompact]}>{digit}</Text>
                            ) : isActive && value.length === i ? (
                                <Animated.View style={[styles.otpCaret, { opacity: caret }]} />
                            ) : null}
                        </Animated.View>
                    );
                })}
            </View>
            <TextInput
                ref={ref}
                value={value}
                onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, length))}
                keyboardType="number-pad"
                maxLength={length}
                autoFocus={autoFocus}
                textContentType="oneTimeCode"
                autoComplete="sms-otp"
                caretHidden
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                style={styles.otpHidden}
            />
        </Pressable>
    );
}

/* ------------------------------------------------------------------ */
/* Tombol & elemen kecil                                               */
/* ------------------------------------------------------------------ */

export function PrimaryButton({ label, onPress, busy, disabled }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean }) {
    const scale = useRef(new Animated.Value(1)).current;
    const to = (v: number) => Animated.spring(scale, { toValue: v, friction: 7, tension: 200, useNativeDriver: true }).start();
    const off = busy || disabled;
    return (
        <Animated.View style={{ transform: [{ scale }] }}>
            <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !!off, busy: !!busy }}
                disabled={off}
                onPress={onPress}
                onPressIn={() => to(0.97)}
                onPressOut={() => to(1)}
                style={[styles.button, off && styles.buttonOff]}
            >
                {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>{label}</Text>}
            </Pressable>
        </Animated.View>
    );
}

export function LinkButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
    return (
        <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} hitSlop={8} style={styles.linkWrap}>
            <Text style={[styles.link, disabled && styles.linkOff]}>{label}</Text>
        </Pressable>
    );
}

/** Tampilan berhasil: lingkaran centang yang membal. */
export function SuccessView({ message, buttonLabel, onPress }: { message: string; buttonLabel: string; onPress: () => void }) {
    const pop = useRef(new Animated.Value(0)).current;
    const text = useEnter('success', 220);
    useEffect(() => {
        Animated.spring(pop, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }).start();
    }, [pop]);
    return (
        <View style={styles.success}>
            <Animated.View style={[styles.successCircle, { transform: [{ scale: pop }] }]}>
                <Ionicons name="checkmark" size={44} color="#FFFFFF" />
            </Animated.View>
            <Animated.View style={[styles.successBody, text]}>
                <Text style={styles.successText}>{message}</Text>
                <PrimaryButton label={buttonLabel} onPress={onPress} />
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    root: { flex: 1, backgroundColor: HOME.bg },
    blobA: { position: 'absolute', top: -90, right: -70, width: 240, height: 240, borderRadius: 120, backgroundColor: HOME.primary, opacity: 0.08 },
    blobB: { position: 'absolute', bottom: -110, left: -90, width: 260, height: 260, borderRadius: 130, backgroundColor: HOME.primary, opacity: 0.06 },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SIDE },
    back: { width: 40, height: 40, borderRadius: 20, backgroundColor: HOME.card, borderWidth: 1, borderColor: HOME.border, alignItems: 'center', justifyContent: 'center' },
    progressWrap: { alignItems: 'flex-end', gap: 6 },
    progressText: { color: HOME.muted, fontSize: 12, fontWeight: '600' },
    progressTrack: { width: 96, height: 5, borderRadius: 3, backgroundColor: HOME.border, overflow: 'hidden' },
    progressFill: { height: 5, borderRadius: 3, backgroundColor: HOME.primary },
    head: { alignItems: 'center', paddingHorizontal: SIDE + 8, marginTop: 18 },
    hero: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    heroTint: { ...StyleSheet.absoluteFill, backgroundColor: HOME.primary, opacity: 0.12 },
    title: { marginTop: 16, color: HOME.title, fontSize: 26, fontWeight: '800', textAlign: 'center' },
    subtitle: { marginTop: 8, color: HOME.body, fontSize: 14, lineHeight: 21, textAlign: 'center' },
    card: {
        marginHorizontal: SIDE,
        marginTop: 24,
        padding: 20,
        gap: 14,
        borderRadius: 26,
        backgroundColor: HOME.card,
        borderWidth: 1,
        borderColor: HOME.border,
        shadowColor: '#0B2B28',
        shadowOpacity: 0.07,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
        elevation: 3,
    },
    errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, backgroundColor: 'rgba(239, 91, 79, 0.1)' },
    errorText: { flex: 1, color: HOME.error, fontSize: 13, lineHeight: 18 },

    fieldWrap: { gap: 7 },
    label: { color: HOME.title, fontSize: 13, fontWeight: '700' },
    field: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1.5, borderColor: HOME.border, backgroundColor: HOME.bg },
    fieldLocked: { opacity: 0.65 },
    fieldFocus: { borderColor: HOME.primary, backgroundColor: HOME.card },
    input: { flex: 1, height: '100%', color: HOME.title, fontSize: 15 },

    otpRow: { flexDirection: 'row', gap: 8 },
    otpRowCompact: { gap: 5 },
    otpBox: { flex: 1, height: 58, borderRadius: 14, borderWidth: 1.5, borderColor: HOME.border, backgroundColor: HOME.bg, alignItems: 'center', justifyContent: 'center' },
    otpBoxCompact: { height: 52, borderRadius: 12 },
    otpDigitCompact: { fontSize: 20 },
    otpFilled: { backgroundColor: HOME.card, borderColor: HOME.primary },
    otpActive: { borderColor: HOME.primary, backgroundColor: HOME.card },
    otpError: { borderColor: HOME.error },
    otpDigit: { color: HOME.title, fontSize: 24, fontWeight: '800' },
    otpCaret: { width: 2, height: 24, borderRadius: 1, backgroundColor: HOME.primary },
    otpHidden: { position: 'absolute', opacity: 0, width: 1, height: 1 },

    button: { height: 54, borderRadius: 27, backgroundColor: HOME.dark, alignItems: 'center', justifyContent: 'center' },
    buttonOff: { opacity: 0.5 },
    buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
    linkWrap: { alignSelf: 'center', paddingVertical: 4 },
    link: { color: HOME.primary, fontSize: 14, fontWeight: '700' },
    linkOff: { color: HOME.muted },

    success: { alignItems: 'center', gap: 18, paddingVertical: 8 },
    successCircle: { width: 84, height: 84, borderRadius: 42, backgroundColor: HOME.primary, alignItems: 'center', justifyContent: 'center' },
    successBody: { alignSelf: 'stretch', gap: 18 },
    successText: { color: HOME.body, fontSize: 15, lineHeight: 22, textAlign: 'center' },
});
