import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    FlatList,
    Image,
    StyleSheet,
    Text,
    View,
    useWindowDimensions,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
} from 'react-native';

import { HOME, SIDE } from '@/components/home/home-theme';
import { useLanguage } from '@/context/language';
import { useNews, type NewsItem } from '@/lib/news-api';

const INTERVAL_MS = 5000;
const ASPECT = 2;

function isLight(hex: string): boolean {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5;
}

export function NewsCarousel() {
    const { width } = useWindowDimensions();
    const { language } = useLanguage();
    const { items } = useNews();
    const [index, setIndex] = useState(0);
    const listRef = useRef<FlatList<NewsItem>>(null);
    const touching = useRef(false);

    const cardWidth = width - SIDE * 2;
    const cardHeight = cardWidth / ASPECT;

    const goTo = useCallback((next: number) => {
        listRef.current?.scrollToOffset({ offset: next * width, animated: true });
    }, [width]);

    useEffect(() => {
        if (items.length < 2) return;
        const timer = setInterval(() => {
            if (touching.current) return;
            goTo((index + 1) % items.length);
        }, INTERVAL_MS);
        return () => clearInterval(timer);
    }, [index, items.length, goTo]);

    useEffect(() => {
        setIndex(0);
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
    }, [items]);

    const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        touching.current = false;
        setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
    };

    return (
        <View>
            <FlatList
                ref={listRef}
                data={items}
                keyExtractor={(n) => n.id}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onScrollBeginDrag={() => {
                    touching.current = true;
                }}
                onMomentumScrollEnd={onEnd}
                getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
                renderItem={({ item }) => {
                    const text = language === 'id' ? item.textId : item.textEn;
                    const dark = !item.imageUrl && isLight(item.gradientFrom) && isLight(item.gradientTo);
                    return (
                        <View style={{ width, paddingHorizontal: SIDE }}>
                            <View style={[styles.card, { height: cardHeight }]}>
                                {item.imageUrl ? (
                                    <>
                                        <Image source={{ uri: item.imageUrl }} resizeMode="cover" style={StyleSheet.absoluteFill} />
                                        <View style={[StyleSheet.absoluteFill, styles.shade]} />
                                    </>
                                ) : (
                                    <LinearGradient
                                        colors={[item.gradientFrom, item.gradientTo]}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={StyleSheet.absoluteFill}
                                    />
                                )}
                                <Text style={[styles.text, dark && styles.textDark]} numberOfLines={4}>
                                    {text}
                                </Text>
                            </View>
                        </View>
                    );
                }}
            />
            {items.length > 1 ? (
                <View style={styles.dots}>
                    {items.map((n, i) => (
                        <View key={n.id} style={[styles.dot, i === index && styles.dotOn]} />
                    ))}
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        borderRadius: 28,
        overflow: 'hidden',
        padding: 18,
        backgroundColor: HOME.dark,
    },
    shade: { backgroundColor: 'rgba(0, 0, 0, 0.32)' },
    text: { color: '#FFFFFF', fontSize: 24, lineHeight: 30, fontWeight: '800' },
    textDark: { color: '#0F2A28' },
    dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 10 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: HOME.border },
    dotOn: { width: 18, backgroundColor: HOME.primary },
});
