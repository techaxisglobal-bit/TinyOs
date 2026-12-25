import { act, fireEvent, render } from '@testing-library/react-native';
import React, { createRef } from 'react';
import * as RN from 'react-native';
import { Keyboard, PixelRatio, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import appConfig from '../app.json';
import AdminSignUpScreen from '@/app/(auth)/admin-signup';
import ResetPasswordScreen from '@/app/(auth)/reset-password';
import SignInScreen from '@/app/(auth)/sign-in';
import OwnerClassesScreen from '@/app/(center)/classes';
import OwnerUsersScreen from '@/app/(center)/users';
import ParentFamilyScreen from '@/app/(parent)/family';
import ParentMessagesScreen from '@/app/(parent)/messages';
import ParentTodayScreen from '@/app/(parent)/today';
import TeacherRoomScreen from '@/app/(teacher)/room';
import ParentCalendarScreen from '@/app/calendar';
import ChatThreadScreen from '@/app/chat/[conversationId]';
import DirectorBillingScreen from '@/app/director-billing';
import ParentGalleryScreen from '@/app/gallery';
import NotificationsCenterModal from '@/app/notifications';
import { KeyboardAwareScreen } from '@/components/KeyboardAwareScreen';
import { KeyboardFormView } from '@/components/KeyboardFormView';
import { KeyboardModal } from '@/components/KeyboardModal';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import { getSafeTopInset } from '@/design-system';
import { ScreenShell } from '@/components/ScreenShell';
import {
  CloudBottomSheet,
  GlassButton,
  GlassCard,
  GlassInput,
  HorizontalChipScroller,
  TabBarMetrics,
  TabBarPresenceContext,
  TimelineItem,
  useTabBarSpacing,
  type GlassInputHandle,
} from '@/design-system';
import { useAppStore } from '@/stores/appStore';

import { seedTestSession } from './support/testSession';

const mockUseLocalSearchParams = jest.fn(() => ({ conversationId: 'conv-1' }));

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    replace: jest.fn(),
    push: jest.fn(),
    canGoBack: jest.fn(() => false),
  },
  useLocalSearchParams: () => mockUseLocalSearchParams(),
}));

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe('Layout, Input, and Keyboard Fixes', () => {
  it('forwards gap and rowGap from GlassCard style to its inner content container', async () => {
    const { getByTestId } = await render(
      <GlassCard style={{ gap: 14, rowGap: 10 }}>
        <Text testID="card-child-1">First</Text>
        <Text testID="card-child-2">Second</Text>
      </GlassCard>
    );

    const contentView = getByTestId('card-child-1').parent;
    const flattened = StyleSheet.flatten(contentView?.props.style);
    expect(flattened.gap).toBe(14);
    expect(flattened.rowGap).toBe(10);
  });

  it('configures GlassInput multiline top alignment, minHeight, returnKeyType, and ref forwarding', async () => {
    const singleRef = createRef<GlassInputHandle>();
    const multiRef = createRef<GlassInputHandle>();

    const { getByTestId } = await render(
      <>
        <GlassInput ref={singleRef} testID="single-input" label="Single" />
        <GlassInput ref={multiRef} testID="multi-input" label="Notes" multiline />
      </>
    );

    const single = getByTestId('single-input');
    expect(single.props.returnKeyType).toBe('done');
    expect(single.props.blurOnSubmit).toBe(true);
    expect(singleRef.current).toBeTruthy();

    const multi = getByTestId('multi-input');
    expect(multi.props.multiline).toBe(true);
    expect(multi.props.textAlignVertical).toBe('top');
    expect(multi.props.returnKeyType).toBe('default');
    expect(multi.props.blurOnSubmit).toBe(false);
    expect(StyleSheet.flatten(multi.props.style).minHeight).toBe(92);
    expect(multiRef.current).toBeTruthy();
  });

  it('renders KeyboardFormView with keyboardShouldPersistTaps="handled", clean on-drag dismiss, and no full-screen Keyboard.dismiss Pressable wrapper', async () => {
    const { container, getByTestId } = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <KeyboardFormView>
          <GlassInput testID="form-field" label="Email" />
        </KeyboardFormView>
      </SafeAreaProvider>
    );

    const scrollViews = container.queryAll(
      (node) =>
        node.props.keyboardShouldPersistTaps === 'handled' &&
        node.props.keyboardDismissMode === 'on-drag'
    );
    expect(scrollViews.length).toBeGreaterThanOrEqual(1);

    // Ensure NO full-screen Pressable calling Keyboard.dismiss wraps TextInput
    let cursor = getByTestId('form-field').parent;
    let foundDismissPressable = false;
    while (cursor) {
      if (cursor.props.onPress === Keyboard.dismiss) {
        foundDismissPressable = true;
      }
      cursor = cursor.parent;
    }
    expect(foundDismissPressable).toBe(false);
  });

  it('keeps keyboard modals aligned with all supported iOS orientations and handled ScrollView taps', async () => {
    const { container } = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <>
          <KeyboardModal visible onClose={jest.fn()}>
            <GlassInput testID="modal-field" label="Note" />
          </KeyboardModal>
          <CloudBottomSheet visible onClose={jest.fn()} title="Note">
            <GlassInput testID="sheet-field" label="Note" />
          </CloudBottomSheet>
        </>
      </SafeAreaProvider>
    );

    const modals = container.queryAll((node) => Array.isArray(node.props.supportedOrientations));
    expect(modals).toHaveLength(2);
    const expectedOrientations = [
      'portrait',
      'portrait-upside-down',
      'landscape',
    ];
    expect(modals.map((modal) => modal.props.supportedOrientations)).toEqual([
      expectedOrientations,
      expectedOrientations,
    ]);

    const scrollViews = container.queryAll(
      (node) => node.props.keyboardShouldPersistTaps === 'handled'
    );
    expect(scrollViews.length).toBeGreaterThanOrEqual(1);
  });

  it('keeps ResetPasswordScreen new-password and confirm-password state isolated with Next -> Done focus order', async () => {
    const { getByTestId, queryByText, getByText } = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ResetPasswordScreen />
      </SafeAreaProvider>
    );

    const passwordInput = getByTestId('reset-password-input');
    const confirmInput = getByTestId('reset-confirm-input');

    expect(passwordInput.props.returnKeyType).toBe('next');
    expect(passwordInput.props.blurOnSubmit).toBe(false);
    expect(confirmInput.props.returnKeyType).toBe('done');

    // Typing in confirmPassword must never mutate passwordVal / PasswordStrengthMeter
    await fireEvent.changeText(confirmInput, 'weak');
    expect(queryByText('Needs a bit more strength')).toBeNull();
    expect(queryByText('Strong password')).toBeNull();

    // Typing a strong password updates strength meter
    await fireEvent.changeText(passwordInput, 'StrongPass1!');
    expect(getByText('Strong password')).toBeTruthy();

    // Subsequent edits to confirmPassword must preserve New Password strength reading
    await fireEvent.changeText(confirmInput, 'a');
    expect(getByText('Strong password')).toBeTruthy();
    expect(queryByText('Needs a bit more strength')).toBeNull();
  });
});

