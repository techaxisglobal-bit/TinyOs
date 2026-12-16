import { render } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';

import { redirectSystemPath } from '@/app/+native-intent';
import NotFoundScreen from '@/app/+not-found';
import { parseTinyOsUrl } from '@/lib/auth/deepLinks';
import {
  canonicalizeRoute,
  navigatePostAuth,
  resolveSafeHome,
  routeForRole,
  safeBack,
} from '@/lib/auth/navigation';
import { useAuthStore } from '@/stores/authStore';

import { seedTestSession } from './support/testSession';

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    replace: jest.fn(),
    push: jest.fn(),
    canGoBack: jest.fn(() => false),
    canDismiss: jest.fn(() => false),
    dismissAll: jest.fn(),
  },
  Redirect: ({ href }: { href: string }) => {
    const ReactLib = require('react');
    const { Text } = require('react-native');
    return ReactLib.createElement(Text, { testID: 'redirect-target' }, String(href));
  },
}));

describe('Expo Router Navigation, Deep Links & Safe Back Behavior', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await useAuthStore.getState().signOut('user');
    useAuthStore.getState().clearSignedOutState();
  });

  it('ignores bare tinyos:/// and stripe-redirect URLs in parseTinyOsUrl and normalizes in +native-intent', () => {
    expect(parseTinyOsUrl('tinyos:///')).toBeNull();
    expect(parseTinyOsUrl('tinyos://')).toBeNull();
    expect(parseTinyOsUrl('tinyos://stripe-redirect')).toBeNull();

    expect(parseTinyOsUrl('tinyos://join/sb7k2p')).toEqual({ kind: 'join', code: 'SB7K2P' });
    expect(
      parseTinyOsUrl('tinyos://reset-password#access_token=tok123&refresh_token=ref456&type=recovery')
    ).toEqual({
      kind: 'reset-password',
      tokenHash: 'tok123',
      authParams: {
        accessToken: 'tok123',
        refreshToken: 'ref456',
        code: undefined,
        tokenHash: undefined,
        type: 'recovery',
        error: undefined,
        errorCode: undefined,
        errorDescription: undefined,
      },
    });
    expect(parseTinyOsUrl('tinyos://reset-password?code=pkce-reset-code')).toEqual({
      kind: 'reset-password',
      authParams: {
        accessToken: undefined,
        refreshToken: undefined,
        code: 'pkce-reset-code',
        tokenHash: undefined,
        type: undefined,
        error: undefined,
        errorCode: undefined,
        errorDescription: undefined,
      },
    });
    expect(canonicalizeRoute('/reset-password#access_token=tok123')).toBe('/(auth)/reset-password');
    expect(canonicalizeRoute('/verify-email?code=abc')).toBe('/(auth)/verify-email');
    expect(parseTinyOsUrl('tinyos://calendar')).toEqual({
      kind: 'protected-route',
      route: '/calendar',
    });

    // +native-intent normalizes empty / legacy group URLs cleanly
    expect(redirectSystemPath({ path: '///', initial: true })).toBe('/(auth)/welcome');
    expect(redirectSystemPath({ path: '/--', initial: false })).toBe('/(auth)/welcome');

    seedTestSession('parent');
    expect(redirectSystemPath({ path: '///', initial: true })).toBe('/(parent)/today');
    expect(redirectSystemPath({ path: '/(parent)/calendar', initial: true })).toBe('/calendar');
    expect(redirectSystemPath({ path: '/(parent)/gallery', initial: false })).toBe('/gallery');
    expect(redirectSystemPath({ path: '/(parent)/billing', initial: true })).toBe('/billing');
    expect(redirectSystemPath({ path: '/(director)/billing', initial: true })).toBe('/(parent)/today');

    seedTestSession('director');
    expect(redirectSystemPath({ path: '/(director)/billing', initial: true })).toBe('/director-billing');
  });

  it('canonicalizes legacy sub-routes to stack routes with headers', () => {
    expect(canonicalizeRoute('/(parent)/calendar')).toBe('/calendar');
    expect(canonicalizeRoute('/(parent)/gallery')).toBe('/gallery');
    expect(canonicalizeRoute('/(parent)/billing')).toBe('/billing');
    expect(canonicalizeRoute('/(director)/attendance')).toBe('/attendance');
    expect(canonicalizeRoute('/(director)/billing')).toBe('/director-billing');
    expect(canonicalizeRoute('/(director)/messages')).toBe('/director-messages');
    expect(canonicalizeRoute('/(parent)')).toBe('/(parent)/today');
    expect(canonicalizeRoute('/(teacher)')).toBe('/(teacher)/room');
    expect(canonicalizeRoute('/(center)')).toBe('/(center)/pulse');
    expect(canonicalizeRoute('/(director)')).toBe('/(center)/pulse');
    expect(canonicalizeRoute('/(director)/pulse')).toBe('/(center)/pulse');
  });

  it('safeBack pops when history exists and otherwise replaces with the signed-in role home', () => {
    (router.canGoBack as jest.Mock).mockReturnValueOnce(true);
    safeBack();
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();

    jest.clearAllMocks();
    (router.canGoBack as jest.Mock).mockReturnValue(false);

    // Signed out falls back to welcome (never unmatched route)
    expect(resolveSafeHome()).toBe('/(auth)/welcome');
    safeBack();
    expect(router.replace).toHaveBeenCalledWith('/(auth)/welcome');

    // Signed in as Teacher falls back to teacher home
    seedTestSession('teacher');
    safeBack();
    expect(router.replace).toHaveBeenLastCalledWith('/(teacher)/room');

    // Signed in as Director falls back to center home
    seedTestSession('director');
    safeBack();
    expect(router.replace).toHaveBeenLastCalledWith('/(center)/pulse');
  });

  it('redirectSystemPath blocks cross-role deep links when already signed in', () => {
    seedTestSession('parent');
    expect(redirectSystemPath({ path: '/(teacher)/room', initial: false })).toBe('/(parent)/today');
    expect(redirectSystemPath({ path: '/(center)/pulse', initial: false })).toBe('/(parent)/today');
    expect(redirectSystemPath({ path: '/invites', initial: false })).toBe('/(parent)/today');

    seedTestSession('teacher');
    expect(redirectSystemPath({ path: '/billing', initial: false })).toBe('/(teacher)/room');
    expect(redirectSystemPath({ path: '/director-billing', initial: false })).toBe('/(teacher)/room');
    expect(redirectSystemPath({ path: '/kiosk', initial: false })).toBe('/kiosk');
  });

  it('navigatePostAuth dismisses auth stack and rejects cross-role pending deep links', () => {
    (router.canDismiss as jest.Mock).mockReturnValue(true);
    useAuthStore.getState().setPendingDeepLink('/(parent)/billing');

    navigatePostAuth('parent');
    expect(router.dismissAll).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith('/billing');

    // Teacher holding a director-only pending deep link is sent to teacher home instead
    jest.clearAllMocks();
    useAuthStore.getState().setPendingDeepLink('/director-billing');
    navigatePostAuth('teacher');
    expect(router.replace).toHaveBeenCalledWith('/(teacher)/room');
  });

  it('+not-found redirects to the active user role home or welcome', async () => {
    seedTestSession('parent');
    const { getByTestId } = await render(<NotFoundScreen />);
    expect(getByTestId('redirect-target').children.join('')).toBe('/(parent)/today');
  });
});
