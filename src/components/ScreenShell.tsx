import { router } from 'expo-router';
import { CloudOff, RefreshCw, Settings2, Wifi } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Accents, FontFamilies, Radii, useTinyTheme } from '@/design-system';
import { haptics } from '@/lib/haptics';
import { useKeyboardBottomInset } from '@/lib/hooks/useKeyboardBottomInset';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import { getVerticalBounceProps, useTabBarClearance, VERTICAL_SCROLL_PROPS } from '@/lib/scrollDefaults';
import { useAppStore } from '@/stores/appStore';

export interface ScreenShellHeaderProps {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

export interface ScreenShellProps extends ScreenShellHeaderProps {
  children: React.ReactNode;
  scrollable?: boolean;
  refreshable?: boolean;
  onRefresh?: () => Promise<void> | void;
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * Reusable top header + offline/conflict banner so single-FlatList and SectionList
 * screens can embed it directly inside ListHeaderComponent without nested ScrollViews.
 */
export function ScreenShellHeader({ title, subtitle, rightSlot }: ScreenShellHeaderProps) {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();

  const isOnline = useAppStore((s) => s.isOnline);
  const setOnline = useAppStore((s) => s.setOnline);
  const offlineQueue = useAppStore((s) => s.offlineQueue);
  const currentUser = useAppStore((s) => s.currentUser);
  const switchRoleDemo = useAppStore((s) => s.switchRoleDemo);

  const pendingCount = offlineQueue.length;
  const hasConflict = offlineQueue.some((m) => m.status === 'conflict');

  const cycleRole = () => {
    if (!currentUser) return;
    haptics.selection();
    const order = ['parent', 'teacher', 'director'] as const;
    const next = order[(order.indexOf(currentUser.role) + 1) % order.length];
    switchRoleDemo(next);
    router.replace('/');
  };

  return (
    <View style={styles.headerWrapper}>
      <View style={styles.header}>
        <View style={styles.titleCol}>
          {subtitle ? (
            <Text numberOfLines={1} style={[styles.subtitle, { color: tokens.textSecondary }]}>
              {subtitle}
            </Text>
          ) : null}
          <Text numberOfLines={1} style={[styles.title, { color: tokens.textPrimary }]}>
            {title}
          </Text>
        </View>

        <View style={styles.actionsRow}>
          {rightSlot}

          {/* Quick online/offline toggle + sync indicator */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isOnline ? 'Toggle offline test mode' : 'Reconnect and sync'}
            onPress={() => {
              haptics.light();
              setOnline(!isOnline);
            }}
            style={[
              styles.pillBtn,
              {
                backgroundColor: !isOnline
                  ? 'rgba(245, 158, 11, 0.22)'
                  : tokens.glassFillElevated,
                borderColor: !isOnline ? Accents.sun : tokens.specularStart,
              },
            ]}
          >
            {isOnline ? (
              <Wifi size={15} color={Accents.mint} />
            ) : (
              <CloudOff size={15} color={Accents.amberAlert} />
            )}
            {pendingCount > 0 ? (
              <Text style={[styles.queueBadge, { color: tokens.textPrimary }]}>{pendingCount}</Text>
            ) : null}
          </Pressable>

          {currentUser ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Switch role, currently ${currentUser.role}`}
              onPress={cycleRole}
              style={[
                styles.rolePill,
                {
                  backgroundColor: tokens.glassFillElevated,
                  borderColor: tokens.specularStart,
                },
              ]}
            >
              <RefreshCw size={12} color={Accents.coral} />
              <Text style={[styles.roleText, { color: tokens.textPrimary }]}>
                {t(`roles.${currentUser.role}`)}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            onPress={() => {
              haptics.light();
              router.push('/settings');
            }}
            style={[
              styles.pillBtn,
              {
                backgroundColor: tokens.glassFillElevated,
                borderColor: tokens.specularStart,
              },
            ]}
          >
            <Settings2 size={16} color={tokens.textPrimary} />
          </Pressable>
        </View>
      </View>

      {!isOnline || pendingCount > 0 || hasConflict ? (
        <View
          style={[
            styles.banner,
            {
              backgroundColor: hasConflict
                ? 'rgba(220, 38, 38, 0.16)'
                : 'rgba(245, 158, 11, 0.18)',
              borderColor: hasConflict ? Accents.danger : Accents.sun,
            },
          ]}
        >
          <Text style={[styles.bannerText, { color: tokens.textPrimary }]}>
            {hasConflict
              ? t('common.conflictDetected')
              : t('common.offlineBanner', { count: pendingCount })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function ScreenShell({
  title,
  subtitle,
  rightSlot,
  children,
  scrollable = true,
  refreshable = true,
  onRefresh,
  contentStyle,
}: ScreenShellProps) {
  const insets = useSafeAreaInsets();
  const tabClearance = useTabBarClearance();
  const androidKeyboardHeight = useKeyboardBottomInset();
  const { refreshing, onRefresh: handleRefresh } = usePullToRefresh(onRefresh);

  if (!scrollable) {
    return (
      <View
        style={[
          styles.root,
          { paddingTop: insets.top + 8 },
          contentStyle,
        ]}
      >
        <ScreenShellHeader title={title} subtitle={subtitle} rightSlot={rightSlot} />
        <View style={styles.flex}>{children}</View>
      </View>
    );
  }

  return (
    <ScrollView
      {...VERTICAL_SCROLL_PROPS}
      {...getVerticalBounceProps(refreshable)}
      style={styles.flex}
      refreshControl={
        refreshable ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={Accents.coral}
            colors={[Accents.coral, Accents.aqua]}
          />
        ) : undefined
      }
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingTop: insets.top + 8,
          paddingBottom: Math.max(tabClearance, insets.bottom + androidKeyboardHeight + 24),
        },
        contentStyle,
      ]}
    >
      <ScreenShellHeader title={title} subtitle={subtitle} rightSlot={rightSlot} />
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  root: {
    flex: 1,
    paddingHorizontal: 18,
  },
  scrollContent: {
    paddingHorizontal: 18,
    gap: 14,
  },
  headerWrapper: {
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 6,
  },
  titleCol: {
    flex: 1,
  },
  subtitle: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  title: {
    fontFamily: FontFamilies.extrabold,
    fontSize: 27,
    letterSpacing: -0.4,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillBtn: {
    minWidth: 44,
    height: 44,
    paddingHorizontal: 10,
    borderRadius: Radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  queueBadge: {
    fontFamily: FontFamilies.bold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  rolePill: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  roleText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
  },
  banner: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 4,
  },
  bannerText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 13,
  },
});

