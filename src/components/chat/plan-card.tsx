import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { HOME, SIDE } from '@/components/home/home-theme';
import { useLanguage } from '@/context/language';
import type { ChatPlan } from '@/lib/chat-api';
import { fetchDestinations } from '@/lib/destinations';
import { buildItinerary, saveItinerary, useItinerary } from '@/lib/itinerary';

const COPY = {
    id: {
        title: (days: number) => `Usulan itinerary ${days} hari`,
        build: 'Buat itinerary',
        replace: 'Akan menggantikan itinerary Anda saat ini.',
        missing: 'Tempat tidak ditemukan. Coba minta lagi.',
        failed: 'Gagal membuat itinerary. Periksa koneksi lalu coba lagi.',
        unscheduled: (n: number) => `${n} tempat tidak muat dan dilewati; lihat tab Itinerary.`,
    },
    en: {
        title: (days: number) => `Suggested ${days}-day itinerary`,
        build: 'Create itinerary',
        replace: 'This will replace your current itinerary.',
        missing: 'Places not found. Please ask again.',
        failed: 'Could not create the itinerary. Check your connection and try again.',
        unscheduled: (n: number) => `${n} place(s) did not fit and were skipped; see the Itinerary tab.`,
    },
};

/**
 * Kartu di bawah jawaban AI. AI hanya MEMILIH tempat dan jumlah hari; urutan, jam, waktu tempuh, dan biaya
 * disusun oleh perencana aplikasi (buildItinerary), jadi tetap masuk akal secara jarak.
 */
export function PlanCard({ plan }: { plan: ChatPlan }) {
    const router = useRouter();
    const { language } = useLanguage();
    const c = COPY[language === 'id' ? 'id' : 'en'];
    const existing = useItinerary();
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState<string | null>(null);

    const create = async () => {
        if (busy) return;
        setBusy(true);
        setNote(null);
        try {
            const all = await fetchDestinations();
            const chosen = plan.placeIds
                .map((id) => all.find((d) => d.id === id))
                .filter((d): d is NonNullable<typeof d> => Boolean(d));
            if (chosen.length === 0) {
                setNote(c.missing);
                return;
            }
            const result = buildItinerary(chosen, {
                categories: [],
                regencyIds: [],
                budgetId: 'b4',
                days: plan.days,
                travelers: plan.travelers ?? 2,
                selectedIds: chosen.map((d) => d.id),
            });
            saveItinerary(result);
            if (result.unscheduled?.length) setNote(c.unscheduled(result.unscheduled.length));
            router.navigate('/tabs/itinerary' as Href);
        } catch {
            setNote(c.failed);
        } finally {
            setBusy(false);
        }
    };

    return (
        <View style={styles.card}>
            <View style={styles.titleRow}>
                <Ionicons name="calendar-outline" size={18} color={HOME.primary} />
                <Text style={styles.title}>{c.title(plan.days)}</Text>
            </View>

            {plan.places.map((p) => (
                <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    accessibilityLabel={p.name}
                    hitSlop={4}
                    onPress={() => router.push({ pathname: '/destination/[id]', params: { id: p.id } })}
                    style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                >
                    <Ionicons name="location-outline" size={14} color={HOME.muted} />
                    <Text style={styles.place} numberOfLines={1}>
                        {p.name}
                    </Text>
                    <Text style={styles.area} numberOfLines={1}>
                        {p.area}
                    </Text>
                    <Ionicons name="chevron-forward" size={14} color={HOME.muted} />
                </Pressable>
            ))}

            {existing ? <Text style={styles.hint}>{c.replace}</Text> : null}
            {note ? <Text style={styles.hint}>{note}</Text> : null}

            <Pressable
                accessibilityRole="button"
                accessibilityLabel={c.build}
                disabled={busy}
                onPress={create}
                style={({ pressed }) => [styles.button, (pressed || busy) && styles.pressed]}
            >
                {busy ? (
                    <ActivityIndicator color="#FFFFFF" />
                ) : (
                    <Text style={styles.buttonText}>{c.build}</Text>
                )}
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        marginHorizontal: SIDE,
        marginTop: 6,
        marginBottom: 6,
        padding: 14,
        gap: 8,
        borderRadius: 18,
        borderWidth: 1.5,
        borderColor: HOME.border,
        backgroundColor: '#FFFFFF',
    },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { color: HOME.title, fontSize: 14, fontWeight: '800' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    place: { flexShrink: 1, color: HOME.title, fontSize: 13, fontWeight: '600' },
    area: { flex: 1, color: HOME.muted, fontSize: 12 },
    hint: { color: HOME.muted, fontSize: 12 },
    button: {
        marginTop: 4,
        minHeight: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: HOME.dark,
    },
    buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
    pressed: { opacity: 0.8 },
});