import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cover } from '@/components/destination/cover';
import { HOME, SIDE } from '@/components/home/home-theme';
import { ResultListSkeleton } from '@/components/skeleton';
import { useLanguage } from '@/context/language';
import { localize, shortPrice, type Destination } from '@/lib/destinations';
import type { SortMode } from '@/lib/trip-steps';
import { useWishlist } from '@/lib/wishlist-store';
import Animated from 'react-native-reanimated';
import { ScrollFadeItem, useScrollFade } from '@/components/scroll-fade';

const IMAGE_SIZE = 92;

type Props = {
    step: number;
    totalSteps: number;
    title: string;
    subtitle: string;
    items: Destination[] | null;
    loading: boolean;
    error: string | null;
    onRetry: () => void;
    selectedIds: string[];
    onToggle: (id: string) => void;
    distanceText?: (d: Destination) => string | null;
    sort?: { mode: SortMode; onChange: (m: SortMode) => void; nearLabel: string };
    header?: ReactNode;
    emptyText: string;
    nextLabel: string;
    nextDisabled?: boolean;
    onNext: () => void;
    skipLabel?: string;
    onSkip?: () => void;
    isBlocked?: (d: Destination) => boolean;
    onBlocked?: (d: Destination) => void;
    summary?: ReactNode;
};

