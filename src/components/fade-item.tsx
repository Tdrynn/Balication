import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeInDown, FadeOutUp, LinearTransition } from 'react-native-reanimated';

type Props = {
    children: ReactNode;
    index?: number;
    style?: StyleProp<ViewStyle>;
};

export function FadeItem({ children, index = 0, style }: Props) {
    const delay = Math.min(index, 8) * 45;
    return (
        <Animated.View
            entering={FadeInDown.duration(320).delay(delay)}
            exiting={FadeOutUp.duration(180)}
            layout={LinearTransition.duration(250)}
            style={style}
        >
            {children}
        </Animated.View>
    );
}