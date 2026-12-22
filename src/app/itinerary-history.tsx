import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HOME, SIDE } from '@/components/home/home-theme';
import { NameDialog } from '@/components/itinerary/name-dialog';
import { useLanguage } from '@/context/language';
import { useRemote } from '@/hooks/use-remote';
import {
    deleteSavedItinerary,
    fetchSavedItineraries,
    renameSavedItinerary,
    type SavedItinerary,
} from '@/lib/itinerary';
import { ApiError } from '@/lib/http';

function Card({
    item,
    onRename,
    onDelete,
}: {
    item: SavedItinerary;
    onRename: () => void;
    onDelete: () => void;
}) {
    const { t, language } = useLanguage();
    const [open, setOpen] = useState(false);
    const date = new Date(item.savedAt).toLocaleDateString(language === 'id' ? 'id-ID' : 'en-US', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });

    return (
        <View style={styles.card}>
            <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                onPress={() => setOpen((v) => !v)}
                style={styles.head}
            >
                <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.name} numberOfLines={2}>
                        {item.name}
                    </Text>
                    <Text style={styles.meta}>{t('hist.savedOn', { date })}</Text>
                    <Text style={styles.meta}>{t('hist.summary', { days: item.days.length, places: item.placeCount })}</Text>
                </View>
                <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={HOME.muted} />
            </Pressable>

            {open ? (
                <View style={styles.body}>
                    {item.days.map((day, i) => (
                        <View key={i} style={styles.day}>
                            <Text style={styles.dayTitle}>
                                {t('trip.dayLabel', { n: i + 1 })}
                                {day.title ? ` · ${day.title}` : ''}
                            </Text>
                            {day.places.length === 0 ? (
                                <Text style={styles.place}>–</Text>
                            ) : (
                                day.places.map((p, k) => (
                                    <View key={k} style={styles.placeRow}>
                                        <View style={styles.bullet} />
                                        <Text style={styles.place}>{p}</Text>
                                    </View>
                                ))
                            )}
                        </View>
                    ))}
                    <View style={styles.actions}>
                        <Pressable accessibilityRole="button" onPress={onRename} style={styles.action}>
                            <Ionicons name="create-outline" size={16} color={HOME.title} />
                            <Text style={styles.actionText}>{t('hist.rename')}</Text>
                        </Pressable>
                        <Pressable accessibilityRole="button" onPress={onDelete} style={[styles.action, styles.actionDanger]}>
                            <Ionicons name="trash-outline" size={16} color={HOME.error} />
                            <Text style={[styles.actionText, { color: HOME.error }]}>{t('hist.delete')}</Text>
                        </Pressable>
                    </View>
                </View>
            ) : null}
        </View>
    );
}

