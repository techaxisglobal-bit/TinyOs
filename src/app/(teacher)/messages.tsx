import { router } from 'expo-router';
import { MessageCircle, Users } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenShellHeader } from '@/components/ScreenShell';
import { Accents, EmptyState, FontFamilies, GlassCard, useTinyTheme } from '@/design-system';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import {
  getVerticalBounceProps,
  useTabBarClearance,
  VERTICAL_SCROLL_PROPS,
} from '@/lib/scrollDefaults';
import type { Conversation } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

export default function TeacherMessagesScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const insets = useSafeAreaInsets();
  const tabClearance = useTabBarClearance();
  const { refreshing, onRefresh } = usePullToRefresh();

  const conversations = useAppStore((s) => s.conversations);
  const markConversationRead = useAppStore((s) => s.markConversationRead);

  return (
    <FlatList<Conversation>
      {...VERTICAL_SCROLL_PROPS}
      {...getVerticalBounceProps(true)}
      data={conversations}
      keyExtractor={(conv) => conv.id}
      style={styles.flex}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={Accents.aqua}
          colors={[Accents.aqua, Accents.coral]}
        />
      }
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingTop: insets.top + 8,
          paddingBottom: tabClearance,
        },
      ]}
      ListHeaderComponent={
        <ScreenShellHeader title={t('tabs.messages')} subtitle="Parent & Room Threads" />
      }
      renderItem={({ item: conv }) => (
        <GlassCard
          onPress={() => {
            markConversationRead(conv.id);
            router.push({ pathname: '/chat/[conversationId]', params: { conversationId: conv.id } });
          }}
        >
          <View style={styles.row}>
            <View
              style={[
                styles.iconBox,
                { backgroundColor: conv.type === 'group' ? Accents.aquaSoft : Accents.coralSoft },
              ]}
            >
              {conv.type === 'group' ? (
                <Users size={20} color={Accents.aqua} />
              ) : (
                <MessageCircle size={20} color={Accents.coral} />
              )}
            </View>
            <View style={styles.flex}>
              <Text style={[styles.title, { color: tokens.textPrimary }]}>{conv.title}</Text>
              <Text numberOfLines={1} style={[styles.preview, { color: tokens.textSecondary }]}>
                {conv.lastMessagePreview}
              </Text>
            </View>
          </View>
        </GlassCard>
      )}
      ListEmptyComponent={
        <EmptyState
          title="No conversations yet"
          subtitle="Room and parent threads will appear here."
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 18, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: FontFamilies.bold, fontSize: 15 },
  preview: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
});
