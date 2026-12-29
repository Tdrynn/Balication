import { StyleSheet, Text, View } from 'react-native';

import { HOME } from '@/components/home/home-theme';

type Props = {
    label: string;
    left: number;
    notice: string | null;
    extra?: { label: string; value: number }[];
};

const rupiah = (n: number) => `Rp ${new Intl.NumberFormat('id-ID').format(Math.max(0, Math.round(n)))}`;

export function BudgetNote({ label, left, notice, extra }: Props) {
    return (
        <View style={styles.wrap}>
            <Text style={styles.text}>
                {label}: {left < 0 ? `-${rupiah(-left)}` : rupiah(left)}
            </Text>
            {(extra ?? [])
                .filter((e) => e.value > 0)
                .map((e) => (
                    <Text key={e.label} style={styles.extra}>
                        {e.label}: {rupiah(e.value)}
                    </Text>
                ))}
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { paddingBottom: 10 },
    text: { fontSize: 13, fontWeight: '700' },
    extra: { color: HOME.muted, fontSize: 11, paddingTop: 2 },
    notice: { color: HOME.error, fontSize: 12, fontWeight: '600', paddingTop: 4 },
});