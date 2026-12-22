import { router, usePathname, type Href } from 'expo-router';
import { Bell, ChevronLeft, ChevronRight, Settings2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CloudAvatar,
  CloudBadge,
  FontFamilies,
  Radii,
  TabBarPresenceContext,
  TinyOsLogoMark,
  getSafeTopInset,
  useTheme,
} from '@/design-system';
import { filterNotificationsForUser } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';

export interface RoleSidebarItem {
  key: string;
  label: string;
  href: Href;
  icon: (color: string, size: number) => React.ReactNode;
}

/**
 * Wraps Expo Router Tabs so phones get the animated Violet-pill bottom navigation bar,
 * while tablets & desktop (>= 768px) render a collapsible left sidebar.
 */
export function ResponsiveRoleLayout({
  roleTitle,
  items,
  children,
}: {
  roleTitle: string;
  items: RoleSidebarItem[];
  children: React.ReactNode;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { colors, isDark } = useTheme();
  const currentUser = useAppStore((s) => s.currentUser);
  const notifications = useAppStore((s) => s.notifications);
  const [collapsed, setCollapsed] = useState(false);

  const isWide = width >= 768;
  if (!isWide) {
    return (
      <TabBarPresenceContext.Provider value={true}>
        <View style={styles.flex}>{children}</View>
      </TabBarPresenceContext.Provider>
    );
  }

  const unreadCount = filterNotificationsForUser(currentUser, notifications).filter((n) => n.unread).length;
  const sidebarWidth = collapsed ? 84 : 244;

  return (
    <View style={[styles.wideRoot, { paddingLeft: insets.left }]}>
      <View
        style={[
          styles.sidebar,
          {
            width: sidebarWidth,
            backgroundColor: colors.sidebarBg,
            borderRightColor: colors.divider,
            paddingTop: Math.max(20, getSafeTopInset(insets.top) + 12),
            paddingBottom: Math.max(20, insets.bottom + 12),
          },
        ]}
      >
        <View style={[styles.brandRow, collapsed && styles.brandRowCollapsed]}>
          <TinyOsLogoMark size={38} />
          {!collapsed ? (
            <View style={styles.flex}>
              <Text style={[styles.brandName, { color: colors.textPrimary }]}>TinyOs</Text>
              <Text numberOfLines={1} style={[styles.brandRole, { color: colors.textSecondary }]}>
                {roleTitle}
              </Text>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onPress={() => {
              haptics.selection();
              setCollapsed((prev) => !prev);
            }}
            style={[styles.collapseBtn, { backgroundColor: colors.chipBg }]}
          >
            {collapsed ? (
              <ChevronRight size={16} color={colors.textPrimary} />
            ) : (
              <ChevronLeft size={16} color={colors.textPrimary} />
            )}
          </Pressable>
        </View>

        <ScrollView
          style={styles.navScroll}
          contentContainerStyle={styles.navList}
          keyboardShouldPersistTaps="handled"
          bounces={Platform.OS === 'ios'}
          overScrollMode="never"
          showsVerticalScrollIndicator={false}
        >
          {items.map((item) => {
            const targetPath = typeof item.href === 'string' ? item.href : '';
            const active =
              pathname === targetPath ||
              pathname.endsWith(`/${item.key}`) ||
              pathname.includes(`/${item.key}`);
            const color = active ? colors.textOnViolet : colors.tabInactiveColor;

            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={item.label}
                onPress={() => {
                  haptics.selection();
                  router.replace(item.href);
                }}
                style={[
                  styles.navItem,
                  collapsed && styles.navItemCollapsed,
                  {
                    backgroundColor: active ? colors.tabPebbleFill : 'transparent',
                  },
                ]}
              >
                {item.icon(color, 19)}
                {!collapsed ? (
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.navLabel,
                      {
                        color,
                        fontFamily: active ? FontFamilies.bold : FontFamilies.semibold,
                      },
                    ]}
                  >
                    {item.label}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}

          <View style={[styles.divider, { backgroundColor: colors.divider }]} />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications center"
            onPress={() => {
              haptics.light();
              router.push('/notifications' as Href);
            }}
            style={[styles.navItem, collapsed && styles.navItemCollapsed]}
          >
            <Bell size={19} color={colors.textPrimary} />
            {!collapsed ? (
              <>
                <Text style={[styles.navLabel, { color: colors.textPrimary, flex: 1 }]}>
                  Notifications
                </Text>
                {unreadCount > 0 ? <CloudBadge label={String(unreadCount)} tone="blush" /> : null}
              </>
            ) : null}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings and theme"
            onPress={() => {
              haptics.light();
              router.push('/settings');
            }}
            style={[styles.navItem, collapsed && styles.navItemCollapsed]}
          >
            <Settings2 size={19} color={colors.textPrimary} />
            {!collapsed ? (
              <Text style={[styles.navLabel, { color: colors.textPrimary }]}>Settings</Text>
            ) : null}
          </Pressable>
        </ScrollView>

        {currentUser ? (
          <View style={[styles.userFooter, collapsed && styles.brandRowCollapsed]}>
            <CloudAvatar
              name={currentUser.fullName}
              size={38}
              backgroundColor={colors.brandLavender}
              showOnlineDot
            />
            {!collapsed ? (
              <View style={styles.flex}>
                <Text numberOfLines={1} style={[styles.userName, { color: colors.textPrimary }]}>
                  {currentUser.fullName}
                </Text>
                <Text numberOfLines={1} style={[styles.userEmail, { color: colors.textMuted }]}>
                  {currentUser.email}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      <TabBarPresenceContext.Provider value={false}>
        <View style={[styles.flex, isDark ? { backgroundColor: colors.background } : null]}>
          {children}
        </View>
      </TabBarPresenceContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wideRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    borderRightWidth: 1,
    paddingHorizontal: 14,
    justifyContent: 'space-between',
    gap: 16,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandRowCollapsed: {
    justifyContent: 'center',
  },
  brandName: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
  },
  brandRole: {
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
  },
  collapseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navScroll: {
    flex: 1,
  },
  navList: {
    gap: 6,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
  },
  navItemCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  navLabel: {
    fontSize: 14,
  },
  divider: {
    height: 1,
    marginVertical: 8,
  },
  userFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
  },
  userName: {
    fontFamily: FontFamilies.bold,
    fontSize: 13,
  },
  userEmail: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
  },
});
