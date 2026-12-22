import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, CheckCheck, Send } from 'lucide-react-native';
import React, { type ComponentRef, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItem,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyboardScreen } from '@/components/KeyboardScreen';
import {
  EmptyState,
  FontFamilies,
  GlassButton,
  Radii,
  getSafeTopInset,
  useKeyboardAware,
  useTheme,
} from '@/design-system';
import { safeBack } from '@/lib/auth/navigation';
import { canAccessConversation } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import type { ChatMessage } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

const messageKeyExtractor = (m: ChatMessage) => m.id;

const ChatMessageBubble = memo(function ChatMessageBubble({
  message,
  isMine,
}: {
  message: ChatMessage;
  isMine: boolean;
}) {
  const { colors, isDark } = useTheme();
  const bubbleFill = isMine
    ? colors.brandPrimary
    : isDark
      ? colors.surfaceTintedLavender
      : colors.brandLavender;
  const bubbleTextColor = isMine ? colors.textOnViolet : colors.tintedLavenderText;
  const metaColor = isMine ? colors.textOnVioletMuted : colors.tintedLavenderMuted;
  const senderColor = isDark ? colors.brandLavender : colors.tintedLavenderText;

  const formattedTime = useMemo(
    () =>
      new Date(message.createdAt).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      }),
    [message.createdAt]
  );

  return (
    <View style={[styles.bubbleWrap, isMine ? styles.alignEnd : styles.alignStart]}>
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: bubbleFill,
            borderColor: isMine ? colors.brandPrimary : colors.cardBorder,
          },
        ]}
      >
        {!isMine ? (
          <Text style={[styles.sender, { color: senderColor }]}>{message.senderName}</Text>
        ) : null}
        <Text style={[styles.body, { color: bubbleTextColor }]}>{message.body}</Text>
        <View style={styles.metaRow}>
          <Text style={[styles.time, { color: metaColor }]}>{formattedTime}</Text>
          {isMine ? (
            <CheckCheck
              size={13}
              color={message.readBy.length > 1 ? colors.brandPink : metaColor}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
});

interface ChatThreadContentProps {
  conversationTitle: string;
  threadMessages: ChatMessage[];
  currentUserId?: string;
  draft: string;
  onChangeDraft: (next: string) => void;
  onSend: () => void;
}

function ChatThreadContent({
  conversationTitle,
  threadMessages,
  currentUserId,
  draft,
  onChangeDraft,
  onSend,
}: ChatThreadContentProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const keyboardAware = useKeyboardAware();
  const keyboardVisible = keyboardAware?.keyboardVisible ?? false;
  const refreshWorkspaceData = useAppStore((s) => s.refreshWorkspaceData);
  const [refreshing, setRefreshing] = useState(false);

  const listRef = useRef<FlatList<ChatMessage>>(null);
  const composerRef = useRef<ComponentRef<typeof TextInput>>(null);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    haptics.light();
    try {
      await refreshWorkspaceData();
    } finally {
      setRefreshing(false);
    }
  }, [refreshWorkspaceData]);

  useEffect(() => {
    if (keyboardVisible && threadMessages.length > 0) {
      const timer = setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [keyboardVisible, threadMessages.length]);

  const handleSubmit = useCallback(() => {
    onSend();
    if (threadMessages.length > 0) {
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    }
  }, [onSend, threadMessages.length]);

  const renderMessageItem = useCallback<ListRenderItem<ChatMessage>>(
    ({ item }) => (
      <ChatMessageBubble
        message={item}
        isMine={item.senderId === currentUserId}
      />
    ),
    [currentUserId]
  );

  return (
    <>
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.background,
            paddingTop: getSafeTopInset(insets.top) + 8,
            paddingLeft: Math.max(16, insets.left + 8),
            paddingRight: Math.max(16, insets.right + 8),
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => safeBack()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressedScale]}
        >
          <ArrowLeft size={22} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {conversationTitle}
          </Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]}>
            Encrypted Center Messaging
          </Text>
        </View>
      </View>

      <FlatList
        ref={listRef}
        style={[styles.flex, { backgroundColor: colors.background }]}
        data={threadMessages}
        keyExtractor={messageKeyExtractor}
        initialNumToRender={16}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustKeyboardInsets={false}
        bounces={Platform.OS === 'ios'}
        alwaysBounceVertical={Platform.OS === 'ios'}
        overScrollMode="auto"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.brandPrimary}
            colors={[colors.brandPrimary]}
          />
        }
        contentContainerStyle={[
          styles.listContent,
          {
            paddingLeft: Math.max(16, insets.left + 8),
            paddingRight: Math.max(16, insets.right + 8),
          },
        ]}
        renderItem={renderMessageItem}
      />

      <View
        testID="chat-composer-bar"
        style={[
          styles.composer,
          {
            paddingBottom: keyboardVisible ? 10 : Math.max(insets.bottom, 12),
            paddingLeft: Math.max(16, insets.left + 8),
            paddingRight: Math.max(16, insets.right + 8),
            backgroundColor: isDark ? colors.surfaceDock : colors.glassFillElevated,
            borderTopColor: colors.divider,
          },
        ]}
      >
        <TextInput
          ref={composerRef}
          nativeID="chat-message-composer"
          testID="chat-composer-input"
          value={draft}
          onChangeText={onChangeDraft}
          placeholder="Write a warm note…"
          placeholderTextColor={colors.textMuted}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          autoCapitalize="sentences"
          returnKeyType="send"
          blurOnSubmit={false}
          onFocus={() => {
            requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
          }}
          onSubmitEditing={handleSubmit}
          style={[styles.input, { color: colors.textPrimary }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send message"
          onPress={handleSubmit}
          style={({ pressed }) => [
            styles.sendBtn,
            { backgroundColor: colors.brandPrimary },
            pressed && styles.pressedScale,
          ]}
        >
          <Send size={18} color={colors.textOnViolet} />
        </Pressable>
      </View>
    </>
  );
}

