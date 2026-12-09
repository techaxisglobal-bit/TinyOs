import { router } from 'expo-router';
import { MessageCircle, Users } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { ScreenShell } from '@/components/ScreenShell';
import { Accents, FontFamilies, GlassCard, useTinyTheme } from '@/design-system';
import { useAppStore } from '@/stores/appStore';

export default function TeacherMessagesScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const conversations = useAppStore((s) => s.conversations);
  const markConversationRead = useAppStore((s) => s.markConversationRead);

  return (
    <ScreenShell title={t('tabs.messages')} subtitle="Parent & Room Threads">
      {conversations.map((conv) => (
        <GlassCard
          key={conv.id}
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
      ))}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: FontFamilies.bold, fontSize: 15 },
  preview: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
});

