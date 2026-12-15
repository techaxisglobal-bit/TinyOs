import { router } from 'expo-router';
import { Baby, Building2, ChevronRight, KeyRound, ShieldCheck, Users } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { AuthDebugPanel, RawAuthErrorDetailsBox } from '@/components/auth/AuthDebugPanel';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { LegalLinksRow } from '@/components/auth/LegalLinksRow';
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons';
import {
  FontFamilies,
  GlassButton,
  GlassCard,
  Radii,
  TinyOsLogoMark,
  useTheme,
} from '@/design-system';
import { haptics } from '@/lib/haptics';

interface RoleOption {
  key: 'parent' | 'teacher' | 'director';
  title: string;
  desc: string;
  route: '/(auth)/sign-up' | '/(auth)/invite' | '/(auth)/admin-signup';
  accent: 'pink' | 'lavender' | 'violet';
  icon: React.ReactNode;
}

export default function WelcomeScreen() {
  const { t } = useTranslation();
  const { colors, reduceMotion } = useTheme();
  const [oauthError, setOauthError] = useState<string | null>(null);

  const roleCards: RoleOption[] = [
    {
      key: 'parent',
      title: t('authFlow.parentTitle'),
      desc: 'Create a family account or join your child’s center.',
      route: '/(auth)/sign-up',
      accent: 'pink',
      icon: <Baby size={22} color={colors.brandPinkText} />,
    },
    {
      key: 'teacher',
      title: t('authFlow.teacherTitle'),
      desc: 'Join your center with an invite code from your director.',
      route: '/(auth)/invite',
      accent: 'lavender',
      icon: <Users size={22} color={colors.brandPrimaryText} />,
    },
    {
      key: 'director',
      title: t('authFlow.runCenterTitle'),
      desc: t('authFlow.runCenterDesc'),
      route: '/(auth)/admin-signup',
      accent: 'violet',
      icon: <Building2 size={22} color={colors.brandPrimaryText} />,
    },
  ];

  return (
    <AuthScaffold showBack={false} title={t('auth.welcomeTitle')} subtitle={t('auth.welcomeSubtitle')}>
      <GlassCard elevated style={styles.heroCard}>
        <View style={styles.brandRow}>
          <TinyOsLogoMark size={52} />
          <View style={styles.brandTextCol}>
            <Text style={[styles.brandName, { color: colors.textPrimary }]}>TinyOs</Text>
            <View style={styles.badgeRow}>
              <ShieldCheck size={14} color={colors.brandPrimaryText} />
              <Text style={[styles.badgeText, { color: colors.brandPrimaryText }]}>
                Private Early Learning Platform
              </Text>
            </View>
          </View>
        </View>

        <GlassButton
          testID="welcome-signin-btn"
          label="Log In"
          onPress={() => router.push('/(auth)/sign-in')}
        />
        <GlassButton
          testID="welcome-signup-btn"
          label="Create Account"
          variant="secondary"
          onPress={() => router.push('/(auth)/sign-up')}
        />

        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: colors.cardBorder }]} />
          <Text style={[styles.dividerText, { color: colors.textMuted }]}>or</Text>
          <View style={[styles.dividerLine, { backgroundColor: colors.cardBorder }]} />
        </View>

        <SocialAuthButtons onError={setOauthError} />

        {oauthError ? (
          <View style={styles.errorWrap}>
            <Text style={[styles.errorText, { color: colors.statusDanger }]}>{oauthError}</Text>
            <RawAuthErrorDetailsBox />
          </View>
        ) : null}
      </GlassCard>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Get started by role</Text>
      </View>

      <View style={styles.roleStack}>
        {roleCards.map((item, idx) => (
          <Animated.View
            key={item.key}
            entering={
              reduceMotion ? undefined : FadeInDown.delay(idx * 50).springify().damping(18).stiffness(180)
            }
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.title}
              testID={`welcome-role-${item.key}`}
              onPress={() => {
                haptics.light();
                if (item.key === 'teacher') {
                  router.push({ pathname: '/(auth)/invite', params: { hint: 'teacher' } });
                } else {
                  router.push(item.route);
                }
              }}
            >
              <GlassCard elevated style={styles.roleCard}>
                <View style={styles.roleRow}>
                  <View
                    style={[
                      styles.iconCircle,
                      {
                        backgroundColor:
                          item.accent === 'pink'
                            ? colors.surfaceTintedBlush
                            : item.accent === 'lavender'
                              ? colors.surfaceTintedLavender
                              : colors.surfaceTintedLavender,
                      },
                    ]}
                  >
                    {item.icon}
                  </View>
                  <View style={styles.roleInfo}>
                    <Text style={[styles.roleTitle, { color: colors.textPrimary }]}>{item.title}</Text>
                    <Text style={[styles.roleDesc, { color: colors.textSecondary }]}>{item.desc}</Text>
                  </View>
                  <ChevronRight size={20} color={colors.textMuted} />
                </View>
              </GlassCard>
            </Pressable>
          </Animated.View>
        ))}
      </View>

      <GlassButton
        testID="welcome-invite-btn"
        label={t('auth.redeemInvite')}
        variant="glass"
        icon={<KeyRound size={16} color={colors.textPrimary} />}
        onPress={() => router.push('/(auth)/invite')}
      />

      <LegalLinksRow centered />

      <AuthDebugPanel />
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    gap: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 4,
  },
  brandTextCol: {
    flex: 1,
    gap: 2,
  },
  brandName: {
    fontFamily: FontFamilies.extrabold,
    fontSize: 22,
    letterSpacing: -0.3,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badgeText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  dividerText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
  },
  errorText: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    textAlign: 'center',
  },
  errorWrap: {
    gap: 8,
  },
  sectionHeader: {
    paddingHorizontal: 4,
  },
  sectionTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 13,
  },
  roleStack: {
    gap: 10,
  },
  roleCard: {
    borderRadius: Radii.cardLarge,
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleInfo: {
    flex: 1,
    gap: 3,
  },
  roleTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 16,
  },
  roleDesc: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 19,
  },
});
