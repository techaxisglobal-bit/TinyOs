import type { ConfigContext, ExpoConfig } from 'expo/config';

const DEFAULT_GOOGLE_IOS_URL_SCHEME = 'com.googleusercontent.apps.placeholder-tinyos-ios';

function resolveGoogleIosUrlScheme(): string {
  const fromEnv = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME?.trim();
  if (fromEnv && fromEnv.startsWith('com.googleusercontent.apps.')) {
    return fromEnv;
  }
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  if (iosClientId?.endsWith('.apps.googleusercontent.com')) {
    const prefix = iosClientId.replace(/\.apps\.googleusercontent\.com$/, '');
    if (prefix) {
      return `com.googleusercontent.apps.${prefix}`;
    }
  }
  return DEFAULT_GOOGLE_IOS_URL_SCHEME;
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const googleIosUrlScheme = resolveGoogleIosUrlScheme();
  const basePlugins = config.plugins ?? [];
  const filteredPlugins = basePlugins.filter((entry) => {
    const pluginName = Array.isArray(entry) ? entry[0] : entry;
    return pluginName !== '@react-native-google-signin/google-signin';
  });

  return {
    ...config,
    name: config.name ?? 'TinyOs',
    slug: config.slug ?? 'tinyos',
    ios: {
      ...config.ios,
      usesAppleSignIn: true,
    },
    plugins: [
      ...filteredPlugins,
      [
        '@react-native-google-signin/google-signin',
        {
          iosUrlScheme: googleIosUrlScheme,
          iosDependencyManager: 'cocoapods',
        },
      ],
    ],
    extra: {
      ...config.extra,
      auth: {
        googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
        googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '',
        googleIosUrlScheme,
        privacyPolicyUrl:
          process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL ?? 'https://tinyos.example.com/privacy',
        termsUrl: process.env.EXPO_PUBLIC_TERMS_URL ?? 'https://tinyos.example.com/terms',
      },
    },
  };
};