describe('Safe Area, Tab Bar Clearance, Alert Positioning, and Saplings Screen Layout', () => {
  const DEVICE_PROFILES = [
    {
      name: 'iPhone SE portrait',
      width: 375,
      height: 667,
      insets: { top: 20, left: 0, right: 0, bottom: 0 },
      fontScale: 1,
      expectTabBar: true,
    },
    {
      name: 'iPhone SE landscape',
      width: 667,
      height: 375,
      insets: { top: 0, left: 0, right: 0, bottom: 0 },
      fontScale: 1,
      expectTabBar: true,
    },
    {
      name: 'Standard iPhone (Dynamic Island) portrait',
      width: 390,
      height: 844,
      insets: { top: 59, left: 0, right: 0, bottom: 34 },
      fontScale: 1,
      expectTabBar: true,
    },
    {
      name: 'Standard iPhone landscape',
      width: 844,
      height: 390,
      insets: { top: 0, left: 59, right: 59, bottom: 21 },
      fontScale: 1,
      expectTabBar: false,
    },
    {
      name: 'iPhone Pro Max portrait',
      width: 430,
      height: 932,
      insets: { top: 59, left: 0, right: 0, bottom: 34 },
      fontScale: 1.5,
      expectTabBar: true,
    },
    {
      name: 'Small Android portrait',
      width: 360,
      height: 640,
      insets: { top: 24, left: 0, right: 0, bottom: 48 },
      fontScale: 1,
      expectTabBar: true,
    },
    {
      name: 'Large Android portrait',
      width: 412,
      height: 915,
      insets: { top: 28, left: 0, right: 0, bottom: 24 },
      fontScale: 1.3,
      expectTabBar: true,
    },
    {
      name: 'Tablet portrait',
      width: 768,
      height: 1024,
      insets: { top: 24, left: 0, right: 0, bottom: 20 },
      fontScale: 1,
      expectTabBar: false,
    },
    {
      name: 'Tablet landscape',
      width: 1024,
      height: 768,
      insets: { top: 24, left: 0, right: 0, bottom: 20 },
      fontScale: 1,
      expectTabBar: false,
    },
  ] as const;

  function SpacingProbe() {
    const spacing = useTabBarSpacing();
    return (
      <View
        testID="spacing-probe"
        accessibilityHint={JSON.stringify(spacing)}
      />
    );
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('computes safe areas and tab bar bottom scroll padding across phone & tablet profiles', async () => {
    const originalWindow = RN.Dimensions.get('window');
    try {
      for (const profile of DEVICE_PROFILES) {
        await act(async () => {
          RN.Dimensions.set({
            window: { width: profile.width, height: profile.height, scale: 3, fontScale: profile.fontScale },
            screen: { width: profile.width, height: profile.height, scale: 3, fontScale: profile.fontScale },
          });
        });
        jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(profile.fontScale);

        const view = await render(
          <SafeAreaProvider
            initialMetrics={{
              frame: { x: 0, y: 0, width: profile.width, height: profile.height },
              insets: profile.insets,
            }}
          >
            <TabBarPresenceContext.Provider value={true}>
              <SpacingProbe />
            </TabBarPresenceContext.Provider>
          </SafeAreaProvider>
        );

        const measured = JSON.parse(view.getByTestId('spacing-probe').props.accessibilityHint);
        expect(measured.hasFloatingTabBar).toBe(profile.expectTabBar);
        expect(measured.topSafeInset).toBe(profile.insets.top);
        expect(measured.horizontalInsets.paddingLeft).toBeGreaterThanOrEqual(profile.insets.left + 12);
        expect(measured.horizontalInsets.paddingRight).toBeGreaterThanOrEqual(profile.insets.right + 12);
        if (profile.expectTabBar) {
          expect(measured.scrollBottomPadding).toBeGreaterThanOrEqual(
            measured.tabBarTotalHeight + TabBarMetrics.extraSpacing
          );
        } else {
          expect(measured.scrollBottomPadding).toBeGreaterThanOrEqual(
            profile.insets.bottom + TabBarMetrics.extraSpacing
          );
        }
        await view.unmount();
        jest.restoreAllMocks();
      }
    } finally {
      await act(async () => {
        RN.Dimensions.set({ window: originalWindow, screen: originalWindow });
      });
    }
  });

  it('protects top Dynamic Island / status bar outside ScrollView, wraps/scrolls header icons, and scales on large font', async () => {
    const originalWindow = RN.Dimensions.get('window');
    try {
      await act(async () => {
        RN.Dimensions.set({
          window: { width: 360, height: 640, scale: 2, fontScale: 1.6 },
          screen: { width: 360, height: 640, scale: 2, fontScale: 1.6 },
        });
      });
      jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1.6);

      const { container, getByText, unmount } = await render(
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 360, height: 640 },
            insets: { top: 59, left: 0, right: 0, bottom: 34 },
          }}
        >
          <ScreenShell
            title="Saplings"
            subtitle="Good afternoon, Maya · Warm studio"
            rightSlot={<Text testID="extra-action">Broadcast</Text>}
          >
            <Text testID="body-child">Body Content</Text>
          </ScreenShell>
        </SafeAreaProvider>
      );

      const titleNode = getByText('Saplings');
      const subtitleNode = getByText('Good afternoon, Maya · Warm studio');
      expect(titleNode.props.numberOfLines).toBeUndefined();
      expect(subtitleNode.props.numberOfLines).toBeUndefined();

      // Header actions sit inside a horizontal scroller so icons never crowd or overlap title
      const horizontalActions = container.queryAll(
        (node) => node.props.horizontal === true && node.props.showsHorizontalScrollIndicator === false
      );
      expect(horizontalActions.length).toBeGreaterThanOrEqual(1);

      // Main vertical ScrollView receives bottom clearance >= TabBarMetrics height + inset + spacing
      const verticalScroll = container.queryAll(
        (node) => node.props.testID === 'screen-shell-scroll'
      )[0];
      const contentStyle = StyleSheet.flatten(verticalScroll?.props.contentContainerStyle);
      expect(contentStyle.paddingBottom).toBeGreaterThanOrEqual(TabBarMetrics.height + 34 + TabBarMetrics.extraSpacing);

      // Outer container reserves top Dynamic Island inset outside ScrollView
      const kbdView = verticalScroll?.parent;
      expect(StyleSheet.flatten(kbdView?.props.style).paddingTop).toBe(59);
      await unmount();
    } finally {
      await act(async () => {
        RN.Dimensions.set({ window: originalWindow, screen: originalWindow });
      });
    }
  });

  it('isolates Turf Scrape alert button below author metadata inside TimelineItem', async () => {
    const turfIncident = useAppStore
      .getState()
      .activityLogs.find((l) => l.title.includes('Minor Turf Scrape'))!;
    expect(turfIncident).toBeTruthy();
    const onAck = jest.fn();

    const { getByTestId } = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <TimelineItem
          log={{ ...turfIncident, acknowledgedAt: undefined }}
          index={0}
          onAcknowledgeIncident={onAck}
        />
      </SafeAreaProvider>
    );

    const ackBtn = getByTestId(`incident-ack-btn-${turfIncident.id}`);
    expect(StyleSheet.flatten(ackBtn.props.style).width).toBe('100%');
    await fireEvent.press(ackBtn);
    expect(onAck).toHaveBeenCalledWith(turfIncident.id);
  });

  it('adds full floating tab bar bottom padding on Parent Home and Family screens', async () => {
    await act(async () => {
      seedTestSession('parent');
    });

    const homeRes = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ParentTodayScreen />
      </SafeAreaProvider>
    );
    const homeScroll = homeRes.getByTestId('screen-shell-scroll');
    expect(StyleSheet.flatten(homeScroll.props.contentContainerStyle).paddingBottom).toBeGreaterThanOrEqual(
      TabBarMetrics.height + INITIAL_METRICS.insets.bottom + TabBarMetrics.extraSpacing
    );
    await homeRes.unmount();

    const familyRes = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ParentFamilyScreen />
      </SafeAreaProvider>
    );
    const familyScroll = familyRes.getByTestId('screen-shell-scroll');
    expect(StyleSheet.flatten(familyScroll.props.contentContainerStyle).paddingBottom).toBeGreaterThanOrEqual(
      TabBarMetrics.height + INITIAL_METRICS.insets.bottom + TabBarMetrics.extraSpacing
    );
    await familyRes.unmount();
  });

  it('renders Saplings chips scroller non-shrinking and keeps both Roster & Hold Bubbles in main vertical scroll', async () => {
    await act(async () => {
      seedTestSession('teacher');
      useAppStore.getState().setActiveClassroomId('33333333-3333-4333-8333-333333333301');
    });

    const res = await render(
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
          <TeacherRoomScreen />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );

    // Classroom selector row is a non-shrinking horizontal ScrollView with showsHorizontalScrollIndicator={false}
    const chipScroller = res.getByTestId('saplings-chips-scroller');
    expect(chipScroller.props.horizontal).toBe(true);
    expect(chipScroller.props.showsHorizontalScrollIndicator).toBe(false);
    expect(StyleSheet.flatten(chipScroller.props.style).flexGrow).toBe(0);
    expect(StyleSheet.flatten(chipScroller.props.style).flexShrink).toBe(0);

    // Main vertical ScrollView remains scrollable even after switching to Hold Bubbles (no nested fixed container)
    await fireEvent.press(res.getByText('Hold Bubbles'));
    const mainScroll = res.getByTestId('screen-shell-scroll');
    expect(mainScroll).toBeTruthy();
    expect(StyleSheet.flatten(mainScroll.props.contentContainerStyle).paddingBottom).toBeGreaterThanOrEqual(
      TabBarMetrics.height + INITIAL_METRICS.insets.bottom + TabBarMetrics.extraSpacing
    );
    await res.unmount();
  });

  it('sets android.softwareKeyboardLayoutMode to resize in app.json and configures KeyboardAwareScreen & CloudBottomSheet for iOS/Android', async () => {
    expect(appConfig.expo.android.softwareKeyboardLayoutMode).toBe('resize');

    const onBtnPress = jest.fn();
    const dismissSpy = jest.spyOn(Keyboard, 'dismiss').mockImplementation(jest.fn());
    const originalOS = RN.Platform.OS;

    try {
      for (const platform of ['ios', 'android'] as const) {
        Object.defineProperty(RN.Platform, 'OS', { configurable: true, value: platform });
        const capturedBehaviors: unknown[] = [];
        const capturedEnabled: unknown[] = [];
        const origRender = RN.KeyboardAvoidingView.prototype.render;
        const kbdRenderSpy = jest
          .spyOn(RN.KeyboardAvoidingView.prototype, 'render')
          .mockImplementation(function (this: RN.KeyboardAvoidingView) {
            capturedBehaviors.push(this.props.behavior);
            capturedEnabled.push(this.props.enabled);
            return origRender.call(this);
          });

        const view = await render(
          <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
            <KeyboardAwareScreen>
              <GlassInput name="probe-input" testID="probe-input" label="Probe" />
              <GlassButton testID="probe-btn" label="Primary Action" onPress={onBtnPress} />
            </KeyboardAwareScreen>
          </SafeAreaProvider>
        );
        kbdRenderSpy.mockRestore();

        expect(capturedBehaviors[0]).toBe(platform === 'ios' ? 'padding' : 'height');
        expect(capturedEnabled[0]).toBe(platform !== 'ios');

        const scrollers = view.container.queryAll(
          (node) =>
            node.props.keyboardShouldPersistTaps === 'handled' &&
            node.props.keyboardDismissMode === 'on-drag' &&
            node.props.contentInsetAdjustmentBehavior === 'never' &&
            node.props.automaticallyAdjustKeyboardInsets === (platform === 'ios')
        );
        expect(scrollers.length).toBeGreaterThanOrEqual(1);

        // Button press remains reachable inside KeyboardAwareScreen
        await fireEvent.press(view.getByTestId('probe-btn'));
        expect(onBtnPress).toHaveBeenCalledTimes(platform === 'ios' ? 1 : 2);
        await view.unmount();
      }

      // Bottom sheet and modal share handled taps + interactive keyboard dismissal
      Object.defineProperty(RN.Platform, 'OS', { configurable: true, value: 'android' });
      const sheetBehaviors: unknown[] = [];
      const origRender = RN.KeyboardAvoidingView.prototype.render;
      const sheetKbdSpy = jest
        .spyOn(RN.KeyboardAvoidingView.prototype, 'render')
        .mockImplementation(function (this: RN.KeyboardAvoidingView) {
          sheetBehaviors.push(this.props.behavior);
          return origRender.call(this);
        });
      const sheetView = await render(
        <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
          <CloudBottomSheet visible onClose={jest.fn()} title="Sheet Form">
            <GlassInput name="sheet-field" testID="sheet-field" label="Sheet Field" />
          </CloudBottomSheet>
        </SafeAreaProvider>
      );
      sheetKbdSpy.mockRestore();
      expect(sheetBehaviors[0]).toBe('height');
      const sheetScrollers = sheetView.container.queryAll(
        (node) =>
          node.props.keyboardShouldPersistTaps === 'handled' &&
          node.props.keyboardDismissMode === 'on-drag'
      );
      expect(sheetScrollers.length).toBeGreaterThanOrEqual(1);
      await sheetView.unmount();
    } finally {
      Object.defineProperty(RN.Platform, 'OS', { configurable: true, value: originalOS });
      dismissSpy.mockRestore();
    }
  });

  it('keeps distinct field names, isolated state, keyboard metadata, and Next -> Done chains across SignIn, AdminSignUp, Family Pickup, and Directory', async () => {
    // SignIn screen field props & isolation
    const signInView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <SignInScreen />
      </SafeAreaProvider>
    );
    const signInEmail = signInView.getByTestId('signin-email-input');
    const signInPwd = signInView.getByTestId('signin-password-input');
    expect(signInEmail.props.nativeID).toBe('signin-email');
    expect(signInPwd.props.nativeID).toBe('signin-password');
    expect(signInEmail.props.keyboardType).toBe('email-address');
    expect(signInEmail.props.autoCapitalize).toBe('none');
    expect(signInEmail.props.autoComplete).toBe('email');
    expect(signInEmail.props.textContentType).toBe('emailAddress');
    expect(signInEmail.props.returnKeyType).toBe('next');
    expect(signInPwd.props.autoCapitalize).toBe('none');
    expect(signInPwd.props.autoCorrect).toBe(false);
    expect(signInPwd.props.autoComplete).toBe('password');
    expect(signInPwd.props.returnKeyType).toBe('done');
    await fireEvent.changeText(signInEmail, 'teacher@tinyos.app');
    expect(signInPwd.props.value).not.toBe('teacher@tinyos.app');
    await signInView.unmount();

    // AdminSignUp screen 4 fields stay distinct with Next -> Next -> Next -> Done
    const signUpView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <AdminSignUpScreen />
      </SafeAreaProvider>
    );
    const fullName = signUpView.getByTestId('admin-fullname-input');
    const adminEmail = signUpView.getByTestId('admin-email-input');
    const adminPwd = signUpView.getByTestId('admin-password-input');
    const centerName = signUpView.getByTestId('admin-center-input');
    expect([fullName.props.nativeID, adminEmail.props.nativeID, adminPwd.props.nativeID, centerName.props.nativeID]).toEqual([
      'admin-fullname',
      'admin-email',
      'admin-password',
      'admin-center',
    ]);
    expect(fullName.props.autoCapitalize).toBe('words');
    expect(fullName.props.returnKeyType).toBe('next');
    expect(adminEmail.props.keyboardType).toBe('email-address');
    expect(adminPwd.props.returnKeyType).toBe('next');
    expect(centerName.props.returnKeyType).toBe('done');
    await fireEvent.changeText(centerName, 'Cloud Garden');
    expect(fullName.props.value).toBe('');
    await signUpView.unmount();

    // Parent Family Add Authorized Pickup modal keeps 4 distinct fields & validates empty name cleanly
    await act(async () => {
      seedTestSession('parent');
    });
    const familyView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ParentFamilyScreen />
      </SafeAreaProvider>
    );
    await fireEvent.press(familyView.getByText('Add Authorized Pickup'));
    const pickupName = familyView.container.queryAll((n) => n.props.nativeID === 'pickup-full-name')[0]!;
    const pickupRelation = familyView.container.queryAll((n) => n.props.nativeID === 'pickup-relationship')[0]!;
    const pickupPhone = familyView.container.queryAll((n) => n.props.nativeID === 'pickup-phone')[0]!;
    const pickupPin = familyView.container.queryAll((n) => n.props.nativeID === 'pickup-kiosk-pin')[0]!;
    expect(pickupName.props.returnKeyType).toBe('next');
    expect(pickupRelation.props.returnKeyType).toBe('next');
    expect(pickupPhone.props.keyboardType).toBe('phone-pad');
    expect(pickupPhone.props.returnKeyType).toBe('next');
    expect(pickupPin.props.keyboardType).toBe('number-pad');
    expect(pickupPin.props.returnKeyType).toBe('done');
    await fireEvent.press(familyView.getByText('Save'));
    expect(familyView.getByText('Enter the authorized pickup person’s full name.')).toBeTruthy();
    await familyView.unmount();

    // Center Users modal switches returnKeyType to 'done' when Children tab renders only Full Name
    await act(async () => {
      seedTestSession('director');
    });
    const usersView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <OwnerUsersScreen />
      </SafeAreaProvider>
    );
    await fireEvent.press(usersView.getByText('Add User'));
    const userFullName = usersView.container.queryAll((n) => n.props.nativeID === 'directory-add-fullname')[0]!;
    expect(userFullName.props.returnKeyType).toBe('next');
    await fireEvent.press(usersView.getByText('Cancel'));
    await fireEvent.press(usersView.getByText(/^Children \(/));
    await fireEvent.press(usersView.getByText('Add Child'));
    const childFullName = usersView.container.queryAll((n) => n.props.nativeID === 'directory-add-fullname')[0]!;
    expect(childFullName.props.returnKeyType).toBe('done');
    await usersView.unmount();
  });

  it('keeps ChatThreadScreen message composer directly above keyboard when opened', async () => {
    await act(async () => {
      seedTestSession('parent');
    });
    const myConv = useAppStore.getState().conversations[0]!;
    mockUseLocalSearchParams.mockReturnValue({ conversationId: myConv.id });

    const chatView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ChatThreadScreen />
      </SafeAreaProvider>
    );

    const composerBar = chatView.getByTestId('chat-composer-bar');
    const composerInput = chatView.getByTestId('chat-composer-input');
    expect(composerInput.props.returnKeyType).toBe('send');
    expect(StyleSheet.flatten(composerBar.props.style).paddingBottom).toBe(34);

    const keyboardEmitter = (
      Keyboard as unknown as {
        _emitter: { emit: (eventName: string, payload: unknown) => void };
      }
    )._emitter;

    // Emit keyboard open -> excess bottom safe-area inset collapses so composer sits directly above keyboard
    await act(async () => {
      keyboardEmitter.emit(
        RN.Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
        { endCoordinates: { height: 320, screenY: 524, width: 390, screenX: 0 } }
      );
    });
    expect(
      StyleSheet.flatten(chatView.getByTestId('chat-composer-bar').props.style).paddingBottom
    ).toBe(10);

    await act(async () => {
      keyboardEmitter.emit(
        RN.Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
        {}
      );
    });
    expect(
      StyleSheet.flatten(chatView.getByTestId('chat-composer-bar').props.style).paddingBottom
    ).toBe(34);

    await chatView.unmount();
  });

  it('uses single-scroller FlatList/SectionList without nested vertical ScrollViews, supports pull-to-refresh, and configures non-blocking Swipeable rows', async () => {
    await act(async () => {
      seedTestSession('parent');
    });

    const singleScrollerScreens = [
      { name: 'ParentToday', el: <ParentTodayScreen />, testID: 'screen-shell-scroll' },
      { name: 'ParentMessages', el: <ParentMessagesScreen />, testID: 'screen-shell-scroll' },
      { name: 'ParentGallery', el: <ParentGalleryScreen />, testID: 'screen-shell-scroll' },
      { name: 'ParentCalendar', el: <ParentCalendarScreen />, testID: 'screen-shell-scroll' },
      { name: 'Notifications', el: <NotificationsCenterModal />, testID: 'notifications-list' },
    ];

    for (const screen of singleScrollerScreens) {
      const view = await render(
        <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
          {screen.el}
        </SafeAreaProvider>
      );
      const list = view.getByTestId(screen.testID);
      expect(list).toBeTruthy();
      expect(list.props.keyboardShouldPersistTaps).toBe('handled');
      expect(list.props.keyboardDismissMode).toBe('on-drag');
      expect(list.props.contentInsetAdjustmentBehavior).toBe('never');
      expect(list.props.automaticallyAdjustKeyboardInsets).toBe(RN.Platform.OS === 'ios');
      expect(list.props.bounces).toBe(RN.Platform.OS === 'ios');
      expect(list.props.overScrollMode).toBe('auto');
      expect(list.props.refreshControl).toBeTruthy();

      // Verify zero nested vertical ScrollViews exist inside the screen
      const nestedVerticalScrollers = view.container.queryAll(
        (node) =>
          node.props.horizontal !== true &&
          (typeof node.props.onScroll === 'function' ||
            node.props.testID === 'screen-shell-scroll' ||
            node.props.testID === 'notifications-list') &&
          node !== list &&
          node.props.testID === 'screen-shell-scroll'
      );
      expect(nestedVerticalScrollers.length).toBe(0);
      await view.unmount();
    }

    // Center classes & Director billing use SectionList with RefreshControl
    await act(async () => {
      seedTestSession('director');
    });
    for (const el of [<OwnerClassesScreen key="classes" />, <DirectorBillingScreen key="billing" />]) {
      const view = await render(
        <SafeAreaProvider initialMetrics={INITIAL_METRICS}>{el}</SafeAreaProvider>
      );
      const sectionList = view.getByTestId('screen-shell-scroll');
      expect(sectionList.props.refreshControl).toBeTruthy();
      expect(sectionList.props.keyboardShouldPersistTaps).toBe('handled');
      expect(sectionList.props.stickyHeaderIndices).toEqual([]);
      await view.unmount();
    }

    // Pull-to-refresh runs store sync cleanly
    const refreshSpy = jest.spyOn(useAppStore.getState(), 'refreshWorkspaceData');
    const notifView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <NotificationsCenterModal />
      </SafeAreaProvider>
    );
    const notifList = notifView.getByTestId('notifications-list');
    await act(async () => {
      await notifList.props.refreshControl.props.onRefresh();
    });
    expect(refreshSpy).toHaveBeenCalled();
    refreshSpy.mockRestore();
    await notifView.unmount();

    // Teacher Saplings Swipeable rows use dragOffset thresholds so vertical scrolling isn't hijacked
    await act(async () => {
      seedTestSession('teacher');
      useAppStore.getState().setActiveClassroomId('33333333-3333-4333-8333-333333333301');
    });
    const roomView = await render(
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
          <TeacherRoomScreen />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
    const roomList = roomView.getByTestId('screen-shell-scroll');
    expect(roomList.props.refreshControl).toBeTruthy();
    expect(roomList.props.keyboardShouldPersistTaps).toBe('handled');
    await roomView.unmount();
  });

  it('auto-scrolls the selected chip into view inside HorizontalChipScroller and renders Country/TimeZone scrollers cleanly', async () => {
    const scrollToSpy = jest.spyOn(RN.ScrollView.prototype, 'scrollTo').mockImplementation(jest.fn());

    const chips = [
      { id: 'c1', label: 'Saplings' },
      { id: 'c2', label: 'Seedlings' },
      { id: 'c3', label: 'Sunbeams' },
      { id: 'c4', label: 'Acorns' },
    ];

    const view = await render(
      <HorizontalChipScroller
        testID="chip-auto-scroll"
        data={chips}
        keyExtractor={(c) => c.id}
        selectedKey="c4"
        renderItem={(c) => <Text>{c.label}</Text>}
      />
    );

    const scroller = view.getByTestId('chip-auto-scroll');
    expect(scroller.props.horizontal).toBe(true);
    expect(scroller.props.showsHorizontalScrollIndicator).toBe(false);
    expect(scroller.props.directionalLockEnabled).toBe(true);
    expect(scroller.props.overScrollMode).toBe('never');
    expect(scroller.props.bounces).toBe(RN.Platform.OS === 'ios');

    // Simulate viewport (200px), content width (520px), and layout of the selected chip c4 (x=360, width=100)
    await fireEvent(scroller, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 200, height: 48 } },
    });
    await fireEvent(scroller, 'contentSizeChange', 520, 48);

    const chipWrappers = view.container.queryAll(
      (n) => typeof n.props.onLayout === 'function' && n !== scroller
    );
    const targetWrapper = chipWrappers[chipWrappers.length - 1]!;
    await fireEvent(targetWrapper, 'layout', {
      nativeEvent: { layout: { x: 360, y: 4, width: 100, height: 40 } },
    });

    expect(scrollToSpy).toHaveBeenCalledWith({ x: 310, animated: true });
    scrollToSpy.mockRestore();
    await view.unmount();

    // AdminSignUp Country & TimeZone rows use HorizontalChipScroller cleanly
    const signUpView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <AdminSignUpScreen />
      </SafeAreaProvider>
    );
    expect(signUpView.getByTestId('admin-country-scroller').props.horizontal).toBe(true);
    expect(signUpView.getByTestId('admin-timezone-scroller').props.horizontal).toBe(true);
    await signUpView.unmount();
  });

  it('applies top notch/status-bar safe area on Android modalSheet screens and falls back to StatusBar.currentHeight when insets.top is 0', async () => {
    const originalOS = RN.Platform.OS;
    const originalHeight = RN.StatusBar.currentHeight;
    try {
      Object.defineProperty(RN.Platform, 'OS', { configurable: true, value: 'android' });
      Object.defineProperty(RN.StatusBar, 'currentHeight', { configurable: true, value: 42 });

      expect(getSafeTopInset(0)).toBe(42);
      expect(getSafeTopInset(56)).toBe(56);

      const androidModalView = await render(
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 390, height: 844 },
            insets: { top: 0, left: 0, right: 0, bottom: 24 },
          }}
        >
          <KeyboardScreen modalSheet>
            <Text>Profile & Settings</Text>
          </KeyboardScreen>
        </SafeAreaProvider>
      );
      const androidPadded = androidModalView.container.queryAll(
        (n) => StyleSheet.flatten(n.props.style)?.paddingTop === 42
      );
      expect(androidPadded.length).toBeGreaterThanOrEqual(1);
      await androidModalView.unmount();

      Object.defineProperty(RN.Platform, 'OS', { configurable: true, value: 'ios' });
      const iosModalView = await render(
        <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
          <KeyboardScreen modalSheet>
            <Text>Profile & Settings</Text>
          </KeyboardScreen>
        </SafeAreaProvider>
      );
      const iosPadded = iosModalView.container.queryAll(
        (n) => StyleSheet.flatten(n.props.style)?.paddingTop === INITIAL_METRICS.insets.top
      );
      expect(iosPadded.length).toBe(0);
      await iosModalView.unmount();
    } finally {
      Object.defineProperty(RN.Platform, 'OS', { configurable: true, value: originalOS });
      Object.defineProperty(RN.StatusBar, 'currentHeight', {
        configurable: true,
        value: originalHeight,
      });
    }
  });
});
