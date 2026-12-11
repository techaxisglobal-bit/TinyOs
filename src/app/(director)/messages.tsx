import { router } from 'expo-router';
import { BellRing, Megaphone, MessageCircle } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenShellHeader } from '@/components/ScreenShell';
import { Accents, EmptyState, FontFamilies, GlassCard, useTinyTheme } from '@/design-system';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import {
  getVerticalBounceProps,
  useTabBarClearance,
  VERTICAL_SCROLL_PROPS,
} from '@/lib/scrollDefaults';
import type { Announcement, Conversation } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

type DirectorMsgRow =
  | { kind: 'announcement'; id: string; announcement: Announcement }
  | { kind: 'conversation'; id: string; conversation: Conversation };

interface DirectorMsgSection {
  key: 'announcements' | 'conversations';
  data: DirectorMsgRow[];
}

export default function DirectorMessagesScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const insets = useSafeAreaInsets();
  const tabClearance = useTabBarClearance();
  const { refreshing, onRefresh } = usePullToRefresh();

  const announcements = useAppStore((s) => s.announcements);
  const conversations = useAppStore((s) => s.conversations);

  const sections = useMemo<DirectorMsgSection[]>(() => {
    const list: DirectorMsgSection[] = [];
    if (announcements.length > 0) {
      list.push({
        key: 'announcements',
        data: announcements.map((announcement) => ({
          kind: 'announcement',
          id: announcement.id,
          announcement,
        })),
      });
    }
    if (conversations.length > 0) {
      list.push({
        key: 'conversations',
        data: conversations.map((conversation) => ({
          kind: 'conversation',
          id: conversation.id,
          conversation,
        })),
      });
    }
    return list;
  }, [announcements, conversations]);

  return (
    <SectionList<DirectorMsgRow, DirectorMsgSection>
      {...VERTICAL_SCROLL_PROPS}
      {...getVerticalBounceProps(true)}
      sections={sections}
      keyExtractor={(item) => item.id}
      stickySectionHeadersEnabled={false}
      style={styles.flex}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={Accents.coral}
          colors={[Accents.coral, Accents.aqua]}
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
        <ScreenShellHeader title={t('tabs.messages')} subtitle="Broadcasts & Threads" />
      }
      renderItem={({ item }) => {
        if (item.kind === 'announcement') {
          const { announcement: ann } = item;
          return (
            <GlassCard>
              <View style={styles.row}>
                {ann.priority === 'emergency' ? (
                  <BellRing size={18} color={Accents.danger} />
                ) : (
                  <Megaphone size={18} color={Accents.coral} />
                )}
                <View style={styles.flex}>
                  <Text style={[styles.title, { color: tokens.textPrimary }]}>{ann.title}</Text>
                  <Text style={[styles.sub, { color: tokens.textSecondary }]}>{ann.body}</Text>
                </View>
              </View>
            </GlassCard>
          );
        }

        const { conversation: conv } = item;
        return (
          <GlassCard
            onPress={() =>
              router.push({ pathname: '/chat/[conversationId]', params: { conversationId: conv.id } })
            }
          >
            <View style={styles.row}>
              <View style={styles.iconSlot}>
                <MessageCircle size={20} color={Accents.aqua} />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.title, { color: tokens.textPrimary }]}>{conv.title}</Text>
                <Text numberOfLines={1} style={[styles.sub, { color: tokens.textSecondary }]}>
                  {conv.lastMessagePreview}
                </Text>
              </View>
            </View>
          </GlassCard>
        );
      }}
      ListEmptyComponent={
        <EmptyState title="No messages yet" subtitle="Center broadcasts and threads appear here." />
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 18, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconSlot: { alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: FontFamilies.bold, fontSize: 15 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
});
