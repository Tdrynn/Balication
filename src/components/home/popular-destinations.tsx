import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Pulse } from '@/components/skeleton';
import { useLanguage } from '@/context/language';
import type { Remote } from '@/hooks/use-remote';
import type { Destination } from '@/lib/api';

import { CardMeta } from './card-meta';
import { HOME, SIDE } from './home-theme';

const IMAGE_WIDTH = 115;
const IMAGE_HEIGHT = 96;
const CARD_PADDING = 8;
const CARD_BORDER = 1.5;

function Card({ item }: { item: Destination }) {
  const router = useRouter();
  const { t } = useLanguage();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('card.viewDetailOf', { name: item.name })}
      onPress={() => router.push({ pathname: '/destination/[id]', params: { id: item.id } })}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      {item.image ? (
        <Image
          source={{ uri: item.image }}
          resizeMode="cover"
          style={{ width: IMAGE_WIDTH, height: IMAGE_HEIGHT, borderRadius: 13 }}
        />
      ) : (
        <View style={[styles.imageFallback, { width: IMAGE_WIDTH, height: IMAGE_HEIGHT }]}>
          <Ionicons name="image-outline" size={28} color={HOME.muted} />
        </View>
      )}

      <Text style={styles.name} numberOfLines={1}>
        {item.name}
      </Text>

      <CardMeta rating={item.rating} price={item.price} priceUnit={item.priceUnit} />

      {item.location ? (
        <View style={styles.locationRow}>
          <Ionicons name="location" size={12} color={HOME.primary} />
          <Text style={styles.location} numberOfLines={1}>
            {item.location}
          </Text>
        </View>
      ) : null}

    </Pressable>
  );
}

function Skeleton() {
  return (
    <Pulse style={styles.card}>
      <View style={[styles.imageFallback, { width: IMAGE_WIDTH, height: IMAGE_HEIGHT, alignSelf: 'center' }]} />
      <View style={styles.skeletonLine} />
      <View style={[styles.skeletonLine, { width: 50 }]} />
    </Pulse>
  );
}

export function PopularDestinations({ destinations }: { destinations: Remote<Destination[]> }) {
  const { t } = useLanguage();
  const router = useRouter();
  const { data, loading, error, reload } = destinations;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.heading}>{t('home.popular')}</Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => router.push('/popular')}
        >
          <Text style={styles.showAll}>{t('home.showAll')}</Text>
        </Pressable>
      </View>

      {!data && loading && (
        <View style={styles.row}>
          <Skeleton />
          <Skeleton />
          <Skeleton />
        </View>
      )}

      {!data && !loading && (
        <View style={styles.message}>
          <Text style={styles.errorText}>{__DEV__ && error ? `${t('common.loadError')} (${error})` : t('common.loadError')}</Text>
          <Pressable onPress={reload} hitSlop={8} accessibilityRole="button">
            <Text style={styles.retry}>{t('common.retry')}</Text>
          </Pressable>
        </View>
      )}

      {data && data.length === 0 && (
        <View style={styles.message}>
          <Text style={styles.emptyText}>{t('home.popular.empty')}</Text>
        </View>
      )}

      {data && data.length > 0 && (
        <FlatList
          data={data}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <Card item={item} />}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.row}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIDE,
  },
  heading: {
    color: HOME.title,
    fontSize: 18,
    fontWeight: '800',
  },
  showAll: {
    color: HOME.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: SIDE,
  },
  card: {
    width: IMAGE_WIDTH + CARD_PADDING * 2 + CARD_BORDER * 2,
    gap: 4,
    padding: CARD_PADDING,
    borderWidth: CARD_BORDER,
    borderRadius: 13 + CARD_PADDING,
    borderColor: '#C9DAD6',
    backgroundColor: '#FFFFFF',
  },
  pressed: {
    opacity: 0.85,
  },
  imageFallback: {
    borderRadius: 13,
    backgroundColor: '#D7ECE8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    color: HOME.title,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 4,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  location: {
    color: HOME.body,
    fontSize: 11,
    flexShrink: 1,
  },
  skeletonLine: {
    height: 10,
    width: 80,
    borderRadius: 5,
    backgroundColor: '#D7ECE8',
    marginTop: 4,
  },
  message: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SIDE,
    paddingVertical: 12,
  },
  errorText: {
    color: HOME.error,
    fontSize: 13,
    textAlign: 'center',
  },
  emptyText: {
    color: HOME.body,
    fontSize: 13,
  },
  retry: {
    color: HOME.primary,
    fontSize: 14,
    fontWeight: '700',
  },
});