export function PickScreen(p: Props) {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { t, language } = useLanguage();
    const wishlist = useWishlist();
    const fade = useScrollFade();

    const renderItem = ({ item }: { item: Destination }) => {
        const checked = p.selectedIds.includes(item.id);
        const wished = wishlist.has(item.id);
        const distance = p.distanceText?.(item) ?? null;
        const blocked = !checked && (p.isBlocked?.(item) ?? false);
        return (
            <ScrollFadeItem fade={fade} style={styles.itemWrap}>

                <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked, disabled: blocked }}
                    onPress={() => (blocked ? p.onBlocked?.(item) : p.onToggle(item.id))}
                    style={[styles.card, checked && styles.cardOn, blocked && styles.cardBlocked]}
                >
                    <Cover uri={item.images[0]} kind={item.kind} width={IMAGE_SIZE} height={IMAGE_SIZE} radius={16} />

                    <View style={styles.body}>
                        <View style={styles.titleRow}>
                            <Text style={styles.name} numberOfLines={1}>
                                {item.name}
                            </Text>
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={wished ? t('card.removeWish') : t('card.addWish')}
                                hitSlop={8}
                                onPress={() => wishlist.toggle(item.id)}
                            >
                                <Ionicons
                                    name={wished ? 'heart' : 'heart-outline'}
                                    size={20}
                                    color={wished ? '#E53935' : HOME.muted}
                                />
                            </Pressable>
                            <View style={[styles.box, checked && styles.boxOn]}>
                                {checked && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                            </View>
                        </View>

                        <View style={styles.row}>
                            <Ionicons name="location" size={12} color={HOME.primary} />
                            <Text style={styles.area} numberOfLines={1}>
                                {item.area}
                            </Text>
                        </View>

                        <View style={styles.pill}>
                            <Text style={styles.pillText} numberOfLines={1}>
                                {localize(item, language).category}
                            </Text>
                        </View>

                        {distance ? (
                            <View style={styles.row}>
                                <Ionicons name="car-outline" size={12} color={HOME.body} />
                                <Text style={styles.area} numberOfLines={1}>
                                    {distance}
                                </Text>
                            </View>
                        ) : null}

                        <View style={styles.bottomRow}>
                            <View style={styles.row}>
                                <Ionicons name="star" size={12} color="#F0A93A" />
                                <Text style={styles.rating}>{item.rating.toFixed(1)}/5</Text>
                                <Text style={styles.price}>
                                    · {item.price === 0 ? t('filter.price.free') : shortPrice(item.price)}
                                    {item.kind === 'Accommodation' ? t('trip.perNight') : ''}
                                </Text>
                            </View>
                            <Pressable
                                accessibilityRole="button"
                                hitSlop={8}
                                onPress={() => router.push({ pathname: '/destination/[id]', params: { id: item.id } })}
                                style={styles.row}
                            >
                                <Text style={styles.detail}>{t('trip.viewDetail')}</Text>
                                <Ionicons name="chevron-forward" size={14} color={HOME.title} />
                            </Pressable>
                        </View>
                    </View>
                </Pressable>
            </ScrollFadeItem>
        );
    };

    const list = (
        <View style={styles.listHeader}>
            {p.header}
            {p.sort ? (
                <View style={styles.sortRow}>
                    {(
                        [
                            { id: 'rating', label: t('trip.sort.rating') },
                            { id: 'near', label: p.sort.nearLabel },
                        ] as { id: SortMode; label: string }[]
                    ).map((o) => {
                        const on = p.sort?.mode === o.id;
                        return (
                            <Pressable
                                key={o.id}
                                accessibilityRole="button"
                                accessibilityState={{ selected: on }}
                                onPress={() => p.sort?.onChange(o.id)}
                                style={[styles.chip, on && styles.chipOn]}
                            >
                                <Text style={[styles.chipText, on && styles.chipTextOn]}>{o.label}</Text>
                            </Pressable>
                        );
                    })}
                </View>
            ) : null}
        </View>
    );

    return (
        <View style={styles.root}>
            <StatusBar style="dark" />

            <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('common.back')}
                    hitSlop={10}
                    onPress={() => router.back()}
                >
                    <Ionicons name="chevron-back" size={26} color={HOME.title} />
                </Pressable>
                <View style={{ flex: 1 }}>
                    <Text style={styles.step}>{t('trip.step', { n: p.step, total: p.totalSteps })}</Text>
                    <Text style={styles.title} numberOfLines={1}>
                        {p.title}
                    </Text>
                    <Text style={styles.subtitle} numberOfLines={2}>
                        {p.subtitle}
                    </Text>
                </View>
            </View>

            <View style={styles.progress}>
                {Array.from({ length: p.totalSteps }, (_, i) => (
                    <View key={i} style={[styles.progressBar, i < p.step && styles.progressBarOn]} />
                ))}
            </View>

            {p.summary ? <View style={styles.sticky}>{p.summary}</View> : null}

            {!p.items && p.loading ? (
                <ResultListSkeleton />
            ) : !p.items ? (
                <View style={styles.state}>
                    <Text style={styles.errorText}>
                        {__DEV__ && p.error ? `${t('common.loadError')} (${p.error})` : t('common.loadError')}
                    </Text>
                    <Pressable onPress={p.onRetry} accessibilityRole="button" hitSlop={8}>
                        <Text style={styles.link}>{t('common.retry')}</Text>
                    </Pressable>
                </View>
            ) : (
                <Animated.FlatList
                    data={p.items}
                    onScroll={fade.onScroll}
                    scrollEventThrottle={16}
                    onLayout={fade.onLayout}
                    keyExtractor={(item) => item.id}
                    renderItem={renderItem}
                    extraData={p.selectedIds}
                    showsVerticalScrollIndicator={false}
                    ListHeaderComponent={list}
                    ListEmptyComponent={<Text style={styles.empty}>{p.emptyText}</Text>}
                    contentContainerStyle={{
                        paddingTop: 6,
                        paddingBottom: insets.bottom + 110,
                    }}
                />
            )}

            <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
                {p.onSkip ? (
                    <Pressable
                        accessibilityRole="button"
                        onPress={p.onSkip}
                        style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
                    >
                        <Text style={styles.skipText}>{p.skipLabel}</Text>
                    </Pressable>
                ) : null}
                <Pressable
                    accessibilityRole="button"
                    disabled={p.nextDisabled}
                    onPress={p.onNext}
                    style={({ pressed }) => [
                        styles.next,
                        p.nextDisabled && styles.nextOff,
                        pressed && styles.pressed,
                    ]}
                >
                    <Text style={styles.nextText}>{p.nextLabel}</Text>
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: HOME.bg },
    top: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: SIDE,
        paddingBottom: 8,
    },
    step: { color: HOME.primary, fontSize: 12, fontWeight: '700' },
    title: { color: HOME.title, fontSize: 22, fontWeight: '800' },
    sticky: { paddingHorizontal: SIDE, paddingTop: 4 },
    subtitle: { color: HOME.body, fontSize: 13 },
    progress: { flexDirection: 'row', gap: 6, paddingHorizontal: SIDE, paddingBottom: 10 },
    progressBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: HOME.border },
    progressBarOn: { backgroundColor: HOME.primary },
    sortRow: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
    chip: {
        paddingHorizontal: 14,
        height: 32,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: HOME.border,
        backgroundColor: HOME.card,
        alignItems: 'center',
        justifyContent: 'center',
    },
    chipOn: { backgroundColor: HOME.primary, borderColor: HOME.primary },
    chipText: { color: HOME.body, fontSize: 12, fontWeight: '600' },
    chipTextOn: { color: '#FFFFFF' },
    card: {
        flexDirection: 'row',
        gap: 12,
        padding: 10,
        borderRadius: 20,
        borderWidth: 1.5,
        borderColor: HOME.border,
        backgroundColor: HOME.card,
    },
    cardOn: { borderColor: HOME.primary },
    cardBlocked: { opacity: 0.45 },
    body: { flex: 1, gap: 4 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    name: { flex: 1, color: HOME.title, fontSize: 15, fontWeight: '800' },
    box: {
        width: 20,
        height: 20,
        borderRadius: 5,
        borderWidth: 1.5,
        borderColor: HOME.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    boxOn: { backgroundColor: HOME.primary },
    row: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    area: { flexShrink: 1, color: HOME.body, fontSize: 11 },
    pill: {
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        height: 20,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: HOME.border,
        justifyContent: 'center',
    },
    pillText: { color: HOME.body, fontSize: 10 },
    bottomRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 2,
    },
    rating: { color: HOME.body, fontSize: 11 },
    price: { color: HOME.muted, fontSize: 11 },
    detail: { color: HOME.title, fontSize: 12, fontWeight: '600' },
    state: { alignItems: 'center', gap: 10, paddingTop: 60, paddingHorizontal: 30 },
    errorText: { color: HOME.error, fontSize: 13, textAlign: 'center' },
    link: { color: HOME.primary, fontSize: 14, fontWeight: '700' },
    itemWrap: { paddingHorizontal: SIDE, paddingBottom: 8 },
    listHeader: { paddingHorizontal: SIDE },
    empty: { paddingTop: 40, paddingHorizontal: SIDE, color: HOME.muted, fontSize: 13, textAlign: 'center' },
    footer: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        flexDirection: 'row',
        gap: 10,
        paddingHorizontal: SIDE,
        paddingTop: 10,
    },
    skip: {
        height: 54,
        paddingHorizontal: 22,
        borderRadius: 27,
        borderWidth: 1.5,
        borderColor: HOME.dark,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: HOME.bg,
    },
    skipText: { color: HOME.dark, fontSize: 15, fontWeight: '700' },
    next: {
        flex: 1,
        height: 54,
        borderRadius: 27,
        backgroundColor: HOME.dark,
        alignItems: 'center',
        justifyContent: 'center',
    },
    nextOff: { opacity: 0.5 },
    pressed: { opacity: 0.85 },
    nextText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
});