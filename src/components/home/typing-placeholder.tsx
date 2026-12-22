import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Text, type StyleProp, type TextStyle } from 'react-native';

import { useLanguage } from '@/context/language';
import { pickNext, step, type TypingState } from '@/components/home/typing-logic';


const SUGGESTIONS = {
    id: [
        'pantai di Uluwatu', 'wisata kuliner di Ubud', 'villa dekat Canggu', 'air terjun tersembunyi',
        'tempat melihat sunset', 'pura di Bali', 'aktivitas snorkeling', 'kafe dengan view sawah',
        'spa dan pijat', 'tempat surfing di Kuta',
    ],
    en: [
        'beaches in Uluwatu', 'food spots in Ubud', 'villas near Canggu', 'hidden waterfalls',
        'best sunset spots', 'temples in Bali', 'snorkeling activities', 'cafes with rice field views',
        'spa and massage', 'surf spots in Kuta',
    ],
} as const;

export function TypingPlaceholder({ style }: { style?: StyleProp<TextStyle> }) {
    const { language } = useLanguage();
    const phrases = (SUGGESTIONS[language] ?? SUGGESTIONS.id) as readonly string[];

    const [focused, setFocused] = useState(true);
    const [reduceMotion, setReduceMotion] = useState(false);
    const [cursor, setCursor] = useState(true);
    const [state, setState] = useState<TypingState>(() => ({
        index: pickNext(phrases.length, -1),
        shown: 0,
        phase: 'typing',
    }));
    const stateRef = useRef(state);
    stateRef.current = state;

    useFocusEffect(
        useCallback(() => {
            setFocused(true);
            return () => setFocused(false);
        }, []),
    );

    useEffect(() => {
        AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => { });
        const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
        return () => sub.remove();
    }, []);

    useEffect(() => {
        setState({ index: pickNext(phrases.length, -1), shown: 0, phase: 'typing' });
    }, [language]);

    useEffect(() => {
        if (!focused || reduceMotion) return;
        let timer: ReturnType<typeof setTimeout>;
        const tick = () => {
            const next = step(stateRef.current, phrases as string[]);
            setState(next.state);
            timer = setTimeout(tick, next.delay);
        };
        timer = setTimeout(tick, 400);
        return () => clearTimeout(timer);
    }, [focused, reduceMotion, phrases]);

    useEffect(() => {
        if (!focused || !reduceMotion) return;
        const full = (index: number): TypingState => ({ index, shown: phrases[index].length, phase: 'holding' });
        setState((s) => full(s.index));
        const id = setInterval(() => setState((s) => full(pickNext(phrases.length, s.index))), 3000);
        return () => clearInterval(id);
    }, [focused, reduceMotion, phrases]);

    useEffect(() => {
        if (!focused || reduceMotion) return;
        const id = setInterval(() => setCursor((c) => !c), 500);
        return () => clearInterval(id);
    }, [focused, reduceMotion]);

    const text = phrases[state.index]?.slice(0, state.shown) ?? '';

    return (
        <Text style={style} numberOfLines={1} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            {text}
            <Text style={{ opacity: reduceMotion ? 0 : cursor ? 1 : 0 }}>|</Text>
        </Text>
    );
}