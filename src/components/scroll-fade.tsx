import { useCallback, useState, type ReactNode } from 'react';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import Animated, {
    Extrapolation,
    interpolate,
    measure,
    useAnimatedRef,
    useAnimatedScrollHandler,
    useAnimatedStyle,
    useSharedValue,
    type SharedValue,
} from 'react-native-reanimated';

export type ScrollFade = {
    horizontal: boolean;
    offset: SharedValue<number>;
    viewStart: SharedValue<number>;
    viewSize: SharedValue<number>;
    onScroll: ReturnType<typeof useAnimatedScrollHandler>;
    onLayout: (e: LayoutChangeEvent) => void;
};

export function useScrollFade(
    horizontal = false,
    inset: { start?: number; end?: number } = {},
): ScrollFade {
    const startInset = inset.start ?? 0;
    const endInset = inset.end ?? 0;
    const offset = useSharedValue(0);
    const viewStart = useSharedValue(0);
    const viewSize = useSharedValue(0);
    const onScroll = useAnimatedScrollHandler((e) => {
        offset.value = horizontal ? e.contentOffset.x : e.contentOffset.y;
    });
    const onLayout = useCallback(
        (e: LayoutChangeEvent) => {
            const size = horizontal ? e.nativeEvent.layout.width : e.nativeEvent.layout.height;
            viewSize.value = size - startInset - endInset;
            (e.target as unknown as {
                measureInWindow?: (cb: (x: number, y: number) => void) => void;
            }).measureInWindow?.((x, y) => {
                viewStart.value = (horizontal ? x : y) + startInset;
            });
        },
        [horizontal, startInset, endInset, viewSize, viewStart],
    );
    return { horizontal, offset, viewStart, viewSize, onScroll, onLayout };
}

type Props = { fade: ScrollFade; children: ReactNode; style?: StyleProp<ViewStyle> };

export function ScrollFadeItem({ fade, children, style }: Props) {
    const ref = useAnimatedRef<Animated.View>();
    const [ready, setReady] = useState(false);

    const animated = useAnimatedStyle(() => {
        const _ = fade.offset.value;
        const m = measure(ref);
        if (!m || fade.viewSize.value === 0) return { opacity: 1 };

        const start = (fade.horizontal ? m.pageX : m.pageY) - fade.viewStart.value;
        const size = fade.horizontal ? m.width : m.height;
        const vs = fade.viewSize.value;

        const exitOpacity = interpolate(start, [-size * 0.8, 0], [0, 1], Extrapolation.CLAMP);
        const enterOpacity = interpolate(start, [vs, vs - size * 0.6], [0, 1], Extrapolation.CLAMP);
        const shift = interpolate(start, [vs, vs - size * 0.6], [36, 0], Extrapolation.CLAMP);

        return {
            opacity: Math.min(exitOpacity, enterOpacity),
            transform: fade.horizontal ? [{ translateX: shift }] : [{ translateY: shift }],
        };
    });

    return (
        <Animated.View
            ref={ref}
            collapsable={false}
            onLayout={() => setReady(true)}
            style={[style, animated, !ready && { opacity: 0 }]}
        >
            {children}
        </Animated.View>
    );
}