import { router, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Bell, CloudOff, Settings2, Wifi } from 'lucide-react-native';
import React, { memo, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
  type FlatListProps,
  type ListRenderItem,
  type SectionListData,
  type SectionListProps,
  type SectionListRenderItem,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { KeyboardScreen } from '@/components/KeyboardScreen';
import { FontFamilies, Radii, useTabBarSpacing, useTheme } from '@/design-system';
import { safeBack } from '@/lib/auth/navigation';
import { filterNotificationsForUser } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

export interface ScreenShellChromeProps {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  showBack?: boolean;
  hasTabBar?: boolean;
  backFallback?: Href;
  maxWidth?: number;
  contentStyle?: StyleProp<ViewStyle>;
  onRefresh?: () => Promise<void> | void;
}

function useScreenShellChrome({
  title,
  subtitle,
  rightSlot,
  showBack = false,
  hasTabBar,
  backFallback,
  onRefresh,
}: ScreenShellChromeProps) {
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();
  const {
    isWide,
    fontScale,
    topSafeInset,
    bottomSafeInset,
    scrollBottomPadding,
    tabBarTotalHeight,
    hasFloatingTabBar,
    horizontalInsets,
  } = useTabBarSpacing({
    hasTabBar: hasTabBar !== undefined ? hasTabBar : showBack ? false : undefined,
    defaultHasTabBar: !showBack,
  });

  const isOnline = useAppStore((s) => s.isOnline);
  const setOnline = useAppStore((s) => s.setOnline);
  const refreshWorkspaceData = useAppStore((s) => s.refreshWorkspaceData);
  const offlineQueue = useAppStore((s) => s.offlineQueue);
  const notifications = useAppStore((s) => s.notifications);
  const currentUser = useAppStore((s) => s.currentUser);
  const [refreshing, setRefreshing] = useState(false);

  const pendingCount = offlineQueue.length;
  const hasConflict = offlineQueue.some((m) => m.status === 'conflict');
  const roleNotifs = filterNotificationsForUser(currentUser, notifications);
  const unreadNotifs = roleNotifs.filter((n) => n.unread).length;
  const stackHeaderControls = fontScale >= 1.3;

  const handlePullRefresh = async () => {
    setRefreshing(true);
    haptics.light();
    try {
      await refreshWorkspaceData();
      await onRefresh?.();
      useToastStore.getState().show({ title: 'Synced cleanly', tone: 'lavender' });
    } finally {
      setRefreshing(false);
    }
  };

  const header = (
    <View style={[styles.header, stackHeaderControls && styles.headerStacked]}>
      <View style={styles.headerLead}>
        {showBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => {
              haptics.light();
              safeBack(backFallback);
            }}
            style={({ pressed }) => [
              styles.backBtn,
              { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
              pressed && styles.btnPressed,
            ]}
          >
            <ArrowLeft size={20} color={colors.textPrimary} />
          </Pressable>
        ) : null}
        <View style={styles.titleCol}>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {subtitle}
            </Text>
          ) : null}
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {title}
          </Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        directionalLockEnabled
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        bounces={false}
        overScrollMode="never"
        style={styles.actionsScroller}
        contentContainerStyle={styles.actionsRow}
      >
        {rightSlot}

        {/* Quick online/offline toggle + sync indicator */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isOnline ? 'Toggle offline test mode' : 'Reconnect and sync'}
          onPress={() => {
            haptics.light();
            setOnline(!isOnline);
          }}
          style={({ pressed }) => [
            styles.pillBtn,
            {
              backgroundColor: !isOnline ? colors.surfaceTintedBlush : colors.cardBg,
              borderColor: !isOnline ? colors.brandPinkText : colors.cardBorder,
            },
            pressed && styles.btnPressed,
          ]}
        >
          {isOnline ? (
            <Wifi size={15} color={colors.brandPrimaryText} />
          ) : (
            <CloudOff size={15} color={colors.brandPinkText} />
          )}
          {pendingCount > 0 ? (
            <Text style={[styles.queueBadge, { color: colors.textPrimary }]}>{pendingCount}</Text>
          ) : null}
        </Pressable>

        {!isWide ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Notifications, ${unreadNotifs} unread`}
            onPress={() => {
              haptics.light();
              router.push('/notifications' as Href);
            }}
            style={({ pressed }) => [
              styles.pillBtn,
              {
                backgroundColor: colors.cardBg,
                borderColor: colors.cardBorder,
              },
              pressed && styles.btnPressed,
            ]}
          >
            <Bell size={16} color={colors.textPrimary} />
            {unreadNotifs > 0 ? (
              <View style={[styles.blushDot, { backgroundColor: colors.brandPink }]}>
                <Text style={[styles.blushDotText, { color: colors.textOnBrightBlush }]}>
                  {unreadNotifs}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}

        {!isWide ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            onPress={() => {
              haptics.light();
              router.push('/settings');
            }}
            style={({ pressed }) => [
              styles.pillBtn,
              {
                backgroundColor: colors.cardBg,
                borderColor: colors.cardBorder,
              },
              pressed && styles.btnPressed,
            ]}
          >
            <Settings2 size={16} color={colors.textPrimary} />
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );

  const offlineBanner =
    !isOnline || pendingCount > 0 || hasConflict ? (
      <View
        style={[
          styles.banner,
          {
            backgroundColor: hasConflict ? colors.surfaceBlushStrong : colors.surfaceTintedBlush,
            borderColor: colors.brandPinkText,
          },
        ]}
      >
        <Text style={[styles.bannerText, { color: colors.tintedBlushText }]}>
          {hasConflict
            ? t('common.conflictDetected')
            : t('common.offlineBanner', { count: pendingCount })}
        </Text>
      </View>
    ) : null;

  const surfaceBg = isDark ? colors.background : 'transparent';

  return {
    colors,
    surfaceBg,
    isDark,
    topSafeInset,
    bottomSafeInset,
    scrollBottomPadding,
    tabBarTotalHeight,
    hasFloatingTabBar,
    horizontalInsets,
    refreshing,
    handlePullRefresh,
    header,
    offlineBanner,
  };
}

export interface ScreenShellProps extends ScreenShellChromeProps {
  children: React.ReactNode;
  scrollable?: boolean;
}

export function ScreenShell({
  scrollable = true,
  maxWidth = 840,
  contentStyle,
  children,
  ...chromeProps
}: ScreenShellProps) {
  const {
    colors,
    surfaceBg,
    isDark,
    topSafeInset,
    bottomSafeInset,
    scrollBottomPadding,
    tabBarTotalHeight,
    hasFloatingTabBar,
    horizontalInsets,
    refreshing,
    handlePullRefresh,
    header,
    offlineBanner,
  } = useScreenShellChrome(chromeProps);

  if (!scrollable) {
    return (
      <View
        style={[
          styles.root,
          horizontalInsets,
          {
            backgroundColor: surfaceBg,
            paddingTop: topSafeInset + 10,
            paddingBottom: hasFloatingTabBar
              ? tabBarTotalHeight + 16
              : Math.max(bottomSafeInset, 16) + 12,
          },
          contentStyle,
        ]}
      >
        <StatusBar style="auto" />
        <View style={styles.constrainedNonScroll}>
          {header}
          {offlineBanner}
          <View style={styles.flex}>{children}</View>
        </View>
      </View>
    );
  }

  return (
    <KeyboardScreen
      scrollable
      maxWidth={maxWidth}
      scrollTestID="screen-shell-scroll"
      transparentSurface={!isDark}
      topPadding={10}
      bottomPaddingOverride={scrollBottomPadding}
      horizontalPaddingOverride={horizontalInsets}
      contentContainerStyle={contentStyle}
      innerStyle={styles.constrainedColumn}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handlePullRefresh}
          tintColor={colors.brandPrimary}
          colors={[colors.brandPrimary]}
        />
      }
    >
      {header}
      {offlineBanner}
      {children}
    </KeyboardScreen>
  );
}

export interface ScreenListShellProps<ItemT>
  extends ScreenShellChromeProps,
    Pick<
      FlatListProps<ItemT>,
      | 'data'
      | 'keyExtractor'
      | 'numColumns'
      | 'columnWrapperStyle'
      | 'extraData'
      | 'initialNumToRender'
      | 'maxToRenderPerBatch'
      | 'updateCellsBatchingPeriod'
      | 'windowSize'
      | 'removeClippedSubviews'
      | 'getItemLayout'
    > {
  listKey?: string;
  renderItem: ListRenderItem<ItemT>;
  ListEmptyComponent?: React.ReactNode;
  listHeader?: React.ReactNode;
  listFooter?: React.ReactNode;
  itemGap?: number;
  /** Optional modals/sheets rendered safely outside FlatList without nesting scrolls */
  overlayChildren?: React.ReactNode;
}

const GapSeparator = memo(function GapSeparator({ gap }: { gap: number }) {
  return <View style={{ height: gap }} />;
});

/**
 * Single-scroller FlatList variant of ScreenShell with safe-area header pinning,
 * pull-to-refresh, floating tab-bar bottom padding, and no nested same-direction scroll views.
 */
export function ScreenListShell<ItemT>({
  data,
  renderItem,
  keyExtractor,
  listKey,
  numColumns = 1,
  columnWrapperStyle,
  ListEmptyComponent,
  extraData,
  initialNumToRender = 8,
  maxToRenderPerBatch = 8,
  updateCellsBatchingPeriod = 40,
  windowSize = 7,
  removeClippedSubviews = Platform.OS === 'android',
  getItemLayout,
  listHeader,
  listFooter,
  itemGap = 12,
  maxWidth = 840,
  contentStyle,
  overlayChildren,
  ...chromeProps
}: ScreenListShellProps<ItemT>) {
  const {
    colors,
    surfaceBg,
    topSafeInset,
    scrollBottomPadding,
    horizontalInsets,
    refreshing,
    handlePullRefresh,
    header,
    offlineBanner,
  } = useScreenShellChrome(chromeProps);

  const renderWrappedItem = useCallback<ListRenderItem<ItemT>>(
    (info) => {
      const element = renderItem(info);
      if (numColumns > 1) return element;
      return <View style={[styles.constrainedSection, { maxWidth }]}>{element}</View>;
    },
    [maxWidth, numColumns, renderItem]
  );

  const resolvedColumnWrapperStyle = useMemo(
    () =>
      numColumns > 1
        ? [{ maxWidth, width: '100%' as const, alignSelf: 'center' as const, gap: itemGap }, columnWrapperStyle]
        : undefined,
    [columnWrapperStyle, itemGap, maxWidth, numColumns]
  );

  const resolvedContentStyle = useMemo(
    () => [
      styles.listContent,
      horizontalInsets,
      {
        paddingTop: 10,
        paddingBottom: scrollBottomPadding,
      },
      contentStyle,
    ],
    [contentStyle, horizontalInsets, scrollBottomPadding]
  );

  const separatorComponent = useCallback(
    () => <GapSeparator gap={itemGap} />,
    [itemGap]
  );

  return (
    <KeyboardAvoidingView
      enabled={Platform.OS !== 'ios'}
      style={[styles.flex, { backgroundColor: surfaceBg, paddingTop: topSafeInset }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style="auto" />
      <FlatList
        key={listKey}
        testID="screen-shell-scroll"
        data={data}
        keyExtractor={keyExtractor}
        numColumns={numColumns}
        columnWrapperStyle={resolvedColumnWrapperStyle}
        extraData={extraData}
        initialNumToRender={initialNumToRender}
        maxToRenderPerBatch={maxToRenderPerBatch}
        updateCellsBatchingPeriod={updateCellsBatchingPeriod}
        windowSize={windowSize}
        removeClippedSubviews={removeClippedSubviews}
        getItemLayout={getItemLayout}
        style={[styles.flex, { backgroundColor: surfaceBg }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        bounces={Platform.OS === 'ios'}
        alwaysBounceVertical={Platform.OS === 'ios'}
        overScrollMode="auto"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handlePullRefresh}
            tintColor={colors.brandPrimary}
            colors={[colors.brandPrimary]}
          />
        }
        contentContainerStyle={resolvedContentStyle}
        ItemSeparatorComponent={itemGap > 0 ? separatorComponent : undefined}
        ListHeaderComponent={
          <View style={[styles.constrainedSection, { maxWidth, marginBottom: itemGap }]}>
            {header}
            {offlineBanner}
            {listHeader}
          </View>
        }
        ListFooterComponent={
          listFooter ? (
            <View style={[styles.constrainedSection, { maxWidth, marginTop: itemGap }]}>
              {listFooter}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          ListEmptyComponent ? (
            <View style={[styles.constrainedSection, { maxWidth }]}>{ListEmptyComponent}</View>
          ) : undefined
        }
        renderItem={renderWrappedItem}
      />
      {overlayChildren}
    </KeyboardAvoidingView>
  );
}

export interface ScreenSectionShellProps<ItemT, SectionT>
  extends ScreenShellChromeProps,
    Pick<
      SectionListProps<ItemT, SectionT>,
      | 'sections'
      | 'keyExtractor'
      | 'renderSectionHeader'
      | 'renderSectionFooter'
      | 'stickySectionHeadersEnabled'
      | 'extraData'
    > {
  renderItem: SectionListRenderItem<ItemT, SectionT>;
  ListEmptyComponent?: React.ReactNode;
  listHeader?: React.ReactNode;
  listFooter?: React.ReactNode;
  itemGap?: number;
  overlayChildren?: React.ReactNode;
}

/**
 * Single-scroller SectionList variant of ScreenShell for sectioned directories, schedules, and billing ledgers.
 */
export function ScreenSectionShell<ItemT, SectionT>({
  sections,
  keyExtractor,
  renderItem,
  renderSectionHeader,
  renderSectionFooter,
  ListEmptyComponent,
  stickySectionHeadersEnabled = false,
  extraData,
  listHeader,
  listFooter,
  itemGap = 10,
  maxWidth = 840,
  contentStyle,
  overlayChildren,
  ...chromeProps
}: ScreenSectionShellProps<ItemT, SectionT>) {
  const {
    colors,
    surfaceBg,
    topSafeInset,
    scrollBottomPadding,
    horizontalInsets,
    refreshing,
    handlePullRefresh,
    header,
    offlineBanner,
  } = useScreenShellChrome(chromeProps);

  const renderSection = (
    info: { section: SectionListData<ItemT, SectionT> }
  ) => {
    const el = renderSectionHeader?.(info);
    if (!el) return null;
    return <View style={[styles.constrainedSection, { maxWidth, marginTop: 6, marginBottom: 8 }]}>{el}</View>;
  };

  return (
    <KeyboardAvoidingView
      enabled={Platform.OS !== 'ios'}
      style={[styles.flex, { backgroundColor: surfaceBg, paddingTop: topSafeInset }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style="auto" />
      <SectionList
        testID="screen-shell-scroll"
        sections={sections}
        keyExtractor={keyExtractor}
        stickySectionHeadersEnabled={stickySectionHeadersEnabled}
        extraData={extraData}
        style={[styles.flex, { backgroundColor: surfaceBg }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        bounces={Platform.OS === 'ios'}
        alwaysBounceVertical={Platform.OS === 'ios'}
        overScrollMode="auto"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handlePullRefresh}
            tintColor={colors.brandPrimary}
            colors={[colors.brandPrimary]}
          />
        }
        contentContainerStyle={[
          styles.listContent,
          horizontalInsets,
          {
            paddingTop: 10,
            paddingBottom: scrollBottomPadding,
          },
          contentStyle,
        ]}
        ItemSeparatorComponent={itemGap > 0 ? () => <View style={{ height: itemGap }} /> : undefined}
        ListHeaderComponent={
          <View style={[styles.constrainedSection, { maxWidth, marginBottom: itemGap }]}>
            {header}
            {offlineBanner}
            {listHeader}
          </View>
        }
        ListFooterComponent={
          listFooter ? (
            <View style={[styles.constrainedSection, { maxWidth, marginTop: itemGap }]}>
              {listFooter}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          ListEmptyComponent ? (
            <View style={[styles.constrainedSection, { maxWidth }]}>{ListEmptyComponent}</View>
          ) : undefined
        }
        renderSectionHeader={renderSectionHeader ? renderSection : undefined}
        renderSectionFooter={renderSectionFooter}
        renderItem={(info) => (
          <View style={[styles.constrainedSection, { maxWidth }]}>{renderItem(info)}</View>
        )}
      />
      {overlayChildren}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  root: {
    flex: 1,
  },
  constrainedNonScroll: {
    flex: 1,
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
  },
  listContent: {
    flexGrow: 1,
  },
  constrainedSection: {
    width: '100%',
    alignSelf: 'center',
    gap: 12,
  },
  constrainedColumn: {
    width: '100%',
    maxWidth: 840,
    alignSelf: 'center',
    flexGrow: 1,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 6,
  },
  headerStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  headerLead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 190,
    minWidth: 180,
  },
  titleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  subtitle: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  title: {
    fontFamily: FontFamilies.extrabold,
    fontSize: 27,
    lineHeight: 33,
    letterSpacing: -0.4,
  },
  actionsScroller: {
    flexGrow: 0,
    flexShrink: 1,
    maxWidth: '100%',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  pillBtn: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },
  queueBadge: {
    fontFamily: FontFamilies.bold,
    fontSize: 12,
  },
  blushDot: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  blushDotText: {
    fontFamily: FontFamilies.bold,
    fontSize: 11,
  },
  banner: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bannerText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
    lineHeight: 17,
  },
});
