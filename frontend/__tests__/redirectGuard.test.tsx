import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

let mockSegments: string[] = [];
let mockPathname = '/';

const mockReplace = jest.fn((target: string | { pathname: string }) => {
  const next = typeof target === 'string' ? target : target.pathname;
  const parts = next.split('/').filter(Boolean);
  const stripped = parts.filter((p) => !(p.startsWith('(') && p.endsWith(')')));
  mockSegments = parts;
  mockPathname = `/${stripped.join('/')}` || '/';
});
const mockPush = jest.fn();
const mockDismissAll = jest.fn();
const mockCanDismiss = jest.fn(() => false);

jest.mock('expo-router', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    router: {
      replace: (...args: [string | { pathname: string }]) => mockReplace(...args),
      push: (...args: unknown[]) => mockPush(...args),
      dismissAll: () => mockDismissAll(),
      canDismiss: () => mockCanDismiss(),
      back: jest.fn(),
    },
    Stack: Object.assign(({ children }: { children?: React.ReactNode }) => ReactActual.createElement(View, null, children), {
      Screen: () => null,
    }),
    ThemeProvider: ({ children }: { children?: React.ReactNode }) => ReactActual.createElement(View, null, children),
    useSegments: () => mockSegments,
    usePathname: () => mockPathname,
  };
});

jest.mock('@expo-google-fonts/bricolage-grotesque', () => ({
  BricolageGrotesque_600SemiBold: 'BricolageSemiBold',
  BricolageGrotesque_700Bold: 'BricolageBold',
  BricolageGrotesque_800ExtraBold: 'BricolageExtraBold',
  useFonts: () => [true, null],
}));

jest.mock('@expo-google-fonts/nunito', () => ({
  Nunito_400Regular: 'NunitoRegular',
  Nunito_500Medium: 'NunitoMedium',
  Nunito_600SemiBold: 'NunitoSemiBold',
  Nunito_700Bold: 'NunitoBold',
  useFonts: () => [true, null],
}));

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn().mockResolvedValue(true),
  hideAsync: jest.fn().mockResolvedValue(true),
}));

import { AuthRouteAndLinkGuard } from '@/app/_layout';
import { authService } from '@/lib/auth/authService';
import type { AppUser, Membership, UserRole } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function makeUser(role: UserRole): AppUser {
  return {
    id: `user-${role}`,
    organizationId: 'org-1',
    email: `${role}@tinyos.app`,
    fullName: `${role} Tester`,
    role,
    assignedClassroomIds: role === 'teacher' ? ['room-1'] : [],
    childIds: role === 'parent' ? ['child-1'] : [],
    locale: 'en',
    authProvider: 'email',
    authProviders: ['email'],
    biometricEnabled: false,
    autoLockMinutes: 5,
    consentSignedAt: '2026-12-10T00:00:00Z',
    notificationPreferences: { push: true, email: true, sms: false, emergencyBypass: true },
  };
}

function makeMembership(role: UserRole): Membership {
  return {
    id: `mem-${role}`,
    organizationId: 'org-1',
    organizationName: 'Sunshine Center',
    role,
    isOwner: role === 'director',
    classroomIds: role === 'teacher' ? ['room-1'] : [],
    childIds: role === 'parent' ? ['child-1'] : [],
    status: 'active',
  };
}

async function renderGuard() {
  return render(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <AuthRouteAndLinkGuard />
    </SafeAreaProvider>
  );
}

async function navigateAndRerender(
  view: Awaited<ReturnType<typeof renderGuard>>,
  segments: string[]
) {
  const stripped = segments.filter((p) => !(p.startsWith('(') && p.endsWith(')')));
  mockSegments = segments;
  mockPathname = `/${stripped.join('/')}` || '/';
  await view.rerender(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <AuthRouteAndLinkGuard />
    </SafeAreaProvider>
  );
}

function resetStores() {
  mockSegments = [];
  mockPathname = '/';
  jest.clearAllMocks();

  useAppStore.getState().resetSessionData();
  useAuthStore.setState({
    session: null,
    initialized: true,
    loading: false,
    profileLoading: false,
    profileError: null,
    rawRole: null,
    isSigningOut: false,
    status: 'unauthenticated',
    signOutReason: null,
    debugAuthEnabled: false,
    pendingDeepLink: null,
    pendingVerificationEmail: null,
    pendingRecoveryEmail: null,
    pendingRegistration: null,
    pendingWizard: null,
    mfaFactorId: null,
    pendingUser: null,
    linkedProviders: [],
    memberships: [],
    activeMembership: null,
    invites: [],
  });
}