export default function ChatThreadScreen() {
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const conversations = useAppStore((s) => s.conversations);
  const messages = useAppStore((s) => s.messages);
  const sendMessage = useAppStore((s) => s.sendMessage);

  const [draft, setDraft] = useState('');

  const candidateConversation = useMemo(
    () => conversations.find((c) => c.id === conversationId),
    [conversationId, conversations]
  );
  const conversation = canAccessConversation(currentUser, candidateConversation)
    ? candidateConversation
    : undefined;
  const threadMessages = useMemo(
    () => (conversation ? messages.filter((m) => m.conversationId === conversation.id) : []),
    [messages, conversation]
  );

  const handleSend = useCallback(() => {
    if (!conversation || !conversationId || !draft.trim()) return;
    haptics.light();
    sendMessage(conversationId, draft);
    setDraft('');
  }, [conversation, conversationId, draft, sendMessage]);

  if (!conversation) {
    return (
      <View
        style={[
          styles.flex,
          {
            backgroundColor: colors.background,
            paddingTop: getSafeTopInset(insets.top) + 16,
            paddingBottom: insets.bottom + 24,
            paddingLeft: Math.max(20, insets.left + 12),
            paddingRight: Math.max(20, insets.right + 12),
            gap: 16,
          },
        ]}
      >
        <StatusBar style="auto" />
        <EmptyState
          variant="error"
          title="Conversation unavailable"
          subtitle="You do not have permission to view this thread."
        />
        <GlassButton label="Return to Messages" onPress={() => safeBack()} />
      </View>
    );
  }

  return (
    <KeyboardScreen scrollable={false} applyTopSafeArea={false}>
      <ChatThreadContent
        conversationTitle={conversation.title ?? 'Conversation'}
        threadMessages={threadMessages}
        currentUserId={currentUser?.id}
        draft={draft}
        onChangeDraft={setDraft}
        onSend={handleSend}
      />
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  backBtn: { width: 44, height: 44, justifyContent: 'center' },
  title: { fontFamily: FontFamilies.bold, fontSize: 18 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 12 },
  listContent: { padding: 16, gap: 10 },
  bubbleWrap: { maxWidth: '84%' },
  alignEnd: { alignSelf: 'flex-end' },
  alignStart: { alignSelf: 'flex-start' },
  bubble: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  sender: { fontFamily: FontFamilies.bold, fontSize: 12, marginBottom: 2 },
  body: { fontFamily: FontFamilies.regular, fontSize: 15, lineHeight: 20 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 4 },
  time: { fontFamily: FontFamilies.medium, fontSize: 11 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 112,
    paddingVertical: 10,
    fontFamily: FontFamilies.regular,
    fontSize: 15,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedScale: {
    opacity: 0.78,
    transform: [{ scale: 0.94 }],
  },
});
