import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AiMessage,
  SuggestionChip,
  TypingIndicator,
  UserMessage,
  type ChatMessage,
} from '@/components/chat/chat-parts';
import { HOME, SIDE } from '@/components/home/home-theme';
import { useAuth } from '@/context/auth';
import { useLanguage } from '@/context/language';
import { PlanCard } from '@/components/chat/plan-card';
import { ResetChatDialog } from '@/components/profile/reset-chat-dialog';
import {
  askAI,
  chatCopy,
  fetchChatHistory,
  useChatResetVersion,
  type ChatPlan,
} from '@/lib/chat-api';

const ORNAMENT = require('@/assets/images/decoration.png');
const ORNAMENT_RATIO = 1.6;

const GREETING =
  "Hi! I'm your Balication AI.\nAsk me anything about Bali - from travel recommendations, activities, accommodation, to custom itineraries.\n\nHow can I help you today?";

type ChatItem = ChatMessage & { plan?: ChatPlan };

const greeting = (): ChatItem => ({ id: 'greeting', role: 'ai', text: GREETING, time: new Date() });

export default function ChatbotScreen() {
  const insets = useSafeAreaInsets();
  const { width, height: windowHeight } = useWindowDimensions();
  const { account } = useAuth();
  const { language, t } = useLanguage();
  const copy = chatCopy(language);
  const initial = (account?.name ?? 'U').trim().charAt(0).toUpperCase() || 'U';

  const [messages, setMessages] = useState<ChatItem[]>(() => [greeting()]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const counter = useRef(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const signedIn = Boolean(account);
  const touched = useRef(false);
  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    fetchChatHistory(language, controller.signal)
      .then((items) => {
        if (!alive.current || touched.current || items.length === 0) return;
        setMessages([greeting(), ...items]);
      })
      .catch(() => {
        
      });
    return () => controller.abort();
  }, [signedIn]);

  const resetVersion = useChatResetVersion();
  useEffect(() => {
    if (resetVersion === 0) return;
    touched.current = false;
    setMessages([greeting()]);
  }, [resetVersion]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const NAV_CLEARANCE = Platform.select({
  ios: 30 + insets.bottom,
  android: 100 + insets.bottom,
  default: 98,
});
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const [reserved, setReserved] = useState(0);
  const measureReserved = () => {
    rootRef.current?.measureInWindow((_x, y, _w, h) => {
      if (h > 0) setReserved(Math.max(0, Math.round(windowHeight - (y + h))));
    });
  };
  const bottomSpace = keyboardOpen ? 8 : Math.max(8, NAV_CLEARANCE - reserved);

  const source = Image.resolveAssetSource(ORNAMENT);
  const sw = source?.width;
  const sh = source?.height;
  const ornamentRatio = sw && sh ? sw / sh : ORNAMENT_RATIO;

  const hasConversation = messages.some((m) => m.role === 'user');

  const push = (message: Omit<ChatItem, 'id' | 'time'>) => {
    counter.current += 1;
    setMessages((prev) => [
      ...prev,
      { ...message, id: `m${counter.current}`, time: new Date() },
    ]);
  };

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || busy) return;

    setInput('');
    touched.current = true;
    push({ role: 'user', text });
    setBusy(true);

    const history = messages
      .filter((m) => m.id !== 'greeting')
      .slice(-10)
      .map((m) => ({
        role: m.role === 'ai' ? ('assistant' as const) : ('user' as const),
        text: m.text.slice(0, 1500),
      }));

    try {
      const reply = await askAI(text, { language, history });
      if (alive.current) push({ role: 'ai', text: reply.text, places: reply.places, plan: reply.plan });
    } catch {
      if (alive.current) {
        push({
          role: 'ai',
          text: copy.unreachable,
        });
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const canSend = input.trim().length > 0 && !busy;

  return (
    <View ref={rootRef} onLayout={measureReserved} style={styles.root}>
      <StatusBar style="dark" />

      <Image
        source={ORNAMENT}
        resizeMode="cover"
        pointerEvents="none"
        style={[styles.ornament, { width, height: width / ornamentRatio }]}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior="padding"
        keyboardVerticalOffset={0}
      >
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <Text style={styles.brand}>Chatbot</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('profile.resetChat')}
            hitSlop={10}
            onPress={() => setConfirmReset(true)}
            style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]}
          >
            <Ionicons name="refresh" size={20} color="red" />
          </Pressable>
        </View>
        <ResetChatDialog visible={confirmReset} onClose={() => setConfirmReset(false)} />

        <View style={styles.chatArea}>
          <ScrollView
            ref={scrollRef}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.chatContent}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          >
            {messages.map((message) =>
              message.role === 'ai' ? (
                <View key={message.id}>
                  <AiMessage message={message.id === 'greeting' ? { ...message, text: copy.greeting } : message} />
                  {message.plan ? <PlanCard plan={message.plan} /> : null}
                </View>
              ) : (
                <UserMessage key={message.id} message={message} initial={initial} />
              ),
            )}

            {busy ? <TypingIndicator /> : null}

            {!hasConversation ? (
              <View style={styles.chipsWrap}>
                {copy.suggestions.slice(0, 4).map((item) => (
                  <SuggestionChip
                    key={item.label}
                    label={item.label}
                    icon={item.icon}
                    onPress={() => send(item.label)}
                  />
                ))}
              </View>
            ) : null}
          </ScrollView>
        </View>

        {hasConversation && !busy ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={styles.chipStripScroll}
            contentContainerStyle={styles.chipStrip}
          >
            {copy.suggestions.map((item) => (
              <SuggestionChip
                key={item.label}
                label={item.label}
                icon={item.icon}
                onPress={() => send(item.label)}
              />
            ))}
          </ScrollView>
        ) : null}

        <View style={[styles.inputRow, { paddingBottom: bottomSpace }]}>
          <View style={styles.inputBox}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder={copy.placeholder}
              placeholderTextColor={HOME.muted}
              returnKeyType="send"
              multiline
              blurOnSubmit
              onSubmitEditing={() => send()}
              style={styles.input}
            />
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.send}
            disabled={!canSend}
            onPress={() => send()}
            style={({ pressed }) => [
              styles.send,
              !canSend && styles.sendDisabled,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="send" size={22} color="#FFFFFF" style={styles.sendIcon} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: HOME.bg,
  },
  flex: {
    flex: 1,
  },
  ornament: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    opacity: 0.35,
  },
  pressed: {
    opacity: 0.8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: SIDE,
    paddingBottom: 12,
  },
  brand: {
    flex: 1,
    color: HOME.title,
    fontSize: 22,
    fontWeight: '800',
  },
  resetButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: HOME.border,
    backgroundColor: "#FBD9D5",
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatArea: {
    flex: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: HOME.border,
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    overflow: 'hidden',
  },
  chatContent: {
    paddingTop: 20,
    paddingBottom: 8,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: SIDE,
    marginTop: 2,
  },
  chipStripScroll: {
    flexGrow: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
  },
  chipStrip: {
    gap: 8,
    paddingHorizontal: SIDE,
    paddingVertical: 8,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: SIDE,
    paddingTop: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
  },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: '#9BBFB9',
    backgroundColor: '#FFFFFF',
  },
  input: {
    flex: 1,
    maxHeight: 96,
    paddingVertical: 10,
    color: HOME.title,
    fontSize: 14,
  },
  send: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: HOME.dark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: {
    opacity: 0.45,
  },
  sendIcon: {
    marginLeft: 2,
  },
});
