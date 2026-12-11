import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import '@/lib/i18n';
import AdminInvitesScreen from '@/app/invites';
import SettingsModal from '@/app/settings';
import DirectorAttendanceScreen from '@/app/(director)/attendance';
import DirectorBillingScreen from '@/app/(director)/billing';
import DirectorMoreScreen from '@/app/(director)/more';
import DirectorPulseScreen from '@/app/(director)/pulse';
import ParentBillingScreen from '@/app/(parent)/billing';
import ParentFamilyScreen from '@/app/(parent)/family';
import ParentMessagesScreen from '@/app/(parent)/messages';
import ParentTodayScreen from '@/app/(parent)/today';
import TeacherMessagesScreen from '@/app/(teacher)/messages';
import TeacherRoomScreen from '@/app/(teacher)/room';
import TeacherScheduleScreen from '@/app/(teacher)/schedule';
import { computeChipScrollOffset, HoldCheckInBubble, HorizontalChipRow } from '@/design-system';
import { DEMO_CHILDREN } from '@/lib/demoSeed';
import { useAppStore } from '@/stores/appStore';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canDismiss: jest.fn(() => false),
    dismissAll: jest.fn(),
  },
  useLocalSearchParams: () => ({}),
}));

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  return {
    ...actual,
    useSafeAreaInsets: () => ({ top: 24, bottom: 20, left: 0, right: 0 }),
  };
});

