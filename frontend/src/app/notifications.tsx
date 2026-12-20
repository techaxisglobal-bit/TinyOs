import { router, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Bell, CheckCheck, MessageCircle, Sparkles, X } from 'lucide-react-native';
import React, { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, RefreshControl, StyleSheet, Text, View, type ListRenderItem } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CloudBadge,
  CloudSegmentedTabs,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  useTheme,
} from '@/design-system';
import { canonicalizeRoute, safeBack } from '@/lib/auth/navigation';
import { canAccessRoute, filterNotificationsForUser } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import type { AppNotification } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

const notifKeyExtractor = (item: AppNotification) => item.id;

const NotificationItemCard = memo(function NotificationItemCard({
  item,
  onPressNotification,
}: {
  item: AppNotification;
  onPressNotification: (item: AppNotification) => void;
}) {
  const { colors } = useTheme();
  const Icon =
    item.category === 'achievement'
      ? Sparkles
      : item.category === 'message'
        ? MessageCircle
        : Bell;

  const handlePress = useCallback(() => {
    onPressNotification(item);
  }, [item, onPressNotification]);

  return (
    <View style={styles.inner}>
      <GlassCard
        onPress={handlePress}
        tintColor={item.unread ? colors.surfaceTintedBlush : undefined}
      >
        <View style={styles.cardRow}>
          <View
            style={[
              styles.iconWrap,
              {
                backgroundColor: item.unread ? colors.brandPink : colors.chipBg,
              },
            ]}
          >
            <Icon
              size={18}
              color={item.unread ? colors.textOnBrightBlush : colors.textPrimary}
              strokeWidth={2}
            />
          </View>
          <View style={styles.cardBody}>
            <View style={styles.cardTop}>
              <Text
                style={[
                  styles.itemTitle,
                  { color: item.unread ? colors.tintedBlushText : colors.textPrimary },
                ]}
              >
                {item.title}
              </Text>
              {item.unread ? (
                <View
                  style={[
                    styles.unreadDot,
                    { backgroundColor: colors.brandPinkText },
                  ]}
                />
              ) : null}
            </View>
            <Text
              style={[
                styles.itemBody,
                { color: item.unread ? colors.tintedBlushMuted : colors.textSecondary },
              ]}
            >
              {item.body}
            </Text>
            <Text style={[styles.itemTime, { color: colors.textMuted }]}>{item.timeLabel}</Text>
          </View>
        </View>
      </GlassCard>
    </View>
  );
});

export default function NotificationsCenterModal() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const currentUser = useAppStore((s) => s.currentUser);
  const notifications = useAppStore((s) => s.notifications);
  const markNotificationRead = useAppStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = useAppStore((s) => s.markAllNotificationsRead);
  const refreshWorkspaceData = useAppStore((s) => s.refreshWorkspaceData);

  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [refreshing, setRefreshing] = useState(false);

  const roleFilteredAll = useMemo(
    () => filterNotificationsForUser(currentUser, notifications),
    [currentUser, notifications]
  );

  const roleNotifications = useMemo(
    () => (tab === 'unread' ? roleFilteredAll.filter((n) => n.unread) : roleFilteredAll),
    [roleFilteredAll, tab]
  );

  const unreadCount = useMemo(
    () => roleFilteredAll.filter((n) => n.unread).length,
    [roleFilteredAll]
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    haptics.light();
    try {
      await refreshWorkspaceData();
    } finally {
      setRefreshing(false);
    }
  }, [refreshWorkspaceData]);

  const handlePressNotification = useCallback(
    (item: AppNotification) => {
      markNotificationRead(item.id);
      if (item.route && currentUser) {
        const target = canonicalizeRoute(item.route);
        if (target !== '/' && canAccessRoute(currentUser.role, target)) {
          router.replace(target as Href);
          return;
        }
      }
      safeBack();
    },
    [currentUser, markNotificationRead]
  );

  const renderItem = useCallback<ListRenderItem<AppNotification>>(
    ({ item }) => (
      <NotificationItemCard item={item} onPressNotification={handlePressNotification} />
    ),
    [handlePressNotification]
  );

  const handleMarkAllRead = useCallback(() => {
    haptics.success();
    markAllNotificationsRead();
  }, [markAllNotificationsRead]);

  const listHeader = useMemo(
    () => (
      <View style={styles.headerBlock}>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>Notifications</Text>
            {unreadCount > 0 ? <CloudBadge label={`${unreadCount} new`} tone="blush" dot /> : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close notifications"
            onPress={() => safeBack()}
            style={({ pressed }) => [
              styles.closeBtn,
              { backgroundColor: colors.chipBg },
              pressed && styles.pressedScale,
            ]}
          >
            <X size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.filterRow}>
          <View style={styles.tabsFlex}>
            <CloudSegmentedTabs
              items={[
                { key: 'all', label: 'All Activity' },
                { key: 'unread', label: `Unread (${unreadCount})` },
              ]}
              value={tab}
              onChange={setTab}
            />
          </View>
          {unreadCount > 0 ? (
            <GlassButton
              label="Mark read"
              variant="secondary"
              icon={<CheckCheck size={16} color={colors.textPrimary} />}
              onPress={handleMarkAllRead}
            />
          ) : null}
        </View>
      </View>
    ),
    [colors.chipBg, colors.textPrimary, handleMarkAllRead, tab, unreadCount]
  );

  return (
    <View style={[styles.flex, { backgroundColor: colors.background, paddingTop: Math.max(0, insets.top) }]}>
      <StatusBar style="auto" />
      <FlatList<AppNotification>
        testID="notifications-list"
        style={[styles.flex, { backgroundColor: colors.background }]}
        data={roleNotifications}
        keyExtractor={notifKeyExtractor}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets={false}
        bounces={Platform.OS === 'ios'}
        alwaysBounceVertical={Platform.OS === 'ios'}
        overScrollMode="auto"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.brandPrimary}
            colors={[colors.brandPrimary]}
          />
        }
        contentContainerStyle={[
          styles.container,
          {
            backgroundColor: colors.background,
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 16) + 28,
            paddingLeft: Math.max(20, insets.left + 12),
            paddingRight: Math.max(20, insets.right + 12),
          },
        ]}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={<View style={styles.innerHeader}>{listHeader}</View>}
        ListEmptyComponent={
          <View style={styles.inner}>
            <EmptyState
              variant="empty"
              title="All caught up on your cloud"
              subtitle="New classroom photos, check-in alerts, and family reminders will appear gently right here."
            />
          </View>
        }
        renderItem={renderItem}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flexGrow: 1 },
  innerHeader: { width: '100%', maxWidth: 720, alignSelf: 'center', marginBottom: 14 },
  inner: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  headerBlock: { gap: 14 },
  separator: { height: 12 },
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 160, flexWrap: 'wrap' },
  title: { fontFamily: FontFamilies.extrabold, fontSize: 28, flexShrink: 1 },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedScale: {
    opacity: 0.78,
    transform: [{ scale: 0.95 }],
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  tabsFlex: { flex: 1, minWidth: 220 },
  cardRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1, gap: 4 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  itemTitle: { flex: 1, fontFamily: FontFamilies.bold, fontSize: 15 },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  itemBody: { fontFamily: FontFamilies.regular, fontSize: 14, lineHeight: 20 },
  itemTime: { fontFamily: FontFamilies.medium, fontSize: 12, marginTop: 2 },
});
