import { act, render } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import WelcomeScreen from '@/app/(auth)/welcome';
import SettingsModal from '@/app/settings';
import i18n from '@/lib/i18n';
import { useAuthStore } from '@/stores/authStore';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({}),
}));

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe('English-only UI (no language switcher)', () => {
  it('locks i18n strictly to English', () => {
    expect(i18n.language).toBe('en');
    expect(Object.keys(i18n.options.resources ?? {})).toEqual(['en']);
  });

  it('removes the Globe/ES language switcher from the Welcome header', async () => {
    const view = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <WelcomeScreen />
      </SafeAreaProvider>
    );

    expect(view.queryByLabelText('Switch language')).toBeNull();
    expect(view.queryByText('ES')).toBeNull();
    expect(view.queryByText('EN')).toBeNull();
    expect(view.getByText('TinyOs')).toBeTruthy();
    await view.unmount();
  });

  it('removes the Language / Idioma selector card from Settings', async () => {
    await act(async () => {
      useAuthStore.getState().signInDemoRole('parent');
    });

    const view = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <SettingsModal />
      </SafeAreaProvider>
    );

    expect(view.queryByText('Language / Idioma')).toBeNull();
    expect(view.queryByText('Español')).toBeNull();
    await view.unmount();
  });
});
