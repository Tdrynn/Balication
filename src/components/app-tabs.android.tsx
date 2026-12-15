import { Tabs, useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import {
  Animated,
  Easing,
  Image,
  Keyboard,
  PanResponder,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useLanguage } from '@/context/language';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

// =============================================================================
// WARNA. Nilai tema terang diukur dari video referensi.
// =============================================================================
const PALETTES = {
  light: {
    glass: 'rgba(255, 255, 255, 0.86)', // badan bar
    glassBorder: 'rgba(255, 255, 255, 0.95)', // tepi terang bar
    outline: 'rgba(20, 50, 42, 0.07)', // garis tipis di luar bar
    backing: 'rgba(248, 251, 250, 0.95)', // dasar lensa/pill (menutupi ikon hitam di bawahnya)
    pillFill: 'rgba(118, 118, 128, 0.26)', // pill abu-abu saat diam
    shade: '#5A6662', // bayangan lembut di dalam lensa
    lensOutline: 'rgba(60, 72, 68, 0.22)', // garis tipis di tepi lensa
    inactive: '#141818', // ikon + label tidak aktif
    active: '#0070F0', // ikon + label aktif
  },
  dark: {
    glass: 'rgba(44, 44, 46, 0.78)',
    glassBorder: 'rgba(255, 255, 255, 0.18)',
    outline: 'rgba(0, 0, 0, 0.35)',
    backing: 'rgba(58, 58, 62, 0.96)',
    pillFill: 'rgba(255, 255, 255, 0.16)',
    shade: '#000000',
    lensOutline: 'rgba(255, 255, 255, 0.28)',
    inactive: 'rgba(255, 255, 255, 0.78)',
    active: '#0A84FF',
  },
};

const C = PALETTES.light; // bar dikunci ke tema terang

const ICONS: Record<string, number> = {
  home: require('@/assets/images/tabIcons/home.png'),
  itinerary: require('@/assets/images/tabIcons/bookmark.png'),
  wishlist: require('@/assets/images/tabIcons/heart.png'),
  chatbot: require('@/assets/images/tabIcons/chatbox.png'),
  profile: require('@/assets/images/tabIcons/profile.png'),
};

// =============================================================================
// GEOMETRI, semuanya diukur dari video (rasio terhadap lebar bar / tinggi bar)
// =============================================================================
const BAR_HEIGHT = 62;
const BAR_RADIUS = BAR_HEIGHT / 2;
const BAR_WIDTH_RATIO = 0.9; // lebar bar / lebar layar
const SIDE_PAD_RATIO = 0.031; // jarak isi ke tepi bar / lebar bar
const PILL_W_RATIO = 1.236; // lebar pill / lebar item
const PILL_H_RATIO = 0.89; // tinggi pill / tinggi bar

const LENS_SX = 1.24; // lensa saat ditahan: lebar x pill
const LENS_SY = 1.34; // lensa saat ditahan: tinggi x pill
const BAR_POP = 1.045; // seluruh bar ikut membesar saat ditahan

// =============================================================================
// ANIMASI (durasi diukur dari video, tanpa efek memantul)
// =============================================================================
const LENS_IN = { delay: 60, duration: 165, easing: Easing.bezier(0.5, 0, 0.15, 1) };
const GLASS_IN = { duration: 90, easing: Easing.out(Easing.quad) };
const LENS_OUT = { delay: 0, duration: 190, easing: Easing.out(Easing.cubic) };
const GLASS_OUT = { delay: 45, duration: 110, easing: Easing.out(Easing.quad) };
const SLIDE = { duration: 220, easing: Easing.out(Easing.cubic) };

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

// -----------------------------------------------------------------------------
// Isi tab (ikon + label), dipakai dua kali: lapisan hitam dan lapisan biru
// -----------------------------------------------------------------------------
type RowItem = { key: string; label: string; source?: number };

function Row({
  items,
  color,
  itemWidth,
  sidePad,
}: {
  items: RowItem[];
  color: string;
  itemWidth: number;
  sidePad: number;
}) {
  return (
    <View pointerEvents="none" style={[styles.row, { paddingHorizontal: sidePad }]}>
      {items.map((it) => (
        <View key={it.key} style={[styles.item, { width: itemWidth }]}>
          {it.source ? (
            <Image source={it.source} resizeMode="contain" style={[styles.icon, { tintColor: color }]} />
          ) : null}
          <Text style={[styles.label, { color }]} numberOfLines={1}>
            {it.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

// -----------------------------------------------------------------------------
// Dekorasi kaca di dalam lensa (SVG)
// -----------------------------------------------------------------------------
/** Bayangan lembut di tepi atas dan bawah bagian dalam lensa. */
function LensShade({ w, h }: { w: number; h: number }) {
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id="shadeTop" cx="50%" cy="0%" rx="50%" ry="100%" fx="50%" fy="0%">
          <Stop offset="0" stopColor={C.shade} stopOpacity={0.2} />
          <Stop offset="1" stopColor={C.shade} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="shadeBottom" cx="50%" cy="100%" rx="50%" ry="100%" fx="50%" fy="100%">
          <Stop offset="0" stopColor={C.shade} stopOpacity={0.2} />
          <Stop offset="1" stopColor={C.shade} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h * 0.3} fill="url(#shadeTop)" />
      <Rect x={0} y={h * 0.7} width={w} height={h * 0.3} fill="url(#shadeBottom)" />
    </Svg>
  );
}

/** Tepi pill saat diam: cahaya putih di sisi kiri dan bawah. */
function PillRim({ w, h }: { w: number; h: number }) {
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id="restRim" x1="0" y1="1" x2="1" y2="0">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.95} />
          <Stop offset="0.55" stopColor="#FFFFFF" stopOpacity={0.6} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.25} />
        </LinearGradient>
      </Defs>
      <Rect
        x={1.1}
        y={1.1}
        width={w - 2.2}
        height={h - 2.2}
        rx={(h - 2.2) / 2}
        ry={(h - 2.2) / 2}
        fill="none"
        stroke="url(#restRim)"
        strokeWidth={2.2}
      />
    </Svg>
  );
}

/** Tepi lensa: garis tipis, cahaya putih, dan semburat warna pelangi di sudut. */
function LensRim({ w, h }: { w: number; h: number }) {
  const rect = (inset: number) => ({
    x: inset,
    y: inset,
    width: w - inset * 2,
    height: h - inset * 2,
    rx: (h - inset * 2) / 2,
    ry: (h - inset * 2) / 2,
  });
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id="fringe" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#f0f0f0" stopOpacity={0.85} />
          <Stop offset="0.16" stopColor="#F0F0F0" stopOpacity={0.5} />
          <Stop offset="0.36" stopColor="#FFFFFF" stopOpacity={0} />
          <Stop offset="0.64" stopColor="#FFFFFF" stopOpacity={0} />
          <Stop offset="0.84" stopColor="#F0F0F0" stopOpacity={0.5} />
          <Stop offset="1" stopColor="#F0F0F0" stopOpacity={0.85} />
        </LinearGradient>
      </Defs>
      <Rect {...rect(0.5)} fill="none" stroke={C.lensOutline} strokeWidth={1} />
      <Rect {...rect(1.9)} fill="none" stroke="url(#fringe)" strokeWidth={2.4} />
      <Rect {...rect(3.9)} fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth={1.4} />
    </Svg>
  );
}

// -----------------------------------------------------------------------------
// Tab bar
// -----------------------------------------------------------------------------
function GlassTabBar(props: TabBarProps) {
  const { state, descriptors } = props;
  const router = useRouter();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // ---- ukuran ----
  const barWidth = width * BAR_WIDTH_RATIO;
  const sideGap = (width - barWidth) / 2;
  const bottom = insets.bottom + 16;
  const count = state.routes.length;
  const sidePad = barWidth * SIDE_PAD_RATIO;
  const itemWidth = (barWidth - sidePad * 2) / count;
  const pillW = itemWidth * PILL_W_RATIO;
  const pillH = BAR_HEIGHT * PILL_H_RATIO;
  const pillTop = (BAR_HEIGHT - pillH) / 2;
  const pillBase = sidePad + itemWidth / 2 - pillW / 2; // kiri pill untuk tab pertama
  const maxX = (count - 1) * itemWidth;

  // ---- nilai animasi ----
  const [x] = useState(() => new Animated.Value(state.index * itemWidth)); // geser pill
  const [lens] = useState(() => new Animated.Value(0)); // 0 = diam, 1 = lensa terangkat
  const [glass] = useState(() => new Animated.Value(0)); // 0 = pill abu-abu, 1 = kaca bening

  const lensSX = lens.interpolate({ inputRange: [0, 1], outputRange: [1, LENS_SX] });
  const lensSY = lens.interpolate({ inputRange: [0, 1], outputRange: [1, LENS_SY] });
  // isi lensa diperbesar seragam sebesar LENS_SX: koreksi tinggi karena lensa lebih tinggi dari lebar
  const stageSY = lens.interpolate({ inputRange: [0, 1], outputRange: [1, LENS_SX / LENS_SY] });
  const barScale = lens.interpolate({ inputRange: [0, 1], outputRange: [1, BAR_POP] });
  const grayOpacity = glass.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  // lapisan biru selalu sejajar dengan bar, apa pun posisi lensa
  const stageShift = useMemo(() => Animated.multiply(Animated.add(x, pillBase), -1), [x, pillBase]);

  // ---- navigasi ----
  const select = (index: number) => {
    const route = state.routes[index];
    if (!route || state.index === index) return;

    const nav = (props as unknown as {
      navigation?: {
        emit: (e: { type: string; target: string; canPreventDefault?: boolean }) => { defaultPrevented?: boolean };
        navigate: (name: string, params?: object) => void;
      };
    }).navigation;

    if (nav) {
      const event = nav.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!event?.defaultPrevented) nav.navigate(route.name, route.params);
    } else {
      router.navigate(`/tabs/${route.name}` as Href);
    }
  };

  // ---- animasi ----
  const hold = (on: boolean) => {
    lens.stopAnimation();
    glass.stopAnimation();
    if (on) {
      Animated.parallel([
        Animated.timing(glass, { toValue: 1, ...GLASS_IN, useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(LENS_IN.delay),
          Animated.timing(lens, { toValue: 1, duration: LENS_IN.duration, easing: LENS_IN.easing, useNativeDriver: true }),
        ]),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(lens, { toValue: 0, duration: LENS_OUT.duration, easing: LENS_OUT.easing, useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(GLASS_OUT.delay),
          Animated.timing(glass, { toValue: 0, duration: GLASS_OUT.duration, easing: GLASS_OUT.easing, useNativeDriver: true }),
        ]),
      ]).start();
    }
  };

  const snapTo = (index: number) =>
    Animated.timing(x, { toValue: index * itemWidth, ...SLIDE, useNativeDriver: true }).start();

  useEffect(() => {
    snapTo(state.index);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.index, itemWidth]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // ---- gesture: tekan, tahan, geser ----
  const latest = useRef({ itemWidth, sidePad, maxX, count, select, snapTo, hold, stateIndex: state.index });
  latest.current = { itemWidth, sidePad, maxX, count, select, snapTo, hold, stateIndex: state.index };

  const drag = useRef({ moved: false, lastIndex: -1, lastX: 0 });

  const indexAt = (localX: number) => {
    const l = latest.current;
    return clamp(Math.floor((localX - l.sidePad) / l.itemWidth), 0, l.count - 1);
  };

  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,

      onPanResponderGrant: (e) => {
        const l = latest.current;
        const lx = e.nativeEvent.locationX;
        const idx = indexAt(lx);
        drag.current = { moved: false, lastIndex: idx, lastX: lx };
        l.hold(true);
        l.snapTo(idx);
      },

      onPanResponderMove: (e, g) => {
        const l = latest.current;
        const lx = e.nativeEvent.locationX;
        drag.current.lastX = lx;

        if (!drag.current.moved && Math.abs(g.dx) > 4) {
          drag.current.moved = true;
          x.stopAnimation();
        }
        if (drag.current.moved) {
          x.setValue(clamp(lx - l.sidePad - l.itemWidth / 2, 0, l.maxX));
        }

        const idx = indexAt(lx);
        if (idx !== drag.current.lastIndex) {
          drag.current.lastIndex = idx;
        }
      },

      onPanResponderRelease: () => {
        const l = latest.current;
        const idx = indexAt(drag.current.lastX);
        l.hold(false);
        l.snapTo(idx);
        requestAnimationFrame(() => l.select(idx));
      },

      onPanResponderTerminate: () => {
        const l = latest.current;
        l.hold(false);
        l.snapTo(l.stateIndex);
      },
    })
  );

  if (keyboardOpen) return null;

  const items: RowItem[] = state.routes.map((route) => {
    const { options } = descriptors[route.key];
    return {
      key: route.key,
      label: typeof options.title === 'string' ? options.title : route.name,
      source: ICONS[route.name],
    };
  });

  return (
    <Animated.View
      style={[styles.bar, { left: sideGap, bottom, width: barWidth, transform: [{ scale: barScale }] }]}
    >
      {/* Badan kaca bar */}
      <View pointerEvents="none" style={[styles.outline, { borderColor: C.outline }]} />
      <View pointerEvents="none" style={[styles.glass, { backgroundColor: C.glass, borderColor: C.glassBorder }]} />

      {/* Lapisan hitam: semua tab */}
      <Row items={items} color={C.inactive} itemWidth={itemWidth} sidePad={sidePad} />

      {/* Aksesibilitas: satu target per tab */}
      <View pointerEvents="none" style={[styles.row, { paddingHorizontal: sidePad }]}>
        {state.routes.map((route, index) => (
          <View
            key={route.key}
            accessible
            accessibilityRole="tab"
            accessibilityState={{ selected: state.index === index }}
            accessibilityLabel={descriptors[route.key].options.tabBarAccessibilityLabel ?? items[index].label}
            onAccessibilityTap={() => select(index)}
            style={{ width: itemWidth, height: '100%' }}
          />
        ))}
      </View>

      {/* Pill / lensa: memotong salinan biru dari isi bar */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.lens,
          {
            left: pillBase,
            top: pillTop,
            width: pillW,
            height: pillH,
            borderRadius: pillH / 2,
            transform: [{ translateX: x }, { scaleX: lensSX }, { scaleY: lensSY }],
          },
        ]}
      >
        <View style={[StyleSheet.absoluteFill, { backgroundColor: C.backing }]} />
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.pillFill, opacity: grayOpacity }]} />

        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            top: -pillTop,
            width: barWidth,
            height: BAR_HEIGHT,
            transform: [{ translateX: stageShift }, { scaleY: stageSY }],
          }}
        >
          <Row items={items} color={C.active} itemWidth={itemWidth} sidePad={sidePad} />
        </Animated.View>

        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: lens }]}>
          <LensShade w={pillW} h={pillH} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: grayOpacity }]}>
          <PillRim w={pillW} h={pillH} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: glass }]}>
          <LensRim w={pillW} h={pillH} />
        </Animated.View>
      </Animated.View>

      {/* Area sentuh: satu lapisan untuk tap + tahan + geser */}
      <View style={StyleSheet.absoluteFill} {...pan.panHandlers} />
    </Animated.View>
  );
}

export default function AppTabs() {
  const { t } = useLanguage();

  return (
    <Tabs
      tabBar={(props) => <GlassTabBar {...props} />}
      screenOptions={{ headerShown: false, lazy: false }}
    >
      <Tabs.Screen name="home" options={{ title: t('tab.home') }} />
      <Tabs.Screen name="itinerary" options={{ title: t('tab.itinerary') }} />
      <Tabs.Screen name="wishlist" options={{ title: t('tab.wishlist') }} />
      <Tabs.Screen name="chatbot" options={{ title: t('tab.chatbot') }} />
      <Tabs.Screen name="profile" options={{ title: t('tab.profile') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    height: BAR_HEIGHT,
  },
  outline: {
    ...StyleSheet.absoluteFill,
    top: -1,
    left: -1,
    right: -1,
    bottom: -1,
    borderRadius: BAR_RADIUS + 1,
    borderWidth: 1,
  },
  glass: {
    ...StyleSheet.absoluteFill,
    borderRadius: BAR_RADIUS,
    borderWidth: 1.5,
  },
  lens: {
    position: 'absolute',
    overflow: 'hidden',
  },
  row: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
  },
  item: {
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: 26,
    height: 26,
  },
  label: {
    marginTop: 3,
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '600',
  },
});