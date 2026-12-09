import { router } from 'expo-router';
import { BellRing, Megaphone, MessageCircle } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { ScreenShell } from '@/components/ScreenShell';
import { Accents, FontFamilies, GlassCard, useTinyTheme } from '@/design-system';
import { useAppStore } from '@/stores/appStore';

export default function DirectorMessagesScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const announcements = useAppStore((s) => s.announcements);
  const conversations = useAppStore((s) => s.conversations);

  return (
    <ScreenShell title={t('tabs.messages')} subtitle="Broadcasts & Threads">
      {announcements.map((ann) => (
        <GlassCard key={ann.id}>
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
      ))}

      {conversations.map((conv) => (
        <GlassCard
          key={conv.id}
          onPress={() =>
            router.push({ pathname: '/chat/[conversationId]', params: { conversationId: conv.id } })
          }
        >
          <View style={styles.row}>
            <MessageCircle size={20} color={Accents.aqua} />
            <View style={styles.flex}>
              <Text style={[styles.title, { color: tokens.textPrimary }]}>{conv.title}</Text>
              <Text numberOfLines={1} style={[styles.sub, { color: tokens.textSecondary }]}>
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
  title: { fontFamily: FontFamilies.bold, fontSize: 15 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
});

