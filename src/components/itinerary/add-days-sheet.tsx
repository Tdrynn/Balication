/**
 * Lembar "Tambah hari": jumlah hari, jam berangkat/kembali, lalu pertanyaan pindah akomodasi.
 * Tempat: src/components/itinerary/add-days-sheet.tsx
 */
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HOME, SIDE } from '@/components/home/home-theme';
import { MoveStayChoice } from '@/components/itinerary/move-stay-choice';
import { TimeStepper } from '@/components/itinerary/time-stepper';
import { useLanguage } from '@/context/language';
import { formatClock } from '@/lib/itinerary';
import { DAY_EARLIEST, DAY_LATEST, DEFAULT_DEPART, DEFAULT_RETURN, MIN_WINDOW } from '@/lib/trip-planner';

const MAX_TOTAL_DAYS = 21; // sama dengan server
const MAX_ADD = 7;
const STEP = 30;

export type AddDaysChoice = { days: number; move: boolean; depart: number; end: number };

export function AddDaysSheet({
    visible,
    onClose,
    currentDays,
    stayName,
    onConfirm,
}: {
    visible: boolean;
    onClose: () => void;
    currentDays: number;
    stayName?: string;
    onConfirm: (choice: AddDaysChoice) => void;
}) {
    const { t, language } = useLanguage();
    const insets = useSafeAreaInsets();
    const maxAdd = Math.max(1, Math.min(MAX_ADD, MAX_TOTAL_DAYS - currentDays));
    const [days, setDays] = useState(1);
    const [depart, setDepart] = useState(DEFAULT_DEPART);
    const [end, setEnd] = useState(DEFAULT_RETURN);

    useEffect(() => {
        if (visible) {
            setDays(1);
            setDepart(DEFAULT_DEPART);
            setEnd(DEFAULT_RETURN);
        }
    }, [visible]);

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
            <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('common.back')} />
            <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
                <View style={styles.grab} />
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
                    <Text style={styles.title}>{t('itin.addDays.title')}</Text>
                    <Text style={styles.sub}>{t('itin.addDays.sub')}</Text>

                    <View style={styles.card}>
                        <TimeStepper
                            label={t('itin.addDays.count')}
                            value={t('itin.addDays.days', { count: days })}
                            onMinus={() => setDays((d) => Math.max(1, d - 1))}
                            onPlus={() => setDays((d) => Math.min(maxAdd, d + 1))}
                            minusDisabled={days <= 1}
                            plusDisabled={days >= maxAdd}
                        />
                        <TimeStepper
                            label={t('itin.depart')}
                            value={formatClock(depart, language)}
                            onMinus={() => setDepart((v) => Math.max(DAY_EARLIEST, v - STEP))}
                            onPlus={() => setDepart((v) => Math.min(end - MIN_WINDOW, v + STEP))}
                            minusDisabled={depart - STEP < DAY_EARLIEST}
                            plusDisabled={end - (depart + STEP) < MIN_WINDOW}
                        />
                        <TimeStepper
                            label={t('itin.return')}
                            value={formatClock(end, language)}
                            onMinus={() => setEnd((v) => Math.max(depart + MIN_WINDOW, v - STEP))}
                            onPlus={() => setEnd((v) => Math.min(DAY_LATEST, v + STEP))}
                            minusDisabled={end - STEP - depart < MIN_WINDOW}
                            plusDisabled={end + STEP > DAY_LATEST}
                        />
                    </View>

                    <MoveStayChoice currentStayName={stayName} onChoose={(move) => onConfirm({ days, move, depart, end })} />
                </ScrollView>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
    sheet: { maxHeight: '88%', backgroundColor: HOME.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8 },
    grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: HOME.border, marginBottom: 6 },
    content: { paddingHorizontal: SIDE, paddingTop: 8, gap: 14 },
    title: { color: HOME.title, fontSize: 20, fontWeight: '800' },
    sub: { color: HOME.body, fontSize: 13, lineHeight: 18, marginTop: -8 },
    card: { backgroundColor: HOME.card, borderRadius: 16, borderWidth: 1, borderColor: HOME.border, paddingHorizontal: 14, paddingVertical: 6 },
});