describe('Single Root Auth Guard: zero redirect loops across tabs, cards, roles, and errors', () => {
  beforeEach(() => {
    resetStores();
  });

  it('redirects cold boot unauthenticated users once from root to welcome and allows auth screens freely', async () => {
    const view = await renderGuard();

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenCalledWith('/(auth)/welcome');
    });

    mockReplace.mockClear();
    await navigateAndRerender(view, ['(auth)', 'sign-in']);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('routes parent login once to /(parent)/today, permits all parent tabs and cards with stripped pathnames, and rejects cross-role groups once', async () => {
    mockSegments = ['(auth)', 'sign-in'];
    mockPathname = '/sign-in';
    useAuthStore.setState({ debugAuthEnabled: true });
    const view = await renderGuard();

    const user = makeUser('parent');
    await act(async () => {
      useAppStore.setState({ currentUser: user });
      useAuthStore.setState({
        session: { access_token: 'tok-p', user: { id: user.id } } as never,
        status: 'authenticated',
        rawRole: 'parent',
        memberships: [makeMembership('parent')],
        activeMembership: makeMembership('parent'),
      });
    });

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenLastCalledWith('/(parent)/today');
    });

    mockReplace.mockClear();
    await navigateAndRerender(view, ['(parent)', 'today']);
    expect(mockReplace).not.toHaveBeenCalled();

    // Tap every tab in (parent) where usePathname() returns stripped paths (/activities, /progress, /messages, /family)
    for (const tab of ['activities', 'progress', 'messages', 'family']) {
      await navigateAndRerender(view, ['(parent)', tab]);
      expect(mockReplace).not.toHaveBeenCalled();
    }

    // Open pushed child card and billing card
    for (const segs of [['child', 'c-1'], ['billing'], ['settings']]) {
      await navigateAndRerender(view, segs);
      expect(mockReplace).not.toHaveBeenCalled();
    }

    // Attempt unauthorized route (/invites) and cross-role group (/(teacher)/room) -> each redirects ONCE to /(parent)/today
    await navigateAndRerender(view, ['invites']);
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenLastCalledWith('/(parent)/today');
    });

    mockReplace.mockClear();
    await navigateAndRerender(view, ['(teacher)', 'room']);
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenLastCalledWith('/(parent)/today');
    });
  });

  it('allows all tabs and permitted routes for teacher and director without loops, and ignores TOKEN_REFRESHED session updates', async () => {
    const view = await renderGuard();

    const teacher = makeUser('teacher');
    await act(async () => {
      useAppStore.setState({ currentUser: teacher });
      useAuthStore.setState({
        session: { access_token: 'tok-t1', user: { id: teacher.id } } as never,
        status: 'authenticated',
        rawRole: 'teacher',
        memberships: [makeMembership('teacher')],
        activeMembership: makeMembership('teacher'),
      });
    });

    await waitFor(() => expect(mockReplace).toHaveBeenLastCalledWith('/(teacher)/room'));
    mockReplace.mockClear();

    for (const segs of [
      ['(teacher)', 'room'],
      ['(teacher)', 'log'],
      ['(teacher)', 'schedule'],
      ['(teacher)', 'messages'],
      ['(teacher)', 'more'],
      ['kiosk'],
      ['child', 'c-2'],
    ]) {
      await navigateAndRerender(view, segs);
      expect(mockReplace).not.toHaveBeenCalled();
    }

    // Center-only /attendance is rejected once for teacher -> /(teacher)/room
    await navigateAndRerender(view, ['attendance']);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(teacher)/room'));
    mockReplace.mockClear();
    await navigateAndRerender(view, ['(teacher)', 'room']);
    expect(mockReplace).not.toHaveBeenCalled();

    // Simulate TOKEN_REFRESHED changing session reference -> zero redirect
    await act(async () => {
      useAuthStore.getState().setSession({ access_token: 'tok-t2', user: { id: teacher.id } } as never);
    });
    expect(mockReplace).not.toHaveBeenCalled();

    const director = makeUser('director');
    await act(async () => {
      useAppStore.setState({ currentUser: director });
      useAuthStore.setState({
        session: { access_token: 'tok-d', user: { id: director.id } } as never,
        status: 'authenticated',
        rawRole: 'director',
        memberships: [makeMembership('director')],
        activeMembership: makeMembership('director'),
      });
    });

    await waitFor(() => expect(mockReplace).toHaveBeenLastCalledWith('/(center)/pulse'));
    mockReplace.mockClear();

    for (const segs of [
      ['(center)', 'pulse'],
      ['(center)', 'users'],
      ['(center)', 'classes'],
      ['(center)', 'analytics'],
      ['(center)', 'more'],
      ['attendance'],
      ['invites'],
      ['director-billing'],
    ]) {
      await navigateAndRerender(view, segs);
      expect(mockReplace).not.toHaveBeenCalled();
    }
  });

  it('shows ProfileErrorScreen with Retry and Sign out buttons and never loops when role/profile fails', async () => {
    mockSegments = ['(parent)', 'today'];
    mockPathname = '/today';
    useAuthStore.setState({
      session: { access_token: 'tok-err', user: { id: 'u-err' } } as never,
      status: 'profile_error',
      profileError: 'Unknown profile role "super_admin".',
      rawRole: 'super_admin',
    });

    const retrySpy = jest.fn().mockResolvedValue(undefined);
    const signOutSpy = jest.spyOn(authService, 'signOut').mockResolvedValue(undefined);
    useAuthStore.setState({ retryProfileLoad: retrySpy });

    await renderGuard();

    expect(screen.getByTestId('profile-error-screen')).toBeTruthy();
    expect(screen.getByText('Unknown profile role "super_admin".')).toBeTruthy();
    expect(screen.getByText('Raw role value: "super_admin"')).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('profile-error-retry'));
    expect(retrySpy).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByTestId('profile-error-signout'));
    await waitFor(() => {
      expect(signOutSpy).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenCalledWith('/(auth)/signed-out');
    });
  });

  it('triggers the >5 redirects in 2s circuit breaker if external navigation repeatedly bounces back', async () => {
    const view = await renderGuard();

    const user = makeUser('parent');
    await act(async () => {
      useAppStore.setState({ currentUser: user });
      useAuthStore.setState({
        session: { access_token: 'tok-loop', user: { id: user.id } } as never,
        status: 'authenticated',
        rawRole: 'parent',
        memberships: [makeMembership('parent')],
        activeMembership: makeMembership('parent'),
      });
    });

    // External broken navigation keeps forcing parent back onto /(teacher)/room 6 times
    for (let i = 0; i < 6; i++) {
      await navigateAndRerender(view, ['(teacher)', i % 2 === 0 ? 'room' : 'log']);
    }

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledTimes(5);
    });

    // Further navigation attempts do not issue more redirects while halted
    await navigateAndRerender(view, ['(teacher)', 'more']);
    expect(mockReplace).toHaveBeenCalledTimes(5);
  });
});
