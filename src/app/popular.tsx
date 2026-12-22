import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HOME, SIDE } from '@/components/home/home-theme';
import { ResultCard } from '@/components/search/result-card';
import { ResultListSkeleton } from '@/components/skeleton';
import { useLanguage } from '@/context/language';
import { useRemote } from '@/hooks/use-remote';
import { normalize, type Destination } from '@/lib/destinations';
import { api } from '@/lib/http';
import { useWishlist } from '@/lib/wishlist-store';
import Animated from 'react-native-reanimated';
import { ScrollFadeItem, useScrollFade } from '@/components/scroll-fade';

async function fetchAllPopular(signal: AbortSignal): Promise<Destination[]> {
    const json = await api<unknown>('/destinations/popular?limit=50', { auth: false, signal });
    const list = Array.isArray(json)
        ? json
        : Array.isArray((json as { data?: unknown }).data)
            ? (json as { data: unknown[] }).data
            : [];
    return list.map(normalize).filter((d): d is Destination => d !== null);
}

export default function PopularScreen() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { t } = useLanguage();
    const wishlist = useWishlist();
    const { data, loading, error, reload } = useRemote(fetchAllPopular);
    const fade = useScrollFade();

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
                <Text style={styles.title} numberOfLines={1}>
                    {t('home.popular')}
                </Text>
            </View>

            {!data && loading ? (
                <ResultListSkeleton />
            ) : !data ? (
                <View style={styles.state}>
                    <Text style={styles.errorText}>
                        {__DEV__ && error ? `${t('common.loadError')} (${error})` : t('common.loadError')}
                    </Text>
                    <Pressable onPress={reload} accessibilityRole="button" hitSlop={8}>
                        <Text style={styles.link}>{t('common.retry')}</Text>
                    </Pressable>
                </View>
            ) : (
                <Animated.FlatList
                    data={data}
                    onScroll={fade.onScroll}
                    scrollEventThrottle={16}
                    onLayout={fade.onLayout}
                    keyExtractor={(item) => item.id}
                    showsVerticalScrollIndicator={false}
                    ListHeaderComponent={
                        <Text style={styles.count}>
                            {t(data.length === 1 ? 'wishlist.count.one' : 'wishlist.count.other', { count: data.length })}
                        </Text>
                    }
                    ListEmptyComponent={<Text style={styles.empty}>{t('home.popular.empty')}</Text>}
                    contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
                    renderItem={({ item }) => (
                        <ScrollFadeItem fade={fade} style={styles.item}>
                            <ResultCard
                                destination={item}
                                wished={wishlist.has(item.id)}
                                onPress={() => router.push({ pathname: '/destination/[id]', params: { id: item.id } })}
                                onToggleWish={() => wishlist.toggle(item.id)}
                            />
                        </ScrollFadeItem>
                    )}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: HOME.bg,
    },
    top: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: SIDE,
        paddingBottom: 12,
    },
    title: {
        flex: 1,
        color: HOME.title,
        fontSize: 22,
        fontWeight: '800',
    },
    count: {
        paddingHorizontal: SIDE,
        paddingBottom: 14,
        color: HOME.primary,
        fontSize: 13,
        fontWeight: '600',
    },
    item: {
        paddingHorizontal: SIDE,
        paddingBottom: 8,
    },
    state: {
        alignItems: 'center',
        gap: 10,
        paddingTop: 60,
        paddingHorizontal: 30,
    },
    errorText: {
        color: HOME.error,
        fontSize: 13,
        textAlign: 'center',
    },
    link: {
        color: HOME.primary,
        fontSize: 14,
        fontWeight: '700',
    },
    empty: {
        paddingHorizontal: SIDE + 10,
        paddingTop: 30,
        color: HOME.muted,
        fontSize: 13,
        lineHeight: 19,
        textAlign: 'center',
    },
});