import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { HOME } from '@/components/home/home-theme';
import { ProfileDialog } from '@/components/profile/profile-dialog';
import { useLanguage } from '@/context/language';

type Props = {
    visible: boolean;
    onClose: () => void;
    name: string;
    email: string;
    onSave: (name: string) => void;
};

const MAX_NAME = 40;

export function AccountDialog({ visible, onClose, name, email, onSave }: Props) {
    const { t } = useLanguage();
    const router = useRouter();
    const [draft, setDraft] = useState<string | null>(null);
    const value = draft ?? name;
    const trimmed = value.trim();

    const close = () => {
        setDraft(null);
        onClose();
    };

    const changeEmail = () => {
        if (trimmed.length > 0 && trimmed !== name) onSave(trimmed);
        close();
        router.push('/change-email');
    };

    return (
        <ProfileDialog
            visible={visible}
            onClose={close}
            icon="person"
            title={t('profile.account')}
            text={t('account.text')}
            confirmLabel={t('common.save')}
            confirmDisabled={trimmed.length === 0}
            onConfirm={() => {
                onSave(trimmed);
                close();
            }}
        >
            <View style={styles.field}>
                <Text style={styles.label}>{t('account.name')}</Text>
                <TextInput
                    value={value}
                    onChangeText={setDraft}
                    maxLength={MAX_NAME}
                    autoCapitalize="words"
                    returnKeyType="done"
                    placeholder={t('account.name')}
                    placeholderTextColor={HOME.muted}
                    style={styles.input}
                />
                {trimmed.length === 0 ? (
                    <Text style={styles.error}>{t('account.nameRequired')}</Text>
                ) : null}
            </View>

            <View style={styles.field}>
                <Text style={styles.label}>{t('account.email')}</Text>
                <View style={[styles.input, styles.readonly]}>
                    <Text style={styles.readonlyText} numberOfLines={1}>
                        {email || '-'}
                    </Text>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('profile.changeEmail')}
                        hitSlop={8}
                        onPress={changeEmail}
                    >
                        <Text style={styles.change}>{t('profile.changeEmail')}</Text>
                    </Pressable>
                </View>
            </View>
        </ProfileDialog>
    );
}

const styles = StyleSheet.create({
    field: {
        gap: 6,
        marginBottom: 10,
    },
    label: {
        color: HOME.title,
        fontSize: 13,
        fontWeight: '700',
    },
    input: {
        height: 46,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: HOME.border,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        color: HOME.title,
        fontSize: 15,
    },
    readonly: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        backgroundColor: '#F1F6F5',
    },
    readonlyText: {
        flex: 1,
        color: HOME.muted,
        fontSize: 15,
    },
    change: {
        color: HOME.primary,
        fontSize: 13,
        fontWeight: '800',
    },
    error: {
        color: HOME.error,
        fontSize: 12,
    },
});