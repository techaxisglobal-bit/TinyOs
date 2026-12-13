import { render, waitFor } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import React from 'react';

jest.mock('@expo-google-fonts/nunito', () => ({
  Nunito_400Regular: 'Nunito_400Regular',
  Nunito_500Medium: 'Nunito_500Medium',
  Nunito_600SemiBold: 'Nunito_600SemiBold',
  Nunito_700Bold: 'Nunito_700Bold',
  Nunito_800ExtraBold: 'Nunito_800ExtraBold',
  useFonts: () => [true, null],
}));

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn().mockResolvedValue(true),
  hideAsync: jest.fn().mockResolvedValue(true),
}));

jest.mock('expo-system-ui', () => ({
  setBackgroundColorAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  return {
    ...actual,
    initialWindowMetrics: {
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 47, left: 0, right: 0, bottom: 34 },
    },
  };
});

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
}));

jest.mock('expo-router', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  const StackComp = ({ children }: { children?: React.ReactNode }) =>
    ReactActual.createElement(View, { testID: 'mock-root-stack' }, children);
  StackComp.Screen = () => null;
  return {
    router: {
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => false),
      canDismiss: jest.fn(() => false),
      dismissAll: jest.fn(),
    },
    Stack: StackComp,
    ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
    usePathname: () => '/(auth)/welcome',
    useSegments: () => ['(auth)', 'welcome'],
  };
});

import RootLayout from '@/app/_layout';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

describe('RootLayout cold-start boot', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAppStore.getState().resetSessionData();
    useAuthStore.setState({
      initialized: false,
      loading: false,
      session: null,
      status: 'unauthenticated',
      memberships: [],
      activeMembership: null,
    });
  });

  it('mounts AuthProvider before authInitialized gate so bootstrapSession resolves and hides native splash', async () => {
    jest.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: null },
      error: null,
    });

    const view = await render(<RootLayout />);

    await waitFor(() => {
      expect(useAuthStore.getState().initialized).toBe(true);
      expect(SplashScreen.hideAsync).toHaveBeenCalled();
      expect(view.getByTestId('mock-root-stack')).toBeTruthy();
    });

    await view.unmount();
  });
});
