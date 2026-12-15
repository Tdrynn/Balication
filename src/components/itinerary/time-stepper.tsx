/** Tempat: src/components/itinerary/time-stepper.tsx  — baris "label  nilai  [-] [+]" yang dipakai berulang. */
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HOME } from '@/components/home/home-theme';

type Props = {
    label: string;
    value: string;
    hint?: string;
    onMinus: () => void;
    onPlus: () => void;
    minusDisabled?: boolean;
    plusDisabled?: boolean;
};

function Btn({ icon, onPress, disabled, label }: { icon: 'remove' | 'add'; onPress: () => void; disabled?: boolean; label: string }) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            disabled={disabled}
            onPress={onPress}
            hitSlop={6}
            style={({ pressed }) => [styles.btn, disabled && styles.btnOff, pressed && !disabled && styles.btnPressed]}
        >
            <Ionicons name={icon} size={18} color={disabled ? HOME.muted : HOME.primary} />
        </Pressable>
    );
}

export function TimeStepper({ label, value, hint, onMinus, onPlus, minusDisabled, plusDisabled }: Props) {
    return (
        <View style={styles.row}>
            <View style={styles.text}>
                <Text style={styles.label}>{label}</Text>
                {hint ? <Text style={styles.hint}>{hint}</Text> : null}
            </View>
            <Btn icon="remove" onPress={onMinus} disabled={minusDisabled} label={`${label} -`} />
            <Text style={styles.value}>{value}</Text>
            <Btn icon="add" onPress={onPlus} disabled={plusDisabled} label={`${label} +`} />
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
    text: { flex: 1 },
    label: { color: HOME.title, fontSize: 14, fontWeight: '700' },
    hint: { color: HOME.muted, fontSize: 12, marginTop: 1 },
    value: { minWidth: 64, textAlign: 'center', color: HOME.title, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
    btn: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: HOME.border, backgroundColor: HOME.card, alignItems: 'center', justifyContent: 'center' },
    btnOff: { opacity: 0.45 },
    btnPressed: { backgroundColor: HOME.bg },
});
