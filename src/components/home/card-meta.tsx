import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '@/context/language';
import { shortPrice } from '@/lib/destinations';

import { HOME } from './home-theme';

type Props = {
    rating: number;
    price: number;
    priceUnit: 'person' | 'night';
};

/** Rating (bintang) dan harga untuk kartu kecil di Home. Harga 0 tampil "Gratis". */
export function CardMeta({ rating, price, priceUnit }: Props) {
    const { t } = useLanguage();
    const priceText =
        price === 0
            ? t('price.free')
            : `${shortPrice(price)}${priceUnit === 'night' ? `/${t('detail.perNight')}` : ''}`;

    return (
        <View style={styles.wrap}>
            <Text style={styles.price} numberOfLines={1}>
                {priceText}
            </Text>
            
            {rating > 0 ? (
                <View style={styles.row}>
                    <Ionicons name="star" size={12} color="#F2A33A" />
                    <Text style={styles.rating}>{rating.toFixed(1)}</Text>
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        gap: 2,
        marginTop: 2,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
    },
    rating: {
        color: HOME.body,
        fontSize: 11,
        fontWeight: '600',
    },
    price: {
        color: HOME.primary,
        fontSize: 12,
        fontWeight: '800',
    },
});