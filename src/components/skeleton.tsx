/**
 * Skeleton loading: kerangka abu-abu berdenyut yang menggantikan spinner.
 * Satu animasi dipakai bersama semua blok di dalam <Pulse>.
 *
 * Tempat: src/components/skeleton.tsx
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { SIDE } from '@/components/home/home-theme';

const BONE = '#D3E6E2';

/** Pembungkus yang membuat isinya berdenyut (opacity naik-turun). */
export function Pulse({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [opacity] = useState(() => new Animated.Value(0.5));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    // Disembunyikan dari pembaca layar: hanya hiasan sementara
    <Animated.View style={[style, { opacity }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {children}
    </Animated.View>
  );
}

/** Satu blok kerangka. */
export function Bone({
  width = '100%',
  height = 12,
  radius = 8,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[{ width, height, borderRadius: radius, backgroundColor: BONE }, style]} />;
}

/** Kerangka kartu hasil (ukuran sama dengan ResultCard: gambar 92, kartu bergaris). */
export function ResultCardSkeleton() {
  return (
    <View style={styles.card}>
      <Bone width={92} height={92} radius={18} />
      <View style={styles.body}>
        <Bone width="70%" height={16} />
        <Bone width="45%" height={11} />
        <Bone width={86} height={18} radius={999} />
        <Bone width="55%" height={11} />
      </View>
    </View>
  );
}

/** Daftar kartu kerangka. */
export function ResultListSkeleton({ count = 6, paddingHorizontal = SIDE }: { count?: number; paddingHorizontal?: number }) {
  return (
    <Pulse style={{ paddingHorizontal, paddingTop: 12, gap: 12 }}>
      {Array.from({ length: count }, (_, i) => (
        <ResultCardSkeleton key={i} />
      ))}
    </Pulse>
  );
}

/** Kerangka halaman detail: foto besar + judul + deskripsi. */
export function DetailSkeleton({ heroHeight = 300 }: { heroHeight?: number }) {
  return (
    <Pulse style={styles.detail}>
      <Bone height={heroHeight} radius={0} />
      <View style={styles.sheet}>
        <Bone width="65%" height={24} />
        <Bone width="40%" height={13} />
        <View style={styles.tagRow}>
          <Bone width={70} height={24} radius={999} />
          <Bone width={90} height={24} radius={999} />
        </View>
        <Bone height={13} />
        <Bone height={13} />
        <Bone width="80%" height={13} />
        <Bone width="55%" height={44} radius={14} style={{ marginTop: 12 }} />
      </View>
    </Pulse>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 8,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#C9DAD6',
    backgroundColor: '#FFFFFF',
  },
  body: {
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: 4,
    paddingRight: 4,
    gap: 6,
  },
  detail: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  sheet: {
    marginTop: -30,
    padding: SIDE,
    gap: 12,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    backgroundColor: '#FFFFFF',
  },
  tagRow: {
    flexDirection: 'row',
    gap: 8,
  },
});
