import { router } from 'expo-router';
import { BellRing, Megaphone, MessageCircle, Users } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenShellHeader } from '@/components/ScreenShell';
import { Accents, EmptyState, FontFamilies, GlassCard, Radii, useTinyTheme } from '@/design-system';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import {
  getVerticalBounceProps,
  useTabBarClearance,
  VERTICAL_SCROLL_PROPS,
} from '@/lib/scrollDefaults';
import type { Announcement, Conversation } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

type ParentMsgRow =
  | { kind: 'announcement'; id: string; announcement: Announcement }
  | { kind: 'conversation'; id: string; conversation: Conversation };

interface ParentMsgSection {
  key: 'announcements' | 'conversations';
  title?: string;
  data: ParentMsgRow[];
}

export default function ParentMessagesScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const insets = useSafeAreaInsets();
  const tabClearance = useTabBarClearance();
  const { refreshing, onRefresh } = usePullToRefresh();

  const conversations = useAppStore((s) => s.conversations);
  const announcements = useAppStore((s) => s.announcements);
  const markConversationRead = useAppStore((s) => s.markConversationRead);

  const sections = useMemo<ParentMsgSection[]>(() => {
    const list: ParentMsgSection[] = [];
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
    list.push({
      key: 'conversations',
      title: 'Conversations',
      data: conversations.map((conversation) => ({
        kind: 'conversation',
        id: conversation.id,
        conversation,
      })),
    });
    return list;
  }, [announcements, conversations]);

  return (
    <SectionList<ParentMsgRow, ParentMsgSection>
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
        <ScreenShellHeader title={t('tabs.messages')} subtitle="Sunnybrook Early Learning" />
      }
      renderSectionHeader={({ section }) =>
        section.title ? (
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>{section.title}</Text>
        ) : null
      }
      renderItem={({ item }) => {
        if (item.kind === 'announcement') {
          const { announcement: ann } = item;
          return (
            <GlassCard
              tintColor={
                ann.priority === 'emergency'
                  ? 'rgba(220, 38, 38, 0.16)'
                  : 'rgba(255, 107, 91, 0.12)'
              }
            >
              <View style={styles.annHeader}>
                {ann.priority === 'emergency' ? (
                  <BellRing size={16} color={Accents.danger} />
                ) : (
                  <Megaphone size={16} color={Accents.coral} />
                )}
                <Text
                  style={[
                    styles.annBadge,
                    { color: ann.priority === 'emergency' ? Accents.danger : Accents.coral },
                  ]}
                >
                  {ann.priority === 'emergency' ? 'EMERGENCY ALERT' : 'ANNOUNCEMENT'}
                </Text>
              </View>
              <Text style={[styles.annTitle, { color: tokens.textPrimary }]}>{ann.title}</Text>
              <Text style={[styles.annBody, { color: tokens.textSecondary }]}>{ann.body}</Text>
            </GlassCard>
          );
        }

        const { conversation: conv } = item;
        return (
          <GlassCard
            onPress={() => {
              markConversationRead(conv.id);
              router.push({ pathname: '/chat/[conversationId]', params: { conversationId: conv.id } });
            }}
          >
            <View style={styles.convRow}>
              <View
                style={[
                  styles.convIcon,
                  { backgroundColor: conv.type === 'group' ? Accents.aquaSoft : Accents.violetSoft },
                ]}
              >
                {conv.type === 'group' ? (
                  <Users size={20} color={Accents.aqua} />
                ) : (
                  <MessageCircle size={20} color={Accents.violet} />
                )}
              </View>
              <View style={styles.flex}>
                <View style={styles.convTop}>
                  <Text numberOfLines={1} style={[styles.convTitle, { color: tokens.textPrimary }]}>
                    {conv.title}
                  </Text>
                  <Text style={[styles.timeText, { color: tokens.textMuted }]}>
                    {new Date(conv.lastMessageAt).toLocaleTimeString([], {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </Text>
                </View>
                <Text numberOfLines={1} style={[styles.preview, { color: tokens.textSecondary }]}>
                  {conv.lastMessagePreview}
                </Text>
              </View>
              {conv.unreadCount > 0 ? (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadText}>{conv.unreadCount}</Text>
                </View>
              ) : null}
            </View>
          </GlassCard>
        );
      }}
      ListEmptyComponent={
        <EmptyState
          title="No messages yet"
          subtitle="Messages from your child's teachers and center updates appear here."
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 18, gap: 14 },
  annHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  annBadge: {
    fontFamily: FontFamilies.bold,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  annTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 16,
  },
  annBody: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  sectionTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 16,
    marginTop: 6,
  },
  convRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  convIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  convTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  convTitle: {
    flex: 1,
    fontFamily: FontFamilies.bold,
    fontSize: 15,
  },
  timeText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
  },
  preview: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    marginTop: 3,
  },
  unreadBadge: {
    minWidth: 24,
    height: 24,
    borderRadius: Radii.pill,
    backgroundColor: Accents.coral,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: {
    color: '#FFF',
    fontFamily: FontFamilies.bold,
    fontSize: 12,
  },
});
