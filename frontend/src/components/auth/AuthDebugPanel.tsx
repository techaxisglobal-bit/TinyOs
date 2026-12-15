import * as AppleAuthentication from 'expo-apple-authentication';
import { Bug } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { FontFamilies, Radii, useTheme } from '@/design-system';
import { getAuthRuntimeDiagnostics } from '@/lib/auth/envCheck';
import { useAuthStore } from '@/stores/authStore';

/**
 * Displays the raw error details (name, code, status, message) directly under the
 * friendly error text whenever auth diagnostics are enabled (`EXPO_PUBLIC_DEBUG_AUTH`
 * or the TestFlight-accessible in-app toggle).
 */
export function RawAuthErrorDetailsBox() {
  const { colors } = useTheme();
  const debugAuthEnabled = useAuthStore((s) => s.debugAuthEnabled);
  const lastRawAuthError = useAuthStore((s) => s.lastRawAuthError);

  if (!debugAuthEnabled || !lastRawAuthError) {
    return null;
  }

  return (
    <View
      testID="auth-raw-error-box"
      style={[
        styles.rawBox,
        {
          backgroundColor: colors.surfaceWarning,
          borderColor: colors.statusDanger,
        },
      ]}
    >
      <Text style={[styles.rawHeading, { color: colors.statusDanger }]}>
        Raw Error ({lastRawAuthError.source})
      </Text>
      <Text selectable style={[styles.rawLine, { color: colors.textPrimary }]}>
        name: {lastRawAuthError.name || '—'}
      </Text>
      <Text selectable style={[styles.rawLine, { color: colors.textPrimary }]}>
        code: {lastRawAuthError.code || '—'}
      </Text>
      <Text selectable style={[styles.rawLine, { color: colors.textPrimary }]}>
        status: {lastRawAuthError.status || '—'}
      </Text>
      <Text selectable style={[styles.rawLine, { color: colors.textPrimary }]}>
        message: {lastRawAuthError.message || '—'}
      </Text>
    </View>
  );
}

/**
 * Collapsible TestFlight-accessible runtime diagnostics showing built-in EXPO_PUBLIC_*
 * env presence and raw auth SDK errors when enabled.
 */
export function AuthDebugPanel() {
  const { colors } = useTheme();
  const debugAuthEnabled = useAuthStore((s) => s.debugAuthEnabled);
  const setDebugAuthEnabled = useAuthStore((s) => s.setDebugAuthEnabled);
  const [appleAvailable, setAppleAvailable] = useState<string>('checking');
  const diagnostics = getAuthRuntimeDiagnostics();

  useEffect(() => {
    if (!debugAuthEnabled || Platform.OS !== 'ios') return;
    let mounted = true;
    AppleAuthentication.isAvailableAsync()
      .then((ok) => {
        if (mounted) setAppleAvailable(ok ? 'true' : 'false');
      })
      .catch((err) => {
        if (mounted) setAppleAvailable(`error: ${String(err)}`);
      });
    return () => {
      mounted = false;
    };
  }, [debugAuthEnabled]);

  const appleStatusLabel = Platform.OS === 'ios' ? appleAvailable : `N/A (${Platform.OS})`;

  return (
    <View style={styles.container}>
      <Pressable
        testID="auth-diagnostics-toggle"
        accessibilityRole="switch"
        accessibilityState={{ checked: debugAuthEnabled }}
        onPress={() => setDebugAuthEnabled(!debugAuthEnabled)}
        style={[
          styles.toggleBtn,
          {
            backgroundColor: debugAuthEnabled ? colors.surfaceTintedLavender : colors.chipBg,
            borderColor: debugAuthEnabled ? colors.brandPrimary : colors.cardBorder,
          },
        ]}
      >
        <Bug size={14} color={debugAuthEnabled ? colors.brandPrimaryText : colors.textSecondary} />
        <Text
          style={[
            styles.toggleLabel,
            { color: debugAuthEnabled ? colors.brandPrimaryText : colors.textSecondary },
          ]}
        >
          Auth Diagnostics: {debugAuthEnabled ? 'On' : 'Off'}
        </Text>
      </Pressable>

      {debugAuthEnabled ? (
        <View
          testID="auth-diagnostics-panel"
          style={[
            styles.panel,
            {
              backgroundColor: colors.cardBg,
              borderColor: colors.cardBorder,
            },
          ]}
        >
          <Text style={[styles.panelTitle, { color: colors.textPrimary }]}>
            Built-In Runtime Config
          </Text>
          {diagnostics.vars.map((item) => (
            <View key={item.key} style={styles.varRow}>
              <Text style={[styles.varKey, { color: colors.textSecondary }]}>{item.key}</Text>
              <Text
                selectable
                style={[
                  styles.varVal,
                  { color: item.valid ? colors.statusSuccess : colors.statusDanger },
                ]}
              >
                {item.present ? (item.valid ? 'OK' : 'INVALID') : 'MISSING'} · {item.preview}
              </Text>
            </View>
          ))}
          <View style={styles.varRow}>
            <Text style={[styles.varKey, { color: colors.textSecondary }]}>googleIosUrlScheme</Text>
            <Text selectable style={[styles.varVal, { color: colors.textPrimary }]}>
              {diagnostics.googleIosUrlScheme}
            </Text>
          </View>
          <View style={styles.varRow}>
            <Text style={[styles.varKey, { color: colors.textSecondary }]}>
              Apple isAvailableAsync()
            </Text>
            <Text style={[styles.varVal, { color: colors.textPrimary }]}>{appleStatusLabel}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
    alignItems: 'center',
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  toggleLabel: {
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
  },
  panel: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  panelTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 13,
  },
  varRow: {
    gap: 2,
  },
  varKey: {
    fontFamily: FontFamilies.semibold,
    fontSize: 11,
  },
  varVal: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
  },
  rawBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 2,
  },
  rawHeading: {
    fontFamily: FontFamilies.bold,
    fontSize: 11,
  },
  rawLine: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
  },
});
