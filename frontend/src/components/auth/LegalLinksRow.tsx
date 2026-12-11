import Constants from 'expo-constants';
import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { FontFamilies, useTheme } from '@/design-system';

const DEFAULT_PRIVACY_URL = 'https://tinyos.example.com/privacy';
const DEFAULT_TERMS_URL = 'https://tinyos.example.com/terms';

export function getLegalUrls(): { privacyPolicyUrl: string; termsUrl: string } {
  const extraAuth = (
    Constants.expoConfig?.extra as
      | { auth?: { privacyPolicyUrl?: string; termsUrl?: string } }
      | undefined
  )?.auth;

  return {
    privacyPolicyUrl:
      process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL ??
      extraAuth?.privacyPolicyUrl ??
      DEFAULT_PRIVACY_URL,
    termsUrl: process.env.EXPO_PUBLIC_TERMS_URL ?? extraAuth?.termsUrl ?? DEFAULT_TERMS_URL,
  };
}

export function LegalLinksRow({ centered = false }: { centered?: boolean }) {
  const { colors } = useTheme();
  const { privacyPolicyUrl, termsUrl } = getLegalUrls();

  const openUrl = (url: string) => {
    Linking.openURL(url).catch(() => {});
  };

  return (
    <View style={[styles.row, centered && styles.centered]}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Privacy Policy"
        testID="legal-privacy-link"
        onPress={() => openUrl(privacyPolicyUrl)}
        style={styles.linkHit}
      >
        <Text style={[styles.linkText, { color: colors.brandPrimaryText }]}>Privacy Policy</Text>
      </Pressable>
      <Text style={[styles.dot, { color: colors.textMuted }]}>•</Text>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Terms of Service"
        testID="legal-terms-link"
        onPress={() => openUrl(termsUrl)}
        style={styles.linkHit}
      >
        <Text style={[styles.linkText, { color: colors.brandPrimaryText }]}>Terms of Service</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  centered: {
    justifyContent: 'center',
  },
  linkHit: {
    minHeight: 36,
    justifyContent: 'center',
    paddingVertical: 4,
  },
  linkText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 13,
    textDecorationLine: 'underline',
  },
  dot: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
});
