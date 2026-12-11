import { BellRing, Megaphone } from 'lucide-react-native';
import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View, type SectionListRenderItem } from 'react-native';

import { ConversationRow, handleOpenChatConversation } from '@/components/ConversationRow';
import { ScreenSectionShell } from '@/components/ScreenShell';
import { EmptyState, FontFamilies, GlassCard, useTheme } from '@/design-system';
import type { Announcement, Conversation } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

type DirectorMessagesItem =
  | { kind: 'announcement'; id: string; announcement: Announcement }
  | { kind: 'conversation'; id: string; conversation: Conversation };

type DirectorMessagesSection = {
  title: string;
  data: DirectorMessagesItem[];
};

const directorMessageKeyExtractor = (item: DirectorMessagesItem) => `${item.kind}-${item.id}`;

export default function DirectorMessagesScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const announcements = useAppStore((s) => s.announcements);
  const conversations = useAppStore((s) => s.conversations);

  const sections = useMemo<DirectorMessagesSection[]>(() => {
    const out: DirectorMessagesSection[] = [];
    if (announcements.length > 0) {
      out.push({
        title: 'Broadcasts',
        data: announcements.map((announcement) => ({
          kind: 'announcement',
          id: announcement.id,
          announcement,
        })),
      });
    }
    if (conversations.length > 0) {
      out.push({
        title: 'Conversations',
        data: conversations.map((conversation) => ({
          kind: 'conversation',
          id: conversation.id,
          conversation,
        })),
      });
    }
    return out;
  }, [announcements, conversations]);

  const handleOpenConversation = useCallback(
    (conversationId: string) => handleOpenChatConversation(conversationId),
    []
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: DirectorMessagesSection }) => (
      <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>{section.title}</Text>
    ),
    [colors.textPrimary]
  );

  const renderItem = useCallback<SectionListRenderItem<DirectorMessagesItem, DirectorMessagesSection>>(
    ({ item }) => {
      if (item.kind === 'announcement') {
        const ann = item.announcement;
        return (
          <GlassCard>
            <View style={styles.row}>
              {ann.priority === 'emergency' ? (
                <BellRing size={18} color={colors.statusDanger} />
              ) : (
                <Megaphone size={18} color={colors.brandPinkText} />
              )}
              <View style={styles.flex}>
                <Text style={[styles.title, { color: colors.textPrimary }]}>{ann.title}</Text>
                <Text style={[styles.sub, { color: colors.textSecondary }]}>{ann.body}</Text>
              </View>
            </View>
          </GlassCard>
        );
      }

      return (
        <ConversationRow
          conversation={item.conversation}
          onPressConversation={handleOpenConversation}
        />
      );
    },
    [colors.brandPinkText, colors.statusDanger, colors.textPrimary, colors.textSecondary, handleOpenConversation]
  );

  return (
    <ScreenSectionShell<DirectorMessagesItem, DirectorMessagesSection>
      title={t('tabs.messages')}
      subtitle="Broadcasts & Threads"
      showBack
      backFallback="/(center)/pulse"
      sections={sections}
      keyExtractor={directorMessageKeyExtractor}
      renderSectionHeader={renderSectionHeader}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No broadcasts or threads yet"
          subtitle="Center notices and family conversations appear cleanly here."
        />
      }
      renderItem={renderItem}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: FontFamilies.bold, fontSize: 15 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
});
