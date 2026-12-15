import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ProfileDialog } from '@/components/profile/profile-dialog';
import { useLanguage } from '@/context/language';
import type { LocateResult } from '@/hooks/use-regency';
import { REGENCIES } from '@/lib/regencies';
import { regencyLabel } from '@/lib/regency-label';
import type { TranslationKey } from '@/lib/translations';

import { HOME } from './home-theme';

type Props = {
    visible: boolean;
    selectedId: string;
    auto: boolean;
    onSelect: (id: string) => void;
    onLocate: () => Promise<LocateResult>;
    onClose: () => void;
};

const MESSAGE_KEYS: Record<Exclude<LocateResult, 'ok'>, TranslationKey> = {
    denied: 'picker.denied',
    outside: 'picker.outside',
    error: 'picker.error',
};

const AUTO = '__auto__';

export function RegencyPicker({ visible, selectedId, auto, onSelect, onLocate, onClose }: Props) {
    const { t } = useLanguage();
    const [draft, setDraft] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [messageKey, setMessageKey] = useState<TranslationKey | null>(null);

    const selected = draft ?? (auto ? AUTO : selectedId);

    const close = () => {
        setDraft(null);
        setMessageKey(null);
        onClose();
    };

    const pick = (value: string) => {
        setDraft(value);
        setMessageKey(null);
    };

    const handleSave = async () => {
        if (busy) return;

        if (draft === null) {
            close();
            return;
        }

        if (draft === AUTO) {
            setBusy(true);
            setMessageKey(null);
            const result = await onLocate();
            setBusy(false);

            if (result === 'ok') {
                close();
            } else {
                setMessageKey(MESSAGE_KEYS[result]);
            }
            return;
        }

        onSelect(draft);
        close();
    };

    return (
        <ProfileDialog
            visible={visible}
            onClose={close}
            icon="location"
            title={t('picker.title')}
            confirmLabel={t('common.save')}
            onConfirm={handleSave}
        >
            <View style={styles.wrap}>
                <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={styles.list}
                    showsVerticalScrollIndicator={false}
                    nestedScrollEnabled
                >
                    <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{ selected: selected === AUTO, busy }}
                        disabled={busy}
                        onPress={() => pick(AUTO)}
                        style={[styles.row, selected === AUTO && styles.rowOn]}
                    >
                        <View style={styles.rowLabel}>
                            <Ionicons name="navigate" size={18} color={HOME.primary} />
                            <Text style={[styles.rowText, selected === AUTO && styles.rowTextOn]}>
                                {t('picker.useMyLocation')}
                            </Text>
                        </View>
                        {busy ? (
                            <ActivityIndicator color={HOME.primary} />
                        ) : (
                            <View style={[styles.radio, selected === AUTO && styles.radioOn]}>
                                {selected === AUTO ? (
                                    <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                                ) : null}
                            </View>
                        )}
                    </Pressable>

                    {REGENCIES.map((regency) => {
                        const on = selected === regency.id;
                        return (
                            <Pressable
                                key={regency.id}
                                accessibilityRole="radio"
                                accessibilityState={{ selected: on }}
                                disabled={busy}
                                onPress={() => pick(regency.id)}
                                style={[styles.row, on && styles.rowOn]}
                            >
                                <Text style={[styles.rowText, on && styles.rowTextOn]}>
                                    {regencyLabel(regency, t)}
                                </Text>
                                <View style={[styles.radio, on && styles.radioOn]}>
                                    {on ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
                                </View>
                            </Pressable>
                        );
                    })}
                </ScrollView>

                {messageKey ? <Text style={styles.message}>{t(messageKey)}</Text> : null}
            </View>
        </ProfileDialog>
    );
}

const styles = StyleSheet.create({
    wrap: {
        gap: 8,
    },
    scroll: {
        maxHeight: 320,
    },
    list: {
        gap: 8,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 50,
        paddingHorizontal: 16,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: HOME.border,
        backgroundColor: '#FFFFFF',
    },
    rowOn: {
        borderColor: HOME.primary,
        backgroundColor: '#EAF7F5',
    },
    rowLabel: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    rowText: {
        color: HOME.body,
        fontSize: 15,
    },
    rowTextOn: {
        color: HOME.title,
        fontWeight: '800',
    },
    radio: {
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 1.5,
        borderColor: HOME.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    radioOn: {
        backgroundColor: HOME.primary,
        borderColor: HOME.primary,
    },
    message: {
        color: HOME.error,
        fontSize: 13,
        lineHeight: 18,
    },
});