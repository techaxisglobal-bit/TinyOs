import { act, fireEvent, render } from '@testing-library/react-native';
import React, { createRef } from 'react';
import * as RN from 'react-native';
import { Keyboard, StyleSheet, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AdminSignUpScreen from '@/app/(auth)/admin-signup';
import ResetPasswordScreen from '@/app/(auth)/reset-password';
import SignUpScreen from '@/app/(auth)/sign-up';
import SettingsModal from '@/app/settings';
import { FormInput, type FormInputHandle } from '@/components/FormInput';
import { KeyboardModal } from '@/components/KeyboardModal';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import { ScreenListShell, ScreenSectionShell } from '@/components/ScreenShell';
import { OtpCodeInput } from '@/components/auth/OtpCodeInput';
import { CloudBottomSheet, GlassInput, PebbleTabBar } from '@/design-system';

import { seedTestSession } from './support/testSession';

jest.mock('react-native-gesture-handler', () => {
  const actual = jest.requireActual('react-native-gesture-handler');
  return {
    ...actual,
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  };
});

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    replace: jest.fn(),
    push: jest.fn(),
    canGoBack: jest.fn(() => false),
    canDismiss: jest.fn(() => false),
    dismissAll: jest.fn(),
  },
  useLocalSearchParams: () => ({}),
  usePathname: () => '/',
  useSegments: () => [],
  Redirect: () => null,
}));

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe('iOS Systematic Keyboard Fixes', () => {
  const originalOS = RN.Platform.OS;

  afterEach(() => {
    Object.defineProperty(RN.Platform, 'OS', { configurable: true, value: originalOS });
    jest.restoreAllMocks();
  });

  it('delegates iOS scrollable inset avoidance to native UIScrollView while keeping padding on non-scrollable KeyboardScreen', async () => {
    Object.defineProperty(RN.Platform, 'OS', { configurable: true, value: 'ios' });

    const capturedOffsets: unknown[] = [];
    const capturedBehaviors: unknown[] = [];
    const capturedEnabled: unknown[] = [];
    const origRender = RN.KeyboardAvoidingView.prototype.render;
    const kbdSpy = jest
      .spyOn(RN.KeyboardAvoidingView.prototype, 'render')
      .mockImplementation(function (this: RN.KeyboardAvoidingView) {
        capturedBehaviors.push(this.props.behavior);
        capturedOffsets.push(this.props.keyboardVerticalOffset);
        capturedEnabled.push(this.props.enabled);
        return origRender.call(this);
      });

    const view = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <KeyboardScreen scrollTestID="kbd-screen-scroll" modalSheet keyboardVerticalOffset={6}>
          <FormInput preset="email" testID="probe-email" label="Email" value="" onChangeText={jest.fn()} />
        </KeyboardScreen>
      </SafeAreaProvider>
    );

    expect(capturedBehaviors[0]).toBe('padding');
    expect(capturedEnabled[0]).toBe(false);
    expect(capturedOffsets[0]).toBe(0);

    const scroller = view.getByTestId('kbd-screen-scroll');
    expect(scroller.props.keyboardShouldPersistTaps).toBe('handled');
    expect(scroller.props.keyboardDismissMode).toBe('on-drag');
    expect(scroller.props.contentInsetAdjustmentBehavior).toBe('never');
    expect(scroller.props.automaticallyAdjustKeyboardInsets).toBe(true);
    await view.unmount();

    capturedOffsets.length = 0;
    capturedBehaviors.length = 0;
    capturedEnabled.length = 0;

    const stickyView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <KeyboardScreen scrollable={false} modalSheet keyboardVerticalOffset={6}>
          <FormInput preset="email" testID="probe-sticky-email" label="Email" value="" onChangeText={jest.fn()} />
        </KeyboardScreen>
      </SafeAreaProvider>
    );
    kbdSpy.mockRestore();

    expect(capturedBehaviors[0]).toBe('padding');
    expect(capturedEnabled[0]).toBe(true);
    expect(capturedOffsets[0]).toBe(INITIAL_METRICS.insets.top + 6);
    await stickyView.unmount();
  });

  it('uses native iOS keyboard insets for list shells and keyboard modals', async () => {
    Object.defineProperty(RN.Platform, 'OS', { configurable: true, value: 'ios' });

    const listView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ScreenListShell
          title="Directory"
          data={[{ id: '1', label: 'Row' }]}
          keyExtractor={(i) => i.id}
          renderItem={({ item }) => <Text>{item.label}</Text>}
        />
      </SafeAreaProvider>
    );
    const flatList = listView.getByTestId('screen-shell-scroll');
    expect(flatList.props.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(flatList.props.contentInsetAdjustmentBehavior).toBe('never');
    expect(flatList.props.keyboardDismissMode).toBe('on-drag');
    await listView.unmount();

    const sectionView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ScreenSectionShell
          title="Classes"
          sections={[{ title: 'Group', data: [{ id: 'a', label: 'Item' }] }]}
          keyExtractor={(i) => i.id}
          renderSectionHeader={({ section }) => <Text>{section.title}</Text>}
          renderItem={({ item }) => <Text>{item.label}</Text>}
        />
      </SafeAreaProvider>
    );
    const sectionList = sectionView.getByTestId('screen-shell-scroll');
    expect(sectionList.props.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(sectionList.props.contentInsetAdjustmentBehavior).toBe('never');
    expect(sectionList.props.keyboardDismissMode).toBe('on-drag');
    await sectionView.unmount();

    const sheetAvoiderEnabled: boolean[] = [];
    const sheetAvoiderRender = RN.KeyboardAvoidingView.prototype.render;
    const sheetAvoiderSpy = jest
      .spyOn(RN.KeyboardAvoidingView.prototype, 'render')
      .mockImplementation(function (this: RN.KeyboardAvoidingView) {
        sheetAvoiderEnabled.push(Boolean(this.props.enabled));
        return sheetAvoiderRender.call(this);
      });

    const sheetView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <CloudBottomSheet visible onClose={jest.fn()} title="Sheet">
          <FormInput preset="text" label="Note" value="" onChangeText={jest.fn()} />
        </CloudBottomSheet>
      </SafeAreaProvider>
    );
    const sheetScrollers = sheetView.container.queryAll(
      (node) => node.props.keyboardShouldPersistTaps === 'handled'
    );
    expect(sheetScrollers.length).toBeGreaterThanOrEqual(1);
    expect(sheetScrollers[0]?.props.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(sheetScrollers[0]?.props.contentInsetAdjustmentBehavior).toBe('never');
    expect(sheetScrollers[0]?.props.keyboardDismissMode).toBe('on-drag');
    expect(sheetAvoiderEnabled[0]).toBe(false);
    sheetAvoiderSpy.mockRestore();
    await sheetView.unmount();
  });

  it('configures FormInput presets consistently, separates confirmPassword from newPassword, and wires nextFieldRef focus chain', async () => {
    const secondRef = createRef<FormInputHandle>();
    const focusSpy = jest.fn();

    const view = await render(
      <>
        <FormInput
          preset="newPassword"
          testID="preset-new-pwd"
          label="New Password"
          value="Secret12"
          onChangeText={jest.fn()}
          nextFieldRef={secondRef}
        />
        <FormInput
          ref={secondRef}
          preset="confirmPassword"
          testID="preset-confirm-pwd"
          label="Confirm Password"
          value="Secret12"
          onChangeText={jest.fn()}
        />
        <FormInput preset="inviteCode" testID="preset-invite" label="Code" value="" onChangeText={jest.fn()} />
        <FormInput preset="oneTimeCode" testID="preset-otp" label="OTP" value="" onChangeText={jest.fn()} />
        <FormInput preset="pin" testID="preset-pin" label="PIN" value="" onChangeText={jest.fn()} />
      </>
    );

    const newPwd = view.getByTestId('preset-new-pwd');
    const confirmPwd = view.getByTestId('preset-confirm-pwd');
    const invite = view.getByTestId('preset-invite');
    const otp = view.getByTestId('preset-otp');
    const pin = view.getByTestId('preset-pin');

    expect(newPwd.props.textContentType).toBe('newPassword');
    expect(newPwd.props.autoComplete).toBe('new-password');
    expect(newPwd.props.returnKeyType).toBe('next');
    expect(newPwd.props.blurOnSubmit).toBe(false);

    // Must NOT repeat newPassword to avoid iOS Strong Password / Keychain dismissal conflicts
    expect(confirmPwd.props.textContentType).toBe('none');
    expect(confirmPwd.props.autoComplete).toBe('off');
    expect(confirmPwd.props.secureTextEntry).toBe(true);
    expect(confirmPwd.props.returnKeyType).toBe('done');

    expect(invite.props.autoCapitalize).toBe('characters');
    expect(invite.props.textContentType).toBe('none');
    expect(otp.props.textContentType).toBe('oneTimeCode');
    expect(otp.props.keyboardType).toBe('number-pad');
    expect(pin.props.textContentType).toBe('none');
    expect(pin.props.autoComplete).toBe('off');
    expect(pin.props.keyboardType).toBe('number-pad');

    (secondRef as { current: { focus?: () => void } | null }).current = { focus: focusSpy };
    await fireEvent(newPwd, 'submitEditing');
    expect(focusSpy).toHaveBeenCalledTimes(1);
    await view.unmount();
  });

  it('prevents duplicate textContentType="newPassword" across SignUp, AdminSignUp, ResetPassword, and Settings Change Password modal', async () => {
    for (const ScreenEl of [<SignUpScreen key="su" />, <AdminSignUpScreen key="asu" />, <ResetPasswordScreen key="rp" />]) {
      const view = await render(
        <SafeAreaProvider initialMetrics={INITIAL_METRICS}>{ScreenEl}</SafeAreaProvider>
      );
      const newPwdNodes = view.container.queryAll(
        (n) => n.props.textContentType === 'newPassword'
      );
      expect(newPwdNodes).toHaveLength(1);
      await view.unmount();
    }

    await act(async () => {
      seedTestSession('parent');
    });
    const settingsView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <SettingsModal />
      </SafeAreaProvider>
    );
    await fireEvent.press(settingsView.getByTestId('settings-change-password-btn'));
    const settingsNewPwdNodes = settingsView.container.queryAll(
      (n) => n.props.textContentType === 'newPassword'
    );
    expect(settingsNewPwdNodes).toHaveLength(1);
    await settingsView.unmount();
  });

  it('uses native iOS scroll insets for KeyboardModal and hides PebbleTabBar without Yoga display:none thrash', async () => {
    Object.defineProperty(RN.Platform, 'OS', { configurable: true, value: 'ios' });

    const initialFocus = jest.fn();
    const modalAvoiderEnabled: boolean[] = [];
    const modalAvoiderRender = RN.KeyboardAvoidingView.prototype.render;
    const modalAvoiderSpy = jest
      .spyOn(RN.KeyboardAvoidingView.prototype, 'render')
      .mockImplementation(function (this: RN.KeyboardAvoidingView) {
        modalAvoiderEnabled.push(Boolean(this.props.enabled));
        return modalAvoiderRender.call(this);
      });
    const modalView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <KeyboardModal
          visible
          onClose={jest.fn()}
          initialFocusRef={{ current: { focus: initialFocus } }}
        >
          <FormInput preset="text" testID="km-input" label="Field" value="" onChangeText={jest.fn()} />
        </KeyboardModal>
      </SafeAreaProvider>
    );

    const cardBefore = modalView.container.queryAll(
      (n) => StyleSheet.flatten(n.props.style)?.maxWidth === 440
    )[0]!;
    expect(StyleSheet.flatten(cardBefore.props.style).maxHeight).toBe('100%');

    const modalScrollers = modalView.container.queryAll(
      (n) => n.props.keyboardShouldPersistTaps === 'handled'
    );
    expect(modalScrollers[0]?.props.contentInsetAdjustmentBehavior).toBe('never');
    expect(modalScrollers[0]?.props.keyboardDismissMode).toBe('on-drag');
    expect(modalScrollers[0]?.props.automaticallyAdjustKeyboardInsets).toBe(true);

    const focusModal = modalView.container.queryAll(
      (n) => typeof n.props.onShow === 'function' && Array.isArray(n.props.supportedOrientations)
    )[0];
    expect(focusModal).toBeTruthy();
    await act(async () => focusModal?.props.onShow());
    expect(initialFocus).toHaveBeenCalledTimes(1);
    expect(modalAvoiderEnabled[0]).toBe(false);
    modalAvoiderSpy.mockRestore();

    const keyboardEmitter = (
      Keyboard as unknown as {
        _emitter: { emit: (eventName: string, payload: unknown) => void };
      }
    )._emitter;

    await act(async () => {
      keyboardEmitter.emit('keyboardWillShow', {
        endCoordinates: { height: 336, screenY: 508, width: 390, screenX: 0 },
      });
    });

    const cardAfter = modalView.container.queryAll(
      (n) => StyleSheet.flatten(n.props.style)?.maxWidth === 440
    )[0]!;
    expect(StyleSheet.flatten(cardAfter.props.style).maxHeight).toBe('100%');
    await modalView.unmount();

    const tabBarView = await render(
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
          <PebbleTabBar
            state={
              {
                index: 0,
                routes: [
                  { key: 'today', name: 'today' },
                  { key: 'family', name: 'family' },
                ],
                stale: false,
                type: 'tab',
                history: [],
                preloadedRouteKeys: [],
              } as never
            }
            descriptors={{
              today: { options: { title: 'Home' } } as never,
              family: { options: { title: 'Family' } } as never,
            }}
            emitter={{ emit: jest.fn(() => ({ defaultPrevented: false })) } as never}
            insets={INITIAL_METRICS.insets}
            navigateToTab={jest.fn()}
          />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );

    expect(tabBarView.getByTestId('pebble-tab-bar-host').props.pointerEvents).toBe('box-none');
    await act(async () => {
      keyboardEmitter.emit('keyboardWillShow', {
        endCoordinates: { height: 320, screenY: 524, width: 390, screenX: 0 },
      });
    });
    const hiddenHost = tabBarView.getByTestId('pebble-tab-bar-host', {
      includeHiddenElements: true,
    });
    expect(hiddenHost.props.pointerEvents).toBe('none');
    expect(hiddenHost.props.accessibilityElementsHidden).toBe(true);
    expect(StyleSheet.flatten(hiddenHost.props.style).opacity).toBe(0);
    expect(StyleSheet.flatten(hiddenHost.props.style).display).toBeUndefined();

    await act(async () => {
      keyboardEmitter.emit('keyboardWillHide', {});
    });
    expect(tabBarView.getByTestId('pebble-tab-bar-host').props.pointerEvents).toBe('box-none');
    await tabBarView.unmount();
  });

  it('keeps OtpCodeInput free of outer Pressable responder wrappers and keeps GlassInput borderWidth constant on focus', async () => {
    Object.defineProperty(RN.Platform, 'OS', { configurable: true, value: 'ios' });

    const otpView = await render(<OtpCodeInput value="" onChange={jest.fn()} length={6} />);
    const firstOtpBox = otpView.getByTestId('otp-box-0');
    let cursor = firstOtpBox.parent;
    let hasPressableAncestor = false;
    while (cursor) {
      if (typeof cursor.props.onPress === 'function') {
        hasPressableAncestor = true;
      }
      cursor = cursor.parent;
    }
    expect(hasPressableAncestor).toBe(false);
    expect(StyleSheet.flatten(firstOtpBox.props.style).borderWidth).toBe(1.5);
    await otpView.unmount();

    const inputView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <GlassInput testID="stable-border-input" label="Child name" value="" onChangeText={jest.fn()} />
      </SafeAreaProvider>
    );
    const inputNode = inputView.getByTestId('stable-border-input');
    const shellBefore = inputNode.parent!;
    expect(StyleSheet.flatten(shellBefore.props.style).borderWidth).toBe(1.5);
    await fireEvent(inputNode, 'focus', { nativeEvent: {} });
    const shellAfter = inputView.getByTestId('stable-border-input').parent!;
    expect(StyleSheet.flatten(shellAfter.props.style).borderWidth).toBe(1.5);
    await inputView.unmount();
  });
});
