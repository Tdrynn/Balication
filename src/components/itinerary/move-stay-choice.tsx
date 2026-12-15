/**
 * Pertanyaan saat menambah hari: pindah akomodasi atau tidak.
 * Tempat: src/components/itinerary/move-stay-choice.tsx
 *
 * "Ya"    -> arahkan user ke pilih kabupaten -> pilih akomodasi -> pilih tempat (alur 3 langkah yang ada),
 *            lalu extendItinerary(...) dengan akomodasi baru di `selected`.
 * "Tidak" -> langsung ke pilih tempat; extendItinerary(...) tanpa akomodasi baru memakai akomodasi hari terakhir.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HOME } from '@/components/home/home-theme';
import { useLanguage } from '@/context/language';

export function MoveStayChoice({ currentStayName, onChoose }: { currentStayName?: string; onChoose: (move: boolean) => void }) {
    const { t } = useLanguage();
    const Option = ({ move, title, body }: { move: boolean; title: string; body: string }) => (
        <Pressable accessibilityRole="button" onPress={() => onChoose(move)} style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.body}>{body}</Text>
        </Pressable>
    );
    return (
        <View style={styles.wrap}>
            <Text style={styles.heading}>{t('itin.move.title')}</Text>
            {currentStayName ? <Text style={styles.body}>{t('itin.move.current', { name: currentStayName })}</Text> : null}
            <Option move title={t('itin.move.yes')} body={t('itin.move.yesBody')} />
            <Option move={false} title={t('itin.move.no')} body={t('itin.move.noBody')} />
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 12 },
    heading: { color: HOME.title, fontSize: 18, fontWeight: '800' },
    option: { backgroundColor: HOME.card, borderRadius: 16, borderWidth: 1.5, borderColor: HOME.border, padding: 16, gap: 4 },
    pressed: { borderColor: HOME.primary, backgroundColor: HOME.bg },
    title: { color: HOME.title, fontSize: 15, fontWeight: '800' },
    body: { color: HOME.muted, fontSize: 13, lineHeight: 18 },
});
