import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, CheckCheck, Send } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Accents, EmptyState, FontFamilies, GlassCard, Radii, useTinyTheme } from '@/design-system';
import { haptics } from '@/lib/haptics';
import { useKeyboardBottomInset } from '@/lib/hooks/useKeyboardBottomInset';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import { getVerticalBounceProps, VERTICAL_SCROLL_PROPS } from '@/lib/scrollDefaults';
import type { ChatMessage } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

export default function ChatThreadScreen() {
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const insets = useSafeAreaInsets();
  const { tokens } = useTinyTheme();
  const androidKeyboardHeight = useKeyboardBottomInset();
  const { refreshing, onRefresh } = usePullToRefresh();
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const currentUser = useAppStore((s) => s.currentUser);
  const conversations = useAppStore((s) => s.conversations);
  const messages = useAppStore((s) => s.messages);
  const sendMessage = useAppStore((s) => s.sendMessage);

  const [draft, setDraft] = useState('');

  const conversation = conversations.find((c) => c.id === conversationId);
  const threadMessages = useMemo(
    () => messages.filter((m) => m.conversationId === conversationId),
    [messages, conversationId]
  );

  const handleSend = () => {
    if (!conversationId || !draft.trim()) return;
    haptics.light();
    sendMessage(conversationId, draft);
    setDraft('');
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd({ animated: true });
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          style={styles.backBtn}
        >
          <ArrowLeft size={22} color={tokens.textPrimary} />
        </Pressable>
        <View style={styles.flex}>
          <Text numberOfLines={1} style={[styles.title, { color: tokens.textPrimary }]}>
            {conversation?.title ?? 'Conversation'}
          </Text>
          <Text style={[styles.sub, { color: tokens.textSecondary }]}>
            Encrypted Center Messaging
          </Text>
        </View>
      </View>

      <FlatList<ChatMessage>
        ref={listRef}
        {...VERTICAL_SCROLL_PROPS}
        {...getVerticalBounceProps(true)}
        data={threadMessages}
        keyExtractor={(m) => m.id}
        style={styles.flex}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Accents.aqua}
            colors={[Accents.aqua, Accents.coral]}
          />
        }
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const isMine = item.senderId === currentUser?.id;
          return (
            <View style={[styles.bubbleWrap, isMine ? styles.alignEnd : styles.alignStart]}>
              <GlassCard
                tintColor={isMine ? 'rgba(255, 107, 91, 0.22)' : tokens.glassFillElevated}
                style={styles.bubble}
              >
                {!isMine ? (
                  <Text style={[styles.sender, { color: Accents.aqua }]}>{item.senderName}</Text>
                ) : null}
                <Text style={[styles.body, { color: tokens.textPrimary }]}>{item.body}</Text>
                <View style={styles.metaRow}>
                  <Text style={[styles.time, { color: tokens.textMuted }]}>
                    {new Date(item.createdAt).toLocaleTimeString([], {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </Text>
                  {isMine ? (
                    <CheckCheck
                      size={13}
                      color={item.readBy.length > 1 ? Accents.aqua : tokens.textMuted}
                    />
                  ) : null}
                </View>
              </GlassCard>
            </View>
          );
        }}
        ListEmptyComponent={
          <EmptyState
            title="Start a conversation"
            subtitle="Send a note to teachers or families in this thread."
          />
        }
      />

      <View
        style={[
          styles.composer,
          {
            paddingBottom: Math.max(insets.bottom, 12) + androidKeyboardHeight,
            backgroundColor: tokens.glassFillElevated,
            borderTopColor: tokens.specularStart,
          },
        ]}
      >
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Write a warm note…"
          placeholderTextColor={tokens.textMuted}
          returnKeyType="send"
          onSubmitEditing={handleSend}
          style={[styles.input, { color: tokens.textPrimary }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send message"
          onPress={handleSend}
          style={styles.sendBtn}
        >
          <Send size={18} color="#FFF" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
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
  listContent: { flexGrow: 1, padding: 16, gap: 10 },
  bubbleWrap: { maxWidth: '84%' },
  alignEnd: { alignSelf: 'flex-end' },
  alignStart: { alignSelf: 'flex-start' },
  bubble: { borderRadius: 22 },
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
    fontFamily: FontFamilies.regular,
    fontSize: 15,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: Accents.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
