import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { Text, View } from 'react-native';
import * as RN from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import appConfig from '../app.json';
import {
  BarTrendChart,
  buildNavigationTheme,
  CloudBadge,
  CloudChip,
  CloudProgressBar,
  CloudSegmentedTabs,
  DarkColors,
  DarkThemeTokens,
  EmptyState,
  getAuroraPalette,
  LightColors,
  LightThemeTokens,
  Palette,
  ProgressRing,
  SkeletonShimmer,
  SkillRadarChart,
  useTheme,
} from '@/design-system';
import { useAppStore } from '@/stores/appStore';

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe('Lavender Cloud Design System & Multi-Role Workflows', () => {
  it('defines exact Lavender Cloud tokens and Light/Dark theme defaults', () => {
    expect(Palette.deepNavy).toBe('#292747');
    expect(Palette.violet).toBe('#9588D9');
    expect(Palette.lavender).toBe('#C9C0F0');
    expect(Palette.blushPink).toBe('#F3C9D5');
    expect(Palette.cloudWhite).toBe('#F8F6FC');

    expect(LightThemeTokens.bgBase).toBe('#F8F6FC');
    expect(LightThemeTokens.background).toBe('#F8F6FC');
    expect(LightThemeTokens.textPrimary).toBe('#292747');

    expect(DarkThemeTokens.bgBase).toBe('#000000');
    expect(DarkThemeTokens.background).toBe('#000000');
    expect(DarkThemeTokens.surfaceDock).toBe('#0B0B0F');
    expect(DarkThemeTokens.cardBg).toBe('#111117');
    expect(DarkThemeTokens.surfaceElevated).toBe('#15151C');
    expect(DarkThemeTokens.textPrimary).toBe('#F8F6FC');
    expect(DarkThemeTokens.brandPrimary).toBe('#9588D9');
    expect(DarkThemeTokens.brandPink).toBe('#F3C9D5');
    expect(getAuroraPalette('parent', 'midday', true)).toEqual(['#000000', '#000000', '#000000']);
  });

  it('configures automatic userInterfaceStyle and pure black dark splash in app.json', () => {
    expect(appConfig.expo.userInterfaceStyle).toBe('automatic');
    const splashPlugin = appConfig.expo.plugins.find(
      (entry: unknown) => Array.isArray(entry) && entry[0] === 'expo-splash-screen'
    ) as [string, { backgroundColor?: string; dark?: { backgroundColor?: string } }] | undefined;
    expect(splashPlugin?.[1]?.backgroundColor).toBe('#F8F6FC');
    expect(splashPlugin?.[1]?.dark?.backgroundColor).toBe('#000000');
  });

  it('resolves useTheme and buildNavigationTheme across system, light, and dark preferences', async () => {
    function ThemeProbe() {
      const { colors, isDark, navigationTheme } = useTheme();
      return (
        <View>
          <Text testID="bg">{colors.background}</Text>
          <Text testID="nav-bg">{String(navigationTheme.colors.background)}</Text>
          <Text testID="dark-flag">{String(isDark)}</Text>
        </View>
      );
    }

    const schemeSpy = jest.spyOn(RN, 'useColorScheme').mockReturnValue('dark');
    try {
      await act(async () => {
        useAppStore.getState().setThemePreference('system');
      });
      const resDark = await render(<ThemeProbe />);
      expect(resDark.getByTestId('bg').props.children).toBe('#000000');
      expect(resDark.getByTestId('nav-bg').props.children).toBe('#000000');
      expect(resDark.getByTestId('dark-flag').props.children).toBe('true');

      await act(async () => {
        useAppStore.getState().setThemePreference('light');
      });
      const resLight = await render(<ThemeProbe />);
      expect(resLight.getByTestId('bg').props.children).toBe('#F8F6FC');
      expect(resLight.getByTestId('nav-bg').props.children).toBe('#F8F6FC');
      expect(resLight.getByTestId('dark-flag').props.children).toBe('false');

      expect(buildNavigationTheme(DarkColors).colors.background).toBe('#000000');
      expect(buildNavigationTheme(LightColors).colors.background).toBe('#F8F6FC');
    } finally {
      await act(async () => {
        useAppStore.getState().setThemePreference('system');
      });
      schemeSpy.mockRestore();
    }
  });

  it('renders Lavender Cloud components, charts, and illustrated empty state cleanly', async () => {
    const onTab = jest.fn();
    const { getByText } = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <>
          <CloudChip label="Creativity" selected onPress={jest.fn()} />
          <CloudBadge label="3 unread" tone="blush" dot />
          <CloudProgressBar progress={0.75} />
          <ProgressRing progress={0.8} caption="Daily" />
          <SkeletonShimmer height={48} />
          <CloudSegmentedTabs
            items={[
              { key: 'a', label: 'Weekly' },
              { key: 'b', label: 'Monthly' },
            ]}
            value="a"
            onChange={onTab}
          />
          <BarTrendChart data={[{ label: 'Mon', value: 24 }, { label: 'Tue', value: 32, highlight: true }]} />
          <SkillRadarChart
            axes={[
              { label: 'Language', value: 88 },
              { label: 'Math', value: 82 },
              { label: 'Creative', value: 94 },
              { label: 'Motor', value: 79 },
              { label: 'Social', value: 91 },
            ]}
          />
          <EmptyState variant="offline" title="You are offline" subtitle="Changes stay safely queued." />
        </>
      </SafeAreaProvider>
    );

    expect(getByText('Creativity')).toBeTruthy();
    expect(getByText('3 unread')).toBeTruthy();
    expect(getByText('80%')).toBeTruthy();
    expect(getByText('You are offline')).toBeTruthy();

    await fireEvent.press(getByText('Monthly'));
    expect(onTab).toHaveBeenCalledWith('b');
  });

  it('completes learning activities, bumps child progress, and marks notifications read', async () => {
    const state = useAppStore.getState();
    const childId = state.children[0].id;
    const activity = state.learningActivities.find((a) => !a.completedByChildIds.includes(childId))!;
    const prevNotifCount = state.notifications.length;

    await act(async () => {
      state.completeLearningActivity(activity.id, childId);
    });

    const after = useAppStore.getState();
    expect(after.learningActivities.find((a) => a.id === activity.id)?.completedByChildIds).toContain(childId);
    expect(after.notifications.length).toBe(prevNotifCount + 1);

    await act(async () => {
      after.markAllNotificationsRead();
    });
    expect(useAppStore.getState().notifications.every((n) => !n.unread)).toBe(true);
  });

  it('supports Owner user management, bulk deactivation, permissions, and branding updates', async () => {
    const state = useAppStore.getState();
    const initialCount = state.managedUsers.length;

    await act(async () => {
      state.addManagedUser({
        fullName: 'Nadia Patel',
        email: 'nadia@sunnybrook.demo',
        role: 'teacher',
        classroomName: 'Saplings',
      });
    });

    const added = useAppStore.getState().managedUsers[0];
    expect(useAppStore.getState().managedUsers.length).toBe(initialCount + 1);
    expect(added.canApproveCheckIn).toBe(true);

    await act(async () => {
      useAppStore.getState().toggleUserPermission(added.id, 'canApproveCheckIn');
      useAppStore.getState().bulkDeactivateUsers([added.id]);
      useAppStore.getState().updateCenterBranding({
        name: 'Lavender Meadow Academy',
        tagline: 'Gentle care daily',
      });
    });

    const finalUser = useAppStore.getState().managedUsers.find((u) => u.id === added.id)!;
    expect(finalUser.canApproveCheckIn).toBe(false);
    expect(finalUser.status).toBe('inactive');
    expect(useAppStore.getState().organization.name).toBe('Lavender Meadow Academy');
    expect(useAppStore.getState().centerTagline).toBe('Gentle care daily');
  });
});
