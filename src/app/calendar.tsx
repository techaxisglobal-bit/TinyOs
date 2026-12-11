import { Calendar, CheckCircle2, MapPin } from 'lucide-react-native';
import React, { memo, useCallback } from 'react';
import { StyleSheet, Text, View, type ListRenderItem } from 'react-native';

import { ScreenListShell } from '@/components/ScreenShell';
import {
  CloudBadge,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  useTheme,
} from '@/design-system';
import { haptics } from '@/lib/haptics';
import type { CalendarEvent } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

const calendarKeyExtractor = (ev: CalendarEvent) => ev.id;

const CalendarEventCard = memo(function CalendarEventCard({
  event,
  onToggleRsvp,
}: {
  event: CalendarEvent;
  onToggleRsvp: (ev: CalendarEvent) => void;
}) {
  const { colors } = useTheme();
  const handlePress = useCallback(() => {
    onToggleRsvp(event);
  }, [event, onToggleRsvp]);

  return (
    <GlassCard elevated={event.category === 'meeting'}>
      <View style={styles.topRow}>
        <CloudBadge
          label={event.category.toUpperCase()}
          tone={event.category === 'meeting' ? 'blush' : event.category === 'event' ? 'violet' : 'lavender'}
        />
        <Text style={[styles.dateText, { color: colors.linkText }]}>{event.dateLabel}</Text>
      </View>

      <Text style={[styles.title, { color: colors.textPrimary }]}>{event.title}</Text>
      <Text style={[styles.desc, { color: colors.textSecondary }]}>{event.description}</Text>

      <View style={styles.metaRow}>
        <View style={styles.metaItem}>
          <Calendar size={14} color={colors.textMuted} />
          <Text style={[styles.metaText, { color: colors.textMuted }]}>{event.timeRange}</Text>
        </View>
        <View style={styles.metaItem}>
          <MapPin size={14} color={colors.textMuted} />
          <Text style={[styles.metaText, { color: colors.textMuted }]}>{event.location}</Text>
        </View>
      </View>

      <GlassButton
        label={event.rsvpAccepted ? 'Confirmed on Calendar' : 'RSVP / Add Reminder'}
        variant={event.rsvpAccepted ? 'secondary' : 'primary'}
        icon={
          event.rsvpAccepted ? <CheckCircle2 size={16} color={colors.textPrimary} /> : undefined
        }
        onPress={handlePress}
      />
    </GlassCard>
  );
});

export default function ParentCalendarScreen() {
  const calendarEvents = useAppStore((s) => s.calendarEvents);
  const toggleEventRsvp = useAppStore((s) => s.toggleEventRsvp);

  const handleToggleRsvp = useCallback(
    (ev: CalendarEvent) => {
      haptics.success();
      toggleEventRsvp(ev.id);
      useToastStore.getState().show({
        title: ev.rsvpAccepted ? 'Reminder removed' : 'Added to your calendar',
        tone: 'violet',
      });
    },
    [toggleEventRsvp]
  );

  const renderEvent = useCallback<ListRenderItem<CalendarEvent>>(
    ({ item: ev }) => <CalendarEventCard event={ev} onToggleRsvp={handleToggleRsvp} />,
    [handleToggleRsvp]
  );

  return (
    <ScreenListShell<CalendarEvent>
      title="Calendar"
      subtitle="Events, parent–teacher meetings & reminders"
      showBack
      backFallback="/(parent)/today"
      data={calendarEvents}
      keyExtractor={calendarKeyExtractor}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No upcoming events yet"
          subtitle="Classroom gatherings, parent–teacher conferences, and seasonal reminders appear here."
        />
      }
      renderItem={renderEvent}
    />
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  dateText: { fontFamily: FontFamilies.bold, fontSize: 13 },
  title: { fontFamily: FontFamilies.bold, fontSize: 17, marginTop: 4 },
  desc: { fontFamily: FontFamilies.regular, fontSize: 14, lineHeight: 20 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontFamily: FontFamilies.medium, fontSize: 12 },
});
