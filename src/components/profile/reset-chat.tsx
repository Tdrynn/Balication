import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { HOME } from '@/components/home/home-theme';
import { useLanguage } from '@/context/language';
import { resetChat } from '@/lib/chat-api';

const DANGER = '#EF5B4F';

type Props = {
    visible: boolean;
    onClose: () => void;
};

/**
 * Konfirmasi "Reset chat". Riwayat hanya disembunyikan dari tampilan aplikasi; pesan di database tidak dihapus.
 * Tempat: src/components/profile/reset-chat-dialog.tsx
 */
export function ResetChatDialog({ visible, onClose }: Props) {
    const { t } = useLanguage();
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);

    const close = () => {
        if (busy) return;
        setFailed(false);
        onClose();
    };

    const confirm = async () => {
        if (busy) return;
        setBusy(true);
        setFailed(false);
        try {
            await resetChat();
            onClose();
        } catch {
            setFailed(true); // dialog tetap terbuka supaya bisa dicoba lagi
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
            <View style={styles.overlay}>
                <Pressable accessibilityLabel={t('common.close')} style={StyleSheet.absoluteFill} onPress={close} />
                <View style={styles.dialog}>
                    <View style={styles.icon}>
                        <Ionicons name="chatbubble-ellipses" size={42} color="#FFFFFF" />
                    </View>
                    <Text style={styles.title}>{t('profile.resetChat.title')}</Text>
                    <Text style={styles.text}>{t('profile.resetChat.message')}</Text>
                    {failed ? <Text style={styles.error}>{t('profile.resetChat.failed')}</Text> : null}

                    <View style={styles.buttons}>
                        <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={close}
                            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
                        >
                            <Text style={styles.buttonText}>{t('common.cancel')}</Text>
                        </Pressable>
                        <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={confirm}
                            style={({ pressed }) => [styles.button, styles.buttonDanger, (pressed || busy) && styles.pressed]}
                        >
                            {busy ? (
                                <ActivityIndicator color="#FFFFFF" />
                            ) : (
                                <Text style={[styles.buttonText, styles.buttonDangerText]}>{t('profile.resetChat')}</Text>
                            )}
                        </Pressable>
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 28,
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
    },
    dialog: {
        alignSelf: 'stretch',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 26,
        paddingBottom: 22,
        borderRadius: 28,
        backgroundColor: '#FFFFFF',
    },
    icon: {
        width: 72,
        height: 72,
        borderRadius: 20,
        backgroundColor: DANGER,
        alignItems: 'center',
        justifyContent: 'center',
    },
    title: { marginTop: 14, color: HOME.title, fontSize: 26, fontWeight: '800' },
    text: { marginTop: 8, color: HOME.muted, fontSize: 13, textAlign: 'center', lineHeight: 19 },
    error: { marginTop: 10, color: DANGER, fontSize: 12, textAlign: 'center' },
    buttons: { flexDirection: 'row', gap: 12, marginTop: 22, alignSelf: 'stretch' },
    button: {
        flex: 1,
        height: 46,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: HOME.border,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFFFFF',
    },
    buttonDanger: { backgroundColor: DANGER, borderColor: DANGER },
    buttonText: { color: HOME.title, fontSize: 16, fontWeight: '700' },
    buttonDangerText: { color: '#FFFFFF' },
    pressed: { opacity: 0.75 },
});