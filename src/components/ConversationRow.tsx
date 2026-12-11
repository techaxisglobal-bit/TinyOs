import { router } from 'expo-router';
import { MessageCircle, Users } from 'lucide-react-native';
import React, { memo, useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CloudBadge, FontFamilies, GlassCard, Radii, useTheme } from '@/design-system';
import type { Conversation } from '@/lib/types/domain';

export interface ConversationRowProps {
  conversation: Conversation;
  onPressConversation: (conversationId: string) => void;
  showTime?: boolean;
  showUnreadPillStyle?: 'badge' | 'circle';
  tintAlternateDirect?: boolean;
}

function ConversationRowComponent({
  conversation,
  onPressConversation,
  showTime = false,
  showUnreadPillStyle = 'circle',
  tintAlternateDirect = false,
}: ConversationRowProps) {
  const { colors } = useTheme();

  const formattedTime = useMemo(() => {
    if (!showTime) return null;
    return new Date(conversation.lastMessageAt).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
  }, [conversation.lastMessageAt, showTime]);

  const handlePress = useCallback(() => {
    onPressConversation(conversation.id);
  }, [conversation.id, onPressConversation]);

  const isGroup = conversation.type === 'group';
  const iconBg = tintAlternateDirect
    ? isGroup
      ? colors.surfaceTintedLavender
      : colors.surfaceTintedBlush
    : colors.surfaceTintedLavender;
  const iconColor = tintAlternateDirect
    ? isGroup
      ? colors.tintedLavenderText
      : colors.tintedBlushText
    : colors.brandPrimaryText;

  return (
    <GlassCard
      onPress={handlePress}
      accessibilityLabel={`Open conversation with ${conversation.title}`}
    >
      <View style={styles.convRow}>
        <View style={[styles.convIcon, { backgroundColor: iconBg }]}>
          {isGroup ? (
            <Users size={20} color={iconColor} />
          ) : (
            <MessageCircle size={20} color={iconColor} />
          )}
        </View>
        <View style={styles.flex}>
          <View style={styles.convTop}>
            <Text style={[styles.convTitle, { color: colors.textPrimary }]}>
              {conversation.title}
            </Text>
            {formattedTime ? (
              <Text style={[styles.timeText, { color: colors.textMuted }]}>{formattedTime}</Text>
            ) : null}
            {showUnreadPillStyle === 'badge' && conversation.unreadCount > 0 ? (
              <CloudBadge label={`${conversation.unreadCount}`} tone="blush" dot />
            ) : null}
          </View>
          <Text numberOfLines={2} style={[styles.preview, { color: colors.textSecondary }]}>
            {conversation.lastMessagePreview}
          </Text>
        </View>
        {showUnreadPillStyle === 'circle' && conversation.unreadCount > 0 ? (
          <View style={[styles.unreadBadge, { backgroundColor: colors.brandPink }]}>
            <Text style={[styles.unreadText, { color: colors.textOnBrightBlush }]}>
              {conversation.unreadCount}
            </Text>
          </View>
        ) : null}
      </View>
    </GlassCard>
  );
}

export const ConversationRow = memo(ConversationRowComponent);

export function handleOpenChatConversation(conversationId: string, markRead?: (id: string) => void) {
  markRead?.(conversationId);
  router.push({ pathname: '/chat/[conversationId]', params: { conversationId } });
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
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
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  convTitle: {
    flexGrow: 1,
    flexShrink: 1,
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: {
    fontFamily: FontFamilies.bold,
    fontSize: 12,
  },
});