export default function ItineraryHistoryScreen() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { t } = useLanguage();
    const { data, loading, error, reload } = useRemote(fetchSavedItineraries);

    const [renaming, setRenaming] = useState<SavedItinerary | null>(null);
    const [busy, setBusy] = useState(false);
    const [dialogError, setDialogError] = useState<string | null>(null);

    const msg = (e: unknown) => (e instanceof ApiError ? e.message : t('hist.err.network'));

    const rename = async (name: string) => {
        if (!renaming) return;
        setBusy(true);
        setDialogError(null);
        try {
            await renameSavedItinerary(renaming.id, name);
            setRenaming(null);
            reload();
        } catch (e) {
            setDialogError(msg(e));
        } finally {
            setBusy(false);
        }
    };

    const confirmDelete = (item: SavedItinerary) =>
        Alert.alert(t('hist.deleteTitle'), t('hist.deleteBody', { name: item.name }), [
            { text: t('hist.cancel'), style: 'cancel' },
            {
                text: t('hist.delete'),
                style: 'destructive',
                onPress: async () => {
                    try {
                        await deleteSavedItinerary(item.id);
                        reload();
                    } catch (e) {
                        Alert.alert(t('hist.deleteTitle'), msg(e));
                    }
                },
            },
        ]);

    return (
        <View style={styles.root}>
            <StatusBar style="dark" />
            <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
                <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} hitSlop={10} onPress={() => router.back()} style={styles.back}>
                    <Ionicons name="chevron-back" size={22} color={HOME.title} />
                </Pressable>
                <Text style={styles.barTitle}>{t('hist.title')}</Text>
                <View style={styles.back} />
            </View>

            <ScrollView
                contentContainerStyle={{ paddingHorizontal: SIDE, paddingBottom: insets.bottom + 32, gap: 12, flexGrow: 1 }}
                refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} />}
                showsVerticalScrollIndicator={false}
            >
                {loading && !data ? (
                    <ActivityIndicator style={{ marginTop: 40 }} color={HOME.primary} />
                ) : error && !data ? (
                    <View style={styles.empty}>
                        <Text style={styles.emptyText}>{t('hist.err.network')}</Text>
                        <Pressable accessibilityRole="button" onPress={reload} style={styles.retry}>
                            <Text style={styles.retryText}>{t('hist.retry')}</Text>
                        </Pressable>
                    </View>
                ) : data && data.length === 0 ? (
                    <View style={styles.empty}>
                        <View style={styles.emptyIcon}>
                            <Ionicons name="bookmark-outline" size={32} color={HOME.primary} />
                        </View>
                        <Text style={styles.emptyTitle}>{t('hist.empty.title')}</Text>
                        <Text style={styles.emptyText}>{t('hist.empty.text')}</Text>
                    </View>
                ) : (
                    (data ?? []).map((item) => (
                        <Card key={item.id} item={item} onRename={() => setRenaming(item)} onDelete={() => confirmDelete(item)} />
                    ))
                )}
            </ScrollView>

            <NameDialog
                visible={renaming !== null}
                title={t('hist.rename')}
                initial={renaming?.name ?? ''}
                confirmLabel={t('hist.confirmSave')}
                busy={busy}
                error={dialogError}
                onCancel={() => setRenaming(null)}
                onConfirm={rename}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: HOME.bg },
    bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SIDE - 6, paddingBottom: 12 },
    back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    barTitle: { color: HOME.title, fontSize: 18, fontWeight: '800' },
    card: { backgroundColor: HOME.card, borderRadius: 18, borderWidth: 1, borderColor: HOME.border, overflow: 'hidden' },
    head: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
    name: { color: HOME.title, fontSize: 16, fontWeight: '800' },
    meta: { color: HOME.body, fontSize: 12.5 },
    body: { paddingHorizontal: 16, paddingBottom: 14, gap: 12, borderTopWidth: 1, borderTopColor: HOME.border, paddingTop: 12 },
    day: { gap: 5 },
    dayTitle: { color: HOME.primary, fontSize: 12.5, fontWeight: '800' },
    placeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    bullet: { width: 5, height: 5, borderRadius: 3, backgroundColor: HOME.dark },
    place: { flex: 1, color: HOME.title, fontSize: 13.5 },
    actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
    action: { flex: 1, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: HOME.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    actionDanger: { borderColor: '#F0C9CF' },
    actionText: { color: HOME.title, fontSize: 13, fontWeight: '800' },
    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 30, paddingVertical: 60 },
    emptyIcon: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#D7ECE8', alignItems: 'center', justifyContent: 'center' },
    emptyTitle: { color: HOME.title, fontSize: 18, fontWeight: '800', textAlign: 'center' },
    emptyText: { color: HOME.body, fontSize: 14, lineHeight: 20, textAlign: 'center' },
    retry: { marginTop: 6, height: 44, paddingHorizontal: 24, borderRadius: 22, backgroundColor: HOME.dark, alignItems: 'center', justifyContent: 'center' },
    retryText: { color: '#FFFFFF', fontWeight: '800' },
});
