import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import React from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('@/lib/supabase', () => {
  const actual = jest.requireActual('@/lib/supabase');
  return {
    ...actual,
    isSupabaseConfigured: true,
  };
});

import CompleteProfileScreen from '@/app/(auth)/complete-profile';
import ForgotPasswordScreen from '@/app/(auth)/forgot-password';
import SignInScreen from '@/app/(auth)/sign-in';
import SignUpScreen from '@/app/(auth)/sign-up';
import VerifyEmailScreen from '@/app/(auth)/verify-email';
import WelcomeScreen from '@/app/(auth)/welcome';
import SettingsModal from '@/app/settings';
import { AuthProvider } from '@/hooks/useAuth';
import { configureGoogleSignIn } from '@/lib/auth/authService';
import { APPLE_AUTH_CODE_KEY, supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

import { seedTestSession } from './support/testSession';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => false),
    canDismiss: jest.fn(() => false),
    dismissAll: jest.fn(),
  },
}));

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe('Google & Apple Sign-In, Profile Completion, and Settings Account Controls', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAppStore.getState().setOnline(true);
    useAppStore.getState().resetSessionData();
    useAuthStore.setState({
      initialized: true,
      loading: false,
      status: 'unauthenticated',
      signOutReason: null,
      pendingUser: null,
      linkedProviders: [],
      memberships: [],
      activeMembership: null,
    });
  });

  it('exchanges Google ID token for new user -> complete_profile and ignores user cancellation silently', async () => {
    (GoogleSignin.signIn as jest.Mock).mockResolvedValueOnce({ type: 'cancelled', data: null });
    const canceled = await useAuthStore.getState().signInWithOAuth('google');
    expect(canceled).toEqual({ ok: false, canceled: true });
    expect(useAuthStore.getState().status).toBe('unauthenticated');

    const googleUser = {
      id: 'g-user-1',
      email: 'alex@gmail.com',
      email_confirmed_at: '2026-12-11T00:00:00Z',
      app_metadata: { provider: 'google', providers: ['google'] },
      user_metadata: { full_name: 'Alex Rivera' },
      identities: [{ provider: 'google' }],
    };

    (GoogleSignin.signIn as jest.Mock).mockResolvedValueOnce({
      type: 'success',
      data: {
        idToken: 'id-tok-google-1',
        user: { id: 'g-1', name: 'Alex Rivera', email: 'alex@gmail.com' },
      },
    });
    const signInIdSpy = jest.spyOn(supabase.auth, 'signInWithIdToken').mockResolvedValue({
      data: { user: googleUser as never, session: { access_token: 'supa-g' } as never },
      error: null,
    });
    jest.spyOn(supabase.auth.mfa, 'getAuthenticatorAssuranceLevel').mockResolvedValue({
      data: { currentLevel: 'aal1', nextLevel: 'aal1', currentAuthenticationMethods: [] },
      error: null,
    });
    jest.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: googleUser as never },
      error: null,
    });
    jest.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'roles') {
        return { select: () => ({ eq: () => ({ eq: async () => ({ data: [], error: null }) }) }) } as never;
      }
      return {
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: null, error: null }), data: [] }),
        }),
      } as never;
    });

    const okRes = await useAuthStore.getState().signInWithOAuth('google');
    expect(signInIdSpy).toHaveBeenCalledWith({
      provider: 'google',
      token: 'id-tok-google-1',
    });
    expect(okRes).toEqual({ ok: true, next: 'complete_profile' });
    expect(useAuthStore.getState().pendingUser?.fullName).toBe('Alex Rivera');
  });

  it('uses SHA-256 nonce for Apple Sign-In, saves first sign-in name, handles hidden email & cancel', async () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    try {
      (AppleAuthentication.signInAsync as jest.Mock).mockRejectedValueOnce({
        code: 'ERR_REQUEST_CANCELED',
      });
      const canceled = await useAuthStore.getState().signInWithOAuth('apple');
      expect(canceled).toEqual({ ok: false, canceled: true });

      const appleUser = {
        id: 'apple-u-1',
        email: 'relay123@privaterelay.appleid.com',
        email_confirmed_at: '2026-12-11T00:00:00Z',
        app_metadata: { provider: 'apple', providers: ['apple'] },
        user_metadata: {},
        identities: [{ provider: 'apple' }],
      };
      (AppleAuthentication.signInAsync as jest.Mock).mockResolvedValueOnce({
        identityToken: 'apple-id-tok',
        authorizationCode: 'apple-auth-code-9',
        fullName: { givenName: 'Taylor', familyName: 'Chen' },
        email: 'relay123@privaterelay.appleid.com',
      });

      const idTokSpy = jest.spyOn(supabase.auth, 'signInWithIdToken').mockResolvedValue({
        data: { user: appleUser as never, session: { access_token: 'supa-a' } as never },
        error: null,
      });
      const updateUserSpy = jest.spyOn(supabase.auth, 'updateUser').mockResolvedValue({
        data: { user: appleUser as never },
        error: null,
      });
      jest.spyOn(supabase.auth.mfa, 'getAuthenticatorAssuranceLevel').mockResolvedValue({
        data: { currentLevel: 'aal1', nextLevel: 'aal1', currentAuthenticationMethods: [] },
        error: null,
      });
      jest.spyOn(supabase.auth, 'getUser').mockResolvedValue({
        data: { user: appleUser as never },
        error: null,
      });
      jest.spyOn(supabase, 'from').mockImplementation((table: string) => {
        if (table === 'roles') {
          return { select: () => ({ eq: () => ({ eq: async () => ({ data: [], error: null }) }) }) } as never;
        }
        return {
          select: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: null, error: null }), data: [] }),
          }),
        } as never;
      });

      const appleRes = await useAuthStore.getState().signInWithOAuth('apple');
      expect(Crypto.digestStringAsync).toHaveBeenCalledWith('SHA-256', '00000000-0000-4000-8000-000000000001');
      expect(AppleAuthentication.signInAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          nonce: 'sha256-00000000-0000-4000-8000-000000000001',
        })
      );
      expect(idTokSpy).toHaveBeenCalledWith({
        provider: 'apple',
        token: 'apple-id-tok',
        nonce: '00000000-0000-4000-8000-000000000001',
      });
      expect(updateUserSpy).toHaveBeenCalledWith({
        data: { full_name: 'Taylor Chen', auth_provider: 'apple' },
      });
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith(APPLE_AUTH_CODE_KEY, 'apple-auth-code-9');
      expect(appleRes).toEqual({ ok: true, next: 'complete_profile' });
      expect(useAuthStore.getState().pendingUser?.fullName).toBe('Taylor Chen');
      expect(useAuthStore.getState().pendingUser?.email).toBe('relay123@privaterelay.appleid.com');
    } finally {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
    }
  });

  it('removes demo logins from Welcome/VerifyEmail and shows Apple private relay + Settings account management', async () => {
    const welcome = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <WelcomeScreen />
      </SafeAreaProvider>
    );
    expect(welcome.queryByText(/Quick Demo Sign-In/i)).toBeNull();
    expect(welcome.getByTestId('welcome-signin-btn')).toBeTruthy();
    expect(welcome.getByTestId('welcome-signup-btn')).toBeTruthy();
    expect(welcome.getByTestId('oauth-google-btn')).toBeTruthy();
    await welcome.unmount();

    const signUp = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <SignUpScreen />
      </SafeAreaProvider>
    );
    expect(signUp.getByTestId('signup-fullname-input')).toBeTruthy();
    expect(signUp.getByTestId('signup-password-input')).toBeTruthy();
    expect(signUp.getByTestId('signup-confirm-password-input')).toBeTruthy();
    expect(signUp.getByTestId('legal-privacy-link')).toBeTruthy();
    expect(signUp.getByTestId('legal-terms-link')).toBeTruthy();
    await signUp.unmount();

    useAuthStore.setState({
      status: 'complete_profile',
      pendingUser: {
        id: 'apple-u-1',
        organizationId: '',
        email: 'hidden@privaterelay.appleid.com',
        fullName: '',
        role: 'parent',
        assignedClassroomIds: [],
        childIds: [],
        locale: 'en',
        authProviders: ['apple'],
        biometricEnabled: false,
        notificationPreferences: { push: true, email: true, sms: false, emergencyBypass: true },
      },
    });

    const completeView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <CompleteProfileScreen />
      </SafeAreaProvider>
    );
    expect(completeView.getByText(/Apple Hide My Email is active/i)).toBeTruthy();
    await completeView.unmount();

    // VerifyEmail enforces 60s cooldown
    const verifyView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <VerifyEmailScreen />
      </SafeAreaProvider>
    );
    expect(verifyView.getByText(/Resend in 60s/i)).toBeTruthy();
    await verifyView.unmount();

    // SignIn screen disables submission cleanly with validation error on invalid input
    const signInView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <SignInScreen />
      </SafeAreaProvider>
    );
    await fireEvent.press(signInView.getByTestId('signin-submit-btn'));
    await waitFor(() => {
      expect(signInView.getByText('Please enter your email address.')).toBeTruthy();
    });
    await signInView.unmount();

    // Settings exposes connected provider badge, Change Password, Legal links, and Delete Account
    seedTestSession('parent', { linkedProviders: ['email'] });
    const settingsView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <SettingsModal />
      </SafeAreaProvider>
    );
    expect(settingsView.getByText('Email & Password')).toBeTruthy();
    expect(settingsView.getByTestId('settings-change-password-btn')).toBeTruthy();
    expect(settingsView.getByTestId('settings-delete-account-btn')).toBeTruthy();
    expect(settingsView.getByTestId('legal-privacy-link')).toBeTruthy();
    expect(settingsView.getByTestId('legal-terms-link')).toBeTruthy();
    await settingsView.unmount();
  });

  it('supports 8-digit OTP verification in VerifyEmail, 2-step ForgotPassword OTP, and AuthProvider events', async () => {
    useAuthStore.setState({
      initialized: true,
      status: 'verify_email',
      pendingVerificationEmail: 'otp@tinyos.app',
    });

    const verifySpy = jest
      .spyOn(useAuthStore.getState(), 'verifyEmailOtp')
      .mockResolvedValueOnce({ ok: false, error: 'This verification code has expired. Request a fresh code to continue.' })
      .mockResolvedValueOnce({ ok: true, next: 'authenticated', role: 'parent' });

    const verifyScreen = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <VerifyEmailScreen />
      </SafeAreaProvider>
    );
    expect(verifyScreen.getByTestId('verify-otp-0')).toBeTruthy();
    expect(verifyScreen.getByTestId('verify-otp-5')).toBeTruthy();
    expect(verifyScreen.getByTestId('verify-otp-7')).toBeTruthy();

    // Paste a full 8-digit OTP into box 0 and assert expired OTP shows friendly error
    await fireEvent.changeText(verifyScreen.getByTestId('verify-otp-0'), '12345678');
    await waitFor(() => {
      expect(verifyScreen.getByText(/This verification code has expired/i)).toBeTruthy();
    });
    expect(verifySpy).toHaveBeenCalledWith('12345678');
    await verifyScreen.unmount();
    verifySpy.mockRestore();

    // Forgot Password Step 1 -> Step 2 recovery OTP -> router.replace('/(auth)/reset-password')
    const reqResetSpy = jest.spyOn(supabase.auth, 'resetPasswordForEmail').mockResolvedValue({ data: {}, error: null });
    const recOtpSpy = jest.spyOn(supabase.auth, 'verifyOtp').mockResolvedValue({
      data: { user: { id: 'u-rec' } as never, session: { access_token: 'rec-tok' } as never },
      error: null,
    });

    const forgotView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ForgotPasswordScreen />
      </SafeAreaProvider>
    );
    await fireEvent.changeText(forgotView.getByTestId('forgot-email-input'), 'family@tinyos.app');
    await fireEvent.press(forgotView.getByTestId('forgot-submit-btn'));

    await waitFor(() => {
      expect(forgotView.getByTestId('recovery-otp-0')).toBeTruthy();
    });
    expect(reqResetSpy).toHaveBeenCalledWith(
      'family@tinyos.app',
      expect.objectContaining({ redirectTo: 'tinyos://reset-password' })
    );

    await fireEvent.changeText(forgotView.getByTestId('recovery-otp-0'), '87654321');
    await waitFor(() => {
      expect(recOtpSpy).toHaveBeenCalledWith({
        email: 'family@tinyos.app',
        token: '87654321',
        type: 'recovery',
      });
      expect(router.replace).toHaveBeenCalledWith('/(auth)/reset-password');
    });
    await forgotView.unmount();

    // AuthProvider binds onAuthStateChange and navigates on PASSWORD_RECOVERY
    let authCallback: ((event: string, session: unknown) => void) | undefined;
    const unsubscribe = jest.fn();
    jest.spyOn(supabase.auth, 'onAuthStateChange').mockImplementation((cb) => {
      authCallback = cb as (event: string, session: unknown) => void;
      return { data: { subscription: { id: 'sub-1', callback: cb, unsubscribe } } };
    });
    jest.spyOn(useAuthStore.getState(), 'bootstrapSession').mockResolvedValue();

    const providerView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <AuthProvider>
          <WelcomeScreen />
        </AuthProvider>
      </SafeAreaProvider>
    );
    await act(async () => {
      authCallback?.('PASSWORD_RECOVERY', { access_token: 'rec-2' });
    });
    expect(router.replace).toHaveBeenCalledWith('/(auth)/reset-password');
    await providerView.unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('configures GoogleSignin cleanly, gates iOS Apple button on isAvailableAsync, and displays diagnostics + raw auth errors when toggled on', async () => {
    expect(configureGoogleSignIn(true)).toBe(true);
    expect(GoogleSignin.configure).toHaveBeenCalledWith(
      expect.objectContaining({
        webClientId: expect.any(String),
        iosClientId: expect.any(String),
      })
    );

    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    try {
      (AppleAuthentication.isAvailableAsync as jest.Mock).mockResolvedValueOnce(true);
      const signInAppleShown = await render(
        <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
          <SignInScreen />
        </SafeAreaProvider>
      );
      await waitFor(() => {
        expect(signInAppleShown.getByTestId('oauth-apple-btn')).toBeTruthy();
      });

      (GoogleSignin.signIn as jest.Mock).mockRejectedValueOnce({
        name: 'GoogleSignInError',
        code: '12500',
        status: 400,
        message: 'Unsupported provider: provider is not enabled',
      });
      await fireEvent.press(signInAppleShown.getByTestId('oauth-google-btn'));
      await waitFor(() => {
        expect(
          signInAppleShown.getByText(/This sign-in provider is not enabled yet/i)
        ).toBeTruthy();
      });

      await fireEvent.press(signInAppleShown.getByTestId('auth-diagnostics-toggle'));
      await waitFor(() => {
        expect(signInAppleShown.getByTestId('auth-diagnostics-panel')).toBeTruthy();
        expect(signInAppleShown.getByTestId('auth-raw-error-box')).toBeTruthy();
        expect(signInAppleShown.getByText(/Unsupported provider: provider is not enabled/)).toBeTruthy();
        expect(signInAppleShown.getByText(/EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID/)).toBeTruthy();
      });

      // Simulate iOS Google cancel (-5) staying silent, then Supabase nonce mismatch showing raw error details
      (GoogleSignin.signIn as jest.Mock).mockRejectedValueOnce({ code: '-5', message: 'Canceled' });
      await act(async () => {
        const iosCancelRes = await useAuthStore.getState().signInWithOAuth('google');
        expect(iosCancelRes).toEqual({ ok: false, canceled: true });
      });

      (GoogleSignin.signIn as jest.Mock).mockResolvedValueOnce({
        type: 'success',
        data: { idToken: 'ios-tok-1', user: { id: 'g-ios', name: 'Sam', email: 'sam@gmail.com' } },
      });
      jest.spyOn(supabase.auth, 'signInWithIdToken').mockResolvedValueOnce({
        data: { user: null as never, session: null as never },
        error: {
          name: 'AuthApiError',
          code: 'validation_failed',
          status: 400,
          message: 'Passed nonce and nonce in id_token should either both exist or not',
        } as never,
      });
      await fireEvent.press(signInAppleShown.getByTestId('oauth-google-btn'));
      await waitFor(() => {
        expect(signInAppleShown.getByText(/Sign-in nonce verification failed/i)).toBeTruthy();
        expect(
          signInAppleShown.getByText(/Passed nonce and nonce in id_token should either both exist or not/)
        ).toBeTruthy();
      });
      await signInAppleShown.unmount();

      (AppleAuthentication.isAvailableAsync as jest.Mock).mockResolvedValueOnce(false);
      const signInAppleHidden = await render(
        <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
          <SignInScreen />
        </SafeAreaProvider>
      );
      await waitFor(() => {
        expect(AppleAuthentication.isAvailableAsync).toHaveBeenCalled();
      });
      expect(signInAppleHidden.queryByTestId('oauth-apple-btn')).toBeNull();
      await signInAppleHidden.unmount();
    } finally {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
    }
  });
});