describe('Scroll architecture, virtualized lists & gesture safety', () => {
  beforeEach(() => {
    useAppStore.getState().signInDemo('parent');
  });

  it('HorizontalChipRow configures horizontal scroll props and centers selected chip into view', async () => {
    const items = [
      { id: 'c1', label: 'Sprouts' },
      { id: 'c2', label: 'Seedlings' },
      { id: 'c3', label: 'Saplings' },
      { id: 'c4', label: 'Meadows' },
    ];
    const onScrollToChip = jest.fn();

    const view = await render(
      <HorizontalChipRow
        data={items}
        keyExtractor={(item) => item.id}
        selectedKey="c1"
        onScrollToChip={onScrollToChip}
        renderChip={(item) => (
          <Pressable>
            <Text>{item.label}</Text>
          </Pressable>
        )}
      />
    );

    const scrollViews = view.container.queryAll(
      (node) => node.props.horizontal === true && typeof node.props.onContentSizeChange === 'function'
    );
    expect(scrollViews.length).toBeGreaterThanOrEqual(1);
    const scrollView = scrollViews[0];

    expect(scrollView.props.horizontal).toBe(true);
    expect(scrollView.props.nestedScrollEnabled).toBe(true);
    expect(scrollView.props.directionalLockEnabled).toBe(true);
    expect(scrollView.props.alwaysBounceHorizontal).toBe(false);
    expect(scrollView.props.keyboardShouldPersistTaps).toBe('handled');

    await fireEvent(scrollView, 'layout', { nativeEvent: { layout: { width: 200, height: 48 } } });
    await fireEvent(scrollView, 'contentSizeChange', 520, 48);

    const chipWrappers = view.container.queryAll(
      (node) => node.type === 'View' && typeof node.props.onLayout === 'function' && node !== scrollView
    );
    for (let idx = 0; idx < chipWrappers.length; idx++) {
      await fireEvent(chipWrappers[idx], 'layout', {
        nativeEvent: { layout: { x: idx * 130, width: 120, y: 0, height: 44 } },
      });
    }

    await view.rerender(
      <HorizontalChipRow
        data={items}
        keyExtractor={(item) => item.id}
        selectedKey="c4"
        onScrollToChip={onScrollToChip}
        renderChip={(item) => (
          <Pressable>
            <Text>{item.label}</Text>
          </Pressable>
        )}
      />
    );

    // Chip c4 is at x=390, width=120 => center=450; viewport=200 => ideal x=350, clamped to maxScrollX=320
    expect(onScrollToChip).toHaveBeenCalledWith(320, true);
    expect(computeChipScrollOffset({ chipX: 130, chipWidth: 120, viewportWidth: 200, contentWidth: 520 })).toBe(90);
    expect(computeChipScrollOffset({ chipX: 10, chipWidth: 60, viewportWidth: 200, contentWidth: 180 })).toBeNull();
  });

  it('HoldCheckInBubble cancels hold check-in when finger drags vertically to scroll', async () => {
    const onComplete = jest.fn();
    const { getByLabelText } = await render(
      <HoldCheckInBubble
        child={DEMO_CHILDREN[0]}
        status="not_arrived"
        onCompleteCheckIn={onComplete}
        onTapCheckedIn={jest.fn()}
      />
    );

    const btn = getByLabelText(`${DEMO_CHILDREN[0].firstName} ${DEMO_CHILDREN[0].lastName}, Hold to Check In`);
    await fireEvent(btn, 'touchStart', { nativeEvent: { pageX: 40, pageY: 100 } });
    await fireEvent(btn, 'pressIn');
    await fireEvent(btn, 'touchMove', { nativeEvent: { pageX: 42, pageY: 130 } });
    await fireEvent(btn, 'longPress');
    await fireEvent(btn, 'pressOut');

    expect(onComplete).not.toHaveBeenCalled();
  });

  it.each([
    ['ParentTodayScreen', 'parent' as const, () => <ParentTodayScreen />],
    ['ParentMessagesScreen', 'parent' as const, () => <ParentMessagesScreen />],
    ['ParentBillingScreen', 'parent' as const, () => <ParentBillingScreen />],
    ['ParentFamilyScreen', 'parent' as const, () => <ParentFamilyScreen />],
    ['TeacherRoomScreen', 'teacher' as const, () => <TeacherRoomScreen />],
    ['TeacherMessagesScreen', 'teacher' as const, () => <TeacherMessagesScreen />],
    ['TeacherScheduleScreen', 'teacher' as const, () => <TeacherScheduleScreen />],
    ['DirectorPulseScreen', 'director' as const, () => <DirectorPulseScreen />],
    ['DirectorAttendanceScreen', 'director' as const, () => <DirectorAttendanceScreen />],
    ['DirectorBillingScreen', 'director' as const, () => <DirectorBillingScreen />],
    ['DirectorMoreScreen', 'director' as const, () => <DirectorMoreScreen />],
  ])('%s renders a single vertical scroll container with pull-to-refresh and tab clearance', async (_name, role, factory) => {
    useAppStore.getState().signInDemo(role);
    const view = await render(factory());

    const verticalScrolls = view.container.queryAll(
      (node) => node.type === 'RCTScrollView' && !node.props.horizontal
    );
    expect(verticalScrolls).toHaveLength(1);
    expect(verticalScrolls[0].props.refreshControl).toBeTruthy();
    expect(verticalScrolls[0].props.keyboardShouldPersistTaps).toBe('handled');
    expect(verticalScrolls[0].props.alwaysBounceVertical).toBe(true);
    expect(verticalScrolls[0].props.overScrollMode).toBe('auto');

    const flatStyle = StyleSheet.flatten(verticalScrolls[0].props.contentContainerStyle);
    expect(Number(flatStyle?.paddingBottom)).toBeGreaterThanOrEqual(116);
  });

  it('AdminInvitesScreen and SettingsModal render a single virtualized list with refreshControl', async () => {
    useAppStore.getState().signInDemo('director');

    const invView = await render(<AdminInvitesScreen />);
    const invScrolls = invView.container.queryAll(
      (node) => node.type === 'RCTScrollView' && !node.props.horizontal
    );
    expect(invScrolls).toHaveLength(1);
    expect(invScrolls[0].props.keyboardShouldPersistTaps).toBe('handled');
    expect(invScrolls[0].props.refreshControl).toBeTruthy();

    const settingsView = await render(<SettingsModal />);
    const settingsScrolls = settingsView.container.queryAll(
      (node) => node.type === 'RCTScrollView' && !node.props.horizontal
    );
    expect(settingsScrolls).toHaveLength(1);
    expect(settingsScrolls[0].props.keyboardShouldPersistTaps).toBe('handled');
    expect(settingsScrolls[0].props.refreshControl).toBeTruthy();
  });
});
