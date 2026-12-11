import { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import appConfig from '../app.json';
import ParentGalleryScreen from '@/app/gallery';
import TeacherRoomScreen from '@/app/(teacher)/room';
import {
  AuroraBackground,
  CloudAvatar,
  CloudBadge,
  CloudChip,
  CloudProgressBar,
  GlassButton,
  GlassCard,
  HoldCheckInBubble,
  ProgressRing,
  SkeletonShimmer,
  TimelineItem,
  useTheme,
} from '@/design-system';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { fetchWorkspaceSyncSnapshot } from '@/lib/workspaceQuery';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({}),
}));

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe('Performance & Smoothness Audit', () => {
  it('shares accessibility listeners globally rather than firing per component instance', async () => {
    const spy = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled');
    const callsBefore = spy.mock.calls.length;

    function Consumer() {
      const { colors, navigationTheme } = useTheme();
      return <Text testID="t">{colors.background + String(navigationTheme.dark)}</Text>;
    }

    const view = await render(
      <View>
        {Array.from({ length: 12 }).map((_, i) => (
          <Consumer key={i} />
        ))}
      </View>
    );

    // AccessibilityInfo query was already initialized at most once across all 12 consumers
    expect(spy.mock.calls.length - callsBefore).toBeLessThanOrEqual(1);
    spy.mockRestore();
    await view.unmount();
  });

  it('memoizes design system primitives and skips offscreen blur on standard repeating GlassCards', async () => {
    const reactMemoSymbol = Symbol.for('react.memo');
    for (const comp of [
      GlassCard,
      GlassButton,
      CloudChip,
      CloudBadge,
      CloudAvatar,
      TimelineItem,
      HoldCheckInBubble,
      ProgressRing,
      CloudProgressBar,
      SkeletonShimmer,
      AuroraBackground,
    ]) {
      expect((comp as { $$typeof?: symbol }).$$typeof).toBe(reactMemoSymbol);
    }

    const listCard = await render(
      <GlassCard>
        <Text>Row Card</Text>
      </GlassCard>
    );
    expect(
      listCard.container.queryAll((n) => typeof n.props.intensity === 'number')
    ).toHaveLength(0);
    await listCard.unmount();

    const heroCard = await render(
      <GlassCard elevated>
        <Text>Hero Card</Text>
      </GlassCard>
    );
    expect(
      heroCard.container.queryAll((n) => typeof n.props.intensity === 'number').length
    ).toBeGreaterThanOrEqual(1);
    await heroCard.unmount();
  });

  it('configures expo-image caching, placeholder, and recyclingKey on Home timeline and Gallery', async () => {
    const view = await render(
      <TimelineItem
        index={0}
        log={{
          id: 'log-img-1',
          organizationId: 'org-1',
          siteId: 'site-1',
          classroomId: 'room-1',
          childId: 'child-1',
          authorId: 'teacher-1',
          authorName: 'Ms. Elena',
          type: 'activity',
          title: 'Watercolor Leaves',
          occurredAt: '2026-12-11T10:00:00.000Z',
          mediaUri: 'https://example.com/leaf.jpg',
          requiresParentAck: false,
          payload: {},
          clientMutationId: 'mut-1',
          syncStatus: 'synced',
        }}
      />
    );

    const timelineImgs = view.container.queryAll(
      (n) => n.props.cachePolicy === 'memory-disk' && n.props.recyclingKey === 'log-img-1'
    );
    expect(timelineImgs.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(timelineImgs[0]!.props.placeholder)).toContain('blurhash');
    await view.unmount();

    await act(async () => {
      useAuthStore.getState().signInDemoRole('parent');
    });

    const gallery = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ParentGalleryScreen />
      </SafeAreaProvider>
    );

    const galleryImgs = gallery.container.queryAll(
      (n) => n.props.cachePolicy === 'memory-disk' && typeof n.props.recyclingKey === 'string'
    );
    expect(galleryImgs.length).toBeGreaterThan(0);
    for (const img of galleryImgs) {
      expect(JSON.stringify(img.props.placeholder)).toContain('blurhash');
    }
    await gallery.unmount();
  });

  it('debounces rapid search input updates via useDebouncedValue', async () => {
    jest.useFakeTimers();
    function SearchProbe({ query }: { query: string }) {
      const debounced = useDebouncedValue(query, 160);
      return <Text testID="debounced-out">{debounced}</Text>;
    }

    const view = await render(<SearchProbe query="a" />);
    await view.rerender(<SearchProbe query="ab" />);
    await view.rerender(<SearchProbe query="abc" />);
    expect(view.getByTestId('debounced-out').props.children).toBe('a');

    await act(async () => {
      jest.advanceTimersByTime(170);
    });
    expect(view.getByTestId('debounced-out').props.children).toBe('abc');
    jest.useRealTimers();
    await view.unmount();
  });

  it('dedupes concurrent workspace sync requests via TanStack Query', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const runSync = jest.fn(async () => {
      await Promise.resolve();
    });

    await Promise.all([
      fetchWorkspaceSyncSnapshot(
        { userId: 'u-1', role: 'parent', isOnline: true, runSync },
        client
      ),
      fetchWorkspaceSyncSnapshot(
        { userId: 'u-1', role: 'parent', isOnline: true, runSync },
        client
      ),
    ]);

    expect(runSync).toHaveBeenCalledTimes(1);
    client.clear();
  });

  it('renders Roster in list and bubbles modes smoothly and confirms Hermes + React Compiler config', async () => {
    expect((appConfig.expo as { jsEngine?: string }).jsEngine ?? 'hermes').toBe('hermes');
    expect(appConfig.expo.experiments.reactCompiler).toBe(true);

    await act(async () => {
      useAuthStore.getState().signInDemoRole('teacher');
      useAppStore.getState().setActiveClassroomId('33333333-3333-4333-8333-333333333301');
    });

    const room = await render(
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
          <TeacherRoomScreen />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );

    const scroll = room.getByTestId('screen-shell-scroll');
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');

    await act(async () => {
      fireEvent.press(room.getByText('Hold Bubbles'));
    });

    const bubbles = room.container.queryAll(
      (n) => typeof n.props.accessibilityHint === 'string' && n.props.accessibilityHint.includes('hold')
    );
    expect(bubbles.length).toBeGreaterThan(0);
    await room.unmount();
  });
});
