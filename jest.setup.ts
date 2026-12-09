import 'react-native-gesture-handler/jestSetup';

jest.mock('react-native-worklets', () => ({
  createSerializable: (v: unknown) => v,
  makeShareableCloneRecursive: (v: unknown) => v,
  runOnJS: (fn: Function) => fn,
  runOnUI: (fn: Function) => fn,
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
    }),
    useDerivedValue: (fn: () => unknown) => ({ value: fn(), get: fn }),
    useAnimatedStyle: (fn: () => Record<string, unknown>) => fn(),
    withSpring: (v: unknown) => v,
    withTiming: (v: unknown) => v,
    withRepeat: (v: unknown) => v,
    withSequence: (...args: unknown[]) => args[0],
    withDelay: (_d: number, v: unknown) => v,
    cancelAnimation: jest.fn(),
    runOnJS: (fn: Function) => fn,
    FadeInDown: { delay: () => ({ springify: () => ({ damping: () => ({ stiffness: () => undefined }) }) }) },
    SlideInDown: { springify: () => ({ damping: () => ({ stiffness: () => undefined }) }) },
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

jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  AppleAuthenticationButtonType: { CONTINUE: 0 },
  AppleAuthenticationButtonStyle: { BLACK: 0 },
  AppleAuthenticationButton: () => null,
  signInAsync: jest.fn().mockResolvedValue({ identityToken: 'mock-apple-token' }),
}));

jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: jest.fn().mockResolvedValue({ type: 'dismiss' }),
}));

jest.mock('expo-linking', () => ({
  createURL: (path: string) => `tinyos://${path.replace(/^\//, '')}`,
  useURL: () => null,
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

