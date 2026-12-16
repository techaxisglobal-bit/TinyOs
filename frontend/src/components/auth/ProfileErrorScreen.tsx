import { AlertCircle } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GlassButton } from '@/design-system/components/GlassButton';
import { useTheme } from '@/design-system/theme/useTheme';
import { formatRawRole } from '@/lib/auth/roles';

export interface ProfileErrorScreenProps {
  reason: string | null;
  rawRole: string | null;
  loading?: boolean;
  onRetry: () => void;
  onSignOut: () => void;
}

export function ProfileErrorScreen({
  reason,
  rawRole,
  loading = false,
  onRetry,
  onSignOut,
}: ProfileErrorScreenProps) {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.bgElevated,
              borderColor: colors.borderSubtle,
            },
          ]}
          testID="profile-error-screen"
        >
          <View style={[styles.iconBadge, { backgroundColor: colors.chipBg }]}>
            <AlertCircle size={28} color={colors.statusDanger} />
          </View>

          <Text style={[styles.title, { color: colors.textPrimary }]}>
            Could not verify your profile
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Your session is active, but TinyOs could not resolve a valid center profile or role
            assignment. Navigation is paused so your screen will not loop.
          </Text>

          <View
            style={[
              styles.detailBox,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.detailLabel, { color: colors.textMuted }]}>DIAGNOSTIC DETAIL</Text>
            <Text style={[styles.detailValue, { color: colors.textPrimary }]} selectable>
              {reason || 'Missing or unreadable profile row in Supabase.'}
            </Text>
            {rawRole !== null ? (
              <Text style={[styles.rawRoleText, { color: colors.textSecondary }]} selectable>
                Raw role value: {formatRawRole(rawRole)}
              </Text>
            ) : null}
          </View>

          <View style={styles.actions}>
            <GlassButton
              label={loading ? 'Retrying...' : 'Retry'}
              onPress={onRetry}
              loading={loading}
              variant="primary"
              testID="profile-error-retry"
            />
            <GlassButton
              label="Sign out"
              onPress={onSignOut}
              disabled={loading}
              variant="danger"
              testID="profile-error-signout"
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    borderRadius: 28,
    borderWidth: 1,
    padding: 24,
    gap: 16,
  },
  iconBadge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 28,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  detailBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  detailLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  detailValue: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  rawRoleText: {
    fontSize: 13,
    fontFamily: 'monospace',
  },
  actions: {
    gap: 12,
    marginTop: 4,
  },
});
