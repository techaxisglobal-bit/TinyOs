import { BellRing, Megaphone } from 'lucide-react-native';
import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View, type ListRenderItem } from 'react-native';

import { ConversationRow, handleOpenChatConversation } from '@/components/ConversationRow';
import { ScreenListShell } from '@/components/ScreenShell';
import { EmptyState, FontFamilies, GlassCard, useTheme } from '@/design-system';
import { canAccessChild, canAccessConversation } from '@/lib/auth/rbac';
import type { Conversation } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

const conversationKeyExtractor = (conv: Conversation) => conv.id;

export default function ParentMessagesScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const children = useAppStore((s) => s.children);
  const conversations = useAppStore((s) => s.conversations);
  const announcements = useAppStore((s) => s.announcements);
  const markConversationRead = useAppStore((s) => s.markConversationRead);

  const visibleAnnouncements = useMemo(() => {
    const myClassroomIds = new Set(
      children.filter((c) => canAccessChild(currentUser, c)).map((c) => c.classroomId)
    );
    return announcements.filter(
      (ann) => !ann.classroomId || myClassroomIds.has(ann.classroomId)
    );
  }, [announcements, children, currentUser]);

  const visibleConversations = useMemo(
    () => conversations.filter((conv) => canAccessConversation(currentUser, conv)),
    [conversations, currentUser]
  );

  const handleOpenConversation = useCallback(
    (conversationId: string) => handleOpenChatConversation(conversationId, markConversationRead),
    [markConversationRead]
  );

  const renderConversation = useCallback<ListRenderItem<Conversation>>(
    ({ item: conv }) => (
      <ConversationRow
        conversation={conv}
        onPressConversation={handleOpenConversation}
        showTime
        showUnreadPillStyle="circle"
      />
    ),
    [handleOpenConversation]
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.headerBlock}>
        {visibleAnnouncements.map((ann) => {
          const isEmergency = ann.priority === 'emergency';
          return (
            <GlassCard
              key={ann.id}
              tintColor={isEmergency ? colors.surfaceBlushStrong : colors.surfaceTintedBlush}
            >
              <View style={styles.annHeader}>
                {isEmergency ? (
                  <BellRing size={16} color={colors.tintedBlushText} />
                ) : (
                  <Megaphone size={16} color={colors.brandPinkText} />
                )}
                <Text style={[styles.annBadge, { color: colors.tintedBlushText }]}>
                  {isEmergency ? 'EMERGENCY ALERT' : 'ANNOUNCEMENT'}
                </Text>
              </View>
              <Text style={[styles.annTitle, { color: colors.tintedBlushText }]}>{ann.title}</Text>
              <Text style={[styles.annBody, { color: colors.tintedBlushMuted }]}>{ann.body}</Text>
            </GlassCard>
          );
        })}

        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Conversations</Text>
      </View>
    ),
    [
      colors.brandPinkText,
      colors.surfaceBlushStrong,
      colors.surfaceTintedBlush,
      colors.textPrimary,
      colors.tintedBlushMuted,
      colors.tintedBlushText,
      visibleAnnouncements,
    ]
  );

  return (
    <ScreenListShell<Conversation>
      title={t('tabs.messages')}
      subtitle="Sunnybrook Early Learning"
      data={visibleConversations}
      keyExtractor={conversationKeyExtractor}
      listHeader={listHeader}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No teacher threads yet"
          subtitle="Classroom announcements and educator messages will appear right here."
        />
      }
      renderItem={renderConversation}
    />
  );
}

const styles = StyleSheet.create({
  headerBlock: { gap: 12 },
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
});
