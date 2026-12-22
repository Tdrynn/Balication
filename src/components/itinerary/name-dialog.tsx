import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { HOME, SIDE } from '@/components/home/home-theme';
import { useLanguage } from '@/context/language';

export const NAME_MAX = 60;

type Props = {
    visible: boolean;
    title: string;
    initial: string;
    confirmLabel: string;
    busy?: boolean;
    error?: string | null;
    onCancel: () => void;
    onConfirm: (name: string) => void;
};

export function NameDialog({ visible, title, initial, confirmLabel, busy, error, onCancel, onConfirm }: Props) {
    const { t } = useLanguage();
    const [value, setValue] = useState(initial);
    const [touched, setTouched] = useState(false);

    useEffect(() => {
        if (visible) {
            setValue(initial);
            setTouched(false);
        }
    }, [visible, initial]);

    const name = value.replace(/\s+/g, ' ').trim();
    const empty = name.length === 0;

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.wrap}>
                <Pressable style={StyleSheet.absoluteFill} onPress={busy ? undefined : onCancel} accessibilityLabel={t('hist.cancel')} />
                <View style={styles.card}>
                    <Text style={styles.title}>{title}</Text>
                    <Text style={styles.label}>{t('hist.nameLabel')}</Text>
                    <TextInput
                        value={value}
                        onChangeText={(v) => {
                            setValue(v);
                            setTouched(true);
                        }}
                        maxLength={NAME_MAX}
                        autoFocus
                        selectTextOnFocus
                        returnKeyType="done"
                        onSubmitEditing={() => !empty && !busy && onConfirm(name)}
                        placeholder={t('hist.namePlaceholder')}
                        placeholderTextColor={HOME.muted}
                        style={[styles.input, touched && empty && styles.inputBad]}
                    />
                    <View style={styles.meta}>
                        <Text style={[styles.hint, touched && empty && styles.bad]}>{touched && empty ? t('hist.nameRequired') : ' '}</Text>
                        <Text style={styles.hint}>
                            {name.length}/{NAME_MAX}
                        </Text>
                    </View>
                    {error ? <Text style={styles.bad}>{error}</Text> : null}
                    <View style={styles.actions}>
                        <Pressable accessibilityRole="button" onPress={onCancel} disabled={busy} style={[styles.btn, styles.ghost]}>
                            <Text style={styles.ghostText}>{t('hist.cancel')}</Text>
                        </Pressable>
                        <Pressable
                            accessibilityRole="button"
                            onPress={() => onConfirm(name)}
                            disabled={empty || busy}
                            style={[styles.btn, styles.primary, (empty || busy) && { opacity: 0.5 }]}
                        >
                            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>{confirmLabel}</Text>}
                        </Pressable>
                    </View>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    wrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', paddingHorizontal: SIDE },
    card: { backgroundColor: HOME.card, borderRadius: 20, padding: 18, gap: 6 },
    title: { color: HOME.title, fontSize: 18, fontWeight: '800', marginBottom: 6 },
    label: { color: HOME.body, fontSize: 12, fontWeight: '700' },
    input: { height: 48, borderRadius: 12, borderWidth: 1.5, borderColor: HOME.border, backgroundColor: HOME.bg, paddingHorizontal: 14, color: HOME.title, fontSize: 15 },
    inputBad: { borderColor: HOME.error },
    meta: { flexDirection: 'row', justifyContent: 'space-between' },
    hint: { color: HOME.muted, fontSize: 11.5 },
    bad: { color: HOME.error, fontSize: 12, fontWeight: '700' },
    actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
    btn: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
    ghost: { borderWidth: 1.5, borderColor: HOME.border },
    ghostText: { color: HOME.title, fontWeight: '800', fontSize: 14 },
    primary: { backgroundColor: HOME.dark },
    primaryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
