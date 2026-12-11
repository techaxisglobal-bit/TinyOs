import { Megaphone } from 'lucide-react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View, type ListRenderItem } from 'react-native';

import { ConversationRow, handleOpenChatConversation } from '@/components/ConversationRow';
import { KeyboardModal } from '@/components/KeyboardModal';
import { ScreenListShell } from '@/components/ScreenShell';
import {
  CloudBadge,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  useTheme,
} from '@/design-system';
import { canAccessConversation, getAccessibleClassrooms } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import type { Conversation } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

const teacherConvKeyExtractor = (conv: Conversation) => conv.id;

export default function TeacherMessagesScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const classrooms = useAppStore((s) => s.classrooms);
  const activeClassroomId = useAppStore((s) => s.activeClassroomId);
  const conversations = useAppStore((s) => s.conversations);
  const announcements = useAppStore((s) => s.announcements);
  const markConversationRead = useAppStore((s) => s.markConversationRead);
  const postAnnouncement = useAppStore((s) => s.postAnnouncement);

  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const titleRef = useRef<GlassInputHandle>(null);
  const bodyRef = useRef<GlassInputHandle>(null);

  const visibleRooms = useMemo(
    () => getAccessibleClassrooms(currentUser, classrooms),
    [classrooms, currentUser]
  );
  const room = useMemo(
    () => visibleRooms.find((c) => c.id === activeClassroomId) ?? visibleRooms[0],
    [activeClassroomId, visibleRooms]
  );
  const visibleAnnouncements = useMemo(() => {
    const visibleRoomIds = new Set(visibleRooms.map((r) => r.id));
    return announcements.filter((ann) => !ann.classroomId || visibleRoomIds.has(ann.classroomId));
  }, [announcements, visibleRooms]);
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
        showUnreadPillStyle="badge"
        tintAlternateDirect
      />
    ),
    [handleOpenConversation]
  );

  const handleBroadcast = () => {
    if (!title.trim()) {
      haptics.error();
      setTitleError('Enter a headline for this class broadcast.');
      titleRef.current?.focus();
      return;
    }
    haptics.success();
    postAnnouncement({
      title: title.trim(),
      body: body.trim() || title.trim(),
      priority: 'normal',
      classroomId: room?.id ?? null,
    });
    setTitle('');
    setBody('');
    setTitleError(null);
    setBroadcastOpen(false);
    useToastStore.getState().show({
      title: `Broadcast sent to ${room?.name ?? 'Class'}`,
      tone: 'violet',
    });
  };

  const listHeader =
    visibleAnnouncements.length > 0 ? (
      <View style={styles.headerBlock}>
        {visibleAnnouncements.slice(0, 2).map((ann) => (
          <GlassCard key={ann.id} tintColor={colors.surfaceTintedBlush}>
            <View style={styles.annHead}>
              <Megaphone size={14} color={colors.tintedBlushText} />
              <CloudBadge label={ann.classroomId ? 'Class Broadcast' : 'Center Notice'} tone="blush" />
            </View>
            <Text style={[styles.title, { color: colors.tintedBlushText }]}>{ann.title}</Text>
            <Text style={[styles.preview, { color: colors.tintedBlushMuted }]}>{ann.body}</Text>
          </GlassCard>
        ))}
      </View>
    ) : undefined;

  return (
    <ScreenListShell<Conversation>
      title={t('tabs.messages')}
      subtitle="Parent Threads & Class Broadcasts"
      rightSlot={
        <GlassButton
          label="Broadcast"
          variant="blush"
          icon={<Megaphone size={15} color={colors.textOnBrightBlush} />}
          onPress={() => setBroadcastOpen(true)}
        />
      }
      data={visibleConversations}
      keyExtractor={teacherConvKeyExtractor}
      listHeader={listHeader}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No parent conversations yet"
          subtitle="Messages from families in your assigned classrooms appear right here."
        />
      }
      renderItem={renderConversation}
      overlayChildren={
        <KeyboardModal
          visible={broadcastOpen}
          onClose={() => {
            setTitleError(null);
            setBroadcastOpen(false);
          }}
        >
          <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
            Broadcast to {room?.name ?? 'Class'} Families
          </Text>
          <GlassInput
            ref={titleRef}
            name="teacher-broadcast-headline"
            label="Headline"
            value={title}
            onChangeText={(next) => {
              setTitle(next);
              setTitleError(null);
            }}
            autoCapitalize="sentences"
            placeholder="Muddy buddy rainboots tomorrow!"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => bodyRef.current?.focus()}
            error={titleError ?? undefined}
          />
          <GlassInput
            ref={bodyRef}
            name="teacher-broadcast-body"
            label="Message"
            value={body}
            onChangeText={setBody}
            multiline
            autoCapitalize="sentences"
            placeholder="Share calm reminder details for parents…"
          />
          <View style={styles.modalActions}>
            <GlassButton
              label="Cancel"
              variant="ghost"
              style={styles.modalBtn}
              onPress={() => setBroadcastOpen(false)}
            />
            <GlassButton
              label="Send Class Alert"
              variant="primary"
              style={styles.modalBtn}
              onPress={handleBroadcast}
            />
          </View>
        </KeyboardModal>
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerBlock: { gap: 12 },
  annHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: FontFamilies.bold, fontSize: 15 },
  preview: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
  modalTitle: { fontFamily: FontFamilies.bold, fontSize: 18 },
  modalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  modalBtn: { flexGrow: 1, minWidth: 110 },
});
