process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ??= 'test-google-web-client-id.apps.googleusercontent.com';
process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ??= 'test-google-ios-client-id.apps.googleusercontent.com';

import 'react-native-gesture-handler/jestSetup';

import '@/lib/i18n';
import { queryClient } from '@/lib/queryClient';

afterEach(() => {
  queryClient.clear();
});

jest.mock('react-native-worklets', () => ({
  createSerializable: (v: unknown) => v,
  makeShareableCloneRecursive: (v: unknown) => v,
  isWorkletRuntime: () => false,
  runOnJS: (fn: Function) => fn,
  runOnUI: (fn: Function) => fn,
  scheduleOnRN: (fn: Function, ...args: unknown[]) => fn(...args),
  scheduleOnUI: (fn: Function, ...args: unknown[]) => fn(...args),
}));

jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View, Text } = require('react-native');
  const Animated = {
    View,
    Text,
    createAnimatedComponent: (C: React.ComponentType<any>) => C,
  };
  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    useSharedValue: (init: unknown) => ({
      value: init,
      get: () => init,
      set: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      modify: jest.fn(),
    }),
    isSharedValue: (v: unknown) => Boolean(v && typeof v === 'object' && 'value' in v),
    useAnimatedRef: () => ({ current: null }),
    measure: () => ({ x: 0, y: 0, width: 100, height: 48, pageX: 0, pageY: 0 }),
    interpolate: (_v: number, _i: number[], out: number[]) => out[0] ?? 0,
    ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
    useDerivedValue: (fn: () => unknown) => ({
      value: fn(),
      get: fn,
      set: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      modify: jest.fn(),
    }),
    useAnimatedStyle: (fn: () => Record<string, unknown>) => fn(),
    useAnimatedProps: (fn: () => Record<string, unknown>) => fn(),
    Easing: {
      out: (fn?: unknown) => fn ?? ((x: number) => x),
      inOut: (fn?: unknown) => fn ?? ((x: number) => x),
      cubic: (x: number) => x,
      quad: (x: number) => x,
      ease: (x: number) => x,
    },
    withSpring: (v: unknown) => v,
    withTiming: (v: unknown) => v,
    withRepeat: (v: unknown) => v,
    withSequence: (...args: unknown[]) => args[0],
    withDelay: (_d: number, v: unknown) => v,
    cancelAnimation: jest.fn(),
    runOnJS: (fn: Function) => fn,
    FadeInDown: { delay: () => ({ springify: () => ({ damping: () => ({ stiffness: () => undefined }) }) }) },
    FadeOut: { duration: () => undefined },
    SlideInUp: { duration: () => undefined },
    SlideInDown: { springify: () => ({ damping: () => ({ stiffness: () => ({ mass: () => undefined }) }) }) },
    ZoomIn: { springify: () => ({ damping: () => undefined }) },
  };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn().mockResolvedValue(undefined),
  notificationAsync: jest.fn().mockResolvedValue(undefined),
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('expo-blur', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    BlurView: ({ children, ...props }: any) => React.createElement(View, props, children),
  };
});

jest.mock('expo-linear-gradient', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    LinearGradient: ({ children, ...props }: any) => React.createElement(View, props, children),
  };
});

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }],
  getCalendars: () => [{ timeZone: 'America/Chicago' }],
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: {
    SHA256: 'SHA-256',
  },
  randomUUID: jest.fn(() => '00000000-0000-4000-8000-000000000001'),
  digestStringAsync: jest.fn(async (_alg: string, input: string) => `sha256-${input}`),
}));

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn().mockResolvedValue(true),
    signIn: jest.fn().mockResolvedValue({
      type: 'success',
      data: {
        idToken: 'mock-google-id-token',
        user: {
          id: 'google-user-1',
          name: 'Google Parent',
          email: 'parent@gmail.com',
        },
      },
    }),
    signOut: jest.fn().mockResolvedValue(undefined),
  },
  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
    IN_PROGRESS: 'IN_PROGRESS',
    PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
  },
  isCancelledResponse: (r: { type?: string } | null | undefined) => r?.type === 'cancelled',
  isSuccessResponse: (r: { type?: string } | null | undefined) => r?.type === 'success',
  isErrorWithCode: (e: unknown) => Boolean(e && typeof e === 'object' && 'code' in e),
}));

jest.mock('expo-apple-authentication', () => {
  const React = require('react');
  const { Pressable, Text } = require('react-native');
  return {
    AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
    AppleAuthenticationButtonType: { CONTINUE: 0 },
    AppleAuthenticationButtonStyle: { BLACK: 0, WHITE: 1 },
    isAvailableAsync: jest.fn().mockResolvedValue(true),
    AppleAuthenticationButton: ({ onPress, style, testID }: any) =>
      React.createElement(
        Pressable,
        { testID: testID ?? 'oauth-apple-btn', onPress, style },
        React.createElement(Text, null, 'Continue with Apple')
      ),
    signInAsync: jest.fn().mockResolvedValue({
      identityToken: 'mock-apple-token',
      authorizationCode: 'mock-apple-auth-code',
      fullName: { givenName: 'Apple', familyName: 'Parent' },
      email: 'apple@privaterelay.appleid.com',
    }),
  };
});

jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: jest.fn().mockResolvedValue({ type: 'dismiss' }),
}));

jest.mock('expo-linking', () => ({
  createURL: (path: string) => `tinyos://${path.replace(/^\//, '')}`,
  useURL: () => null,
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: { extra: { eas: { projectId: 'demo-eas-project-id' } } },
  },
}));

jest.mock('expo-device', () => ({
  isDevice: false,
}));

jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
  AndroidImportance: { MAX: 5 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn().mockResolvedValue(undefined),
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  getExpoPushTokenAsync: jest.fn().mockResolvedValue({ data: 'ExponentPushToken[mock]' }),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('mock-notif-id'),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));

jest.mock('react-native-mmkv', () => {
  const store = new Map<string, string>();
  return {
    createMMKV: () => ({
      getString: (k: string) => store.get(k),
      set: (k: string, v: string | number | boolean) => store.set(k, String(v)),
      remove: (k: string) => store.delete(k),
      clearAll: () => store.clear(),
    }),
  };
});

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
  fetch: jest.fn().mockResolvedValue({ isConnected: true, isInternetReachable: true }),
}));

jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Mock = ({ children, ...props }: any) => React.createElement(View, props, children);
  return {
    Canvas: Mock,
    Fill: Mock,
    Shader: Mock,
    Circle: Mock,
    Path: Mock,
    Group: Mock,
    RoundedRect: Mock,
    BackdropFilter: Mock,
    Blur: Mock,
    LinearGradient: Mock,
    RadialGradient: Mock,
    vec: (x: number, y: number) => ({ x, y }),
    Skia: {
      RuntimeEffect: { Make: () => null },
      Path: {
        Make: () => ({ moveTo: jest.fn(), lineTo: jest.fn(), close: jest.fn() }),
        Circle: () => ({}),
      },
    },
  };
});

jest.mock('lottie-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  return ({ children, ...props }: any) => React.createElement(View, props, children);
});

jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === '__esModule') return true;
        return (props: any) => React.createElement(View, props);
      },
    }
  );
});

