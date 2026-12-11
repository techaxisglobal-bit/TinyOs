import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowRight, Baby, Building2, Globe, Sparkles, Users } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CloudBadge,
  CloudSceneIllustration,
  FontFamilies,
  GlassButton,
  GlassCard,
  Radii,
  TinyOsLogoMark,
  useTheme,
} from '@/design-system';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { haptics } from '@/lib/haptics';
import i18n from '@/lib/i18n';
import type { UserRole } from '@/lib/types/domain';
import { useAuthStore } from '@/stores/authStore';

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { colors, isDark, reduceMotion } = useTheme();
  const signInDemoRole = useAuthStore((s) => s.signInDemoRole);
  const currentLang = i18n.language === 'es' ? 'es' : 'en';

  const logoScale = useSharedValue(reduceMotion ? 1 : 0.88);
  const floatY = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    logoScale.set(withSpring(1, { damping: 14, stiffness: 180 }));
    floatY.set(
      withRepeat(
        withSequence(
          withTiming(-5, { duration: 2200 }),
          withTiming(0, { duration: 2200 })
        ),
        -1,
        true
      )
    );
  }, [floatY, logoScale, reduceMotion]);

  const animatedLogoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.value }, { translateY: floatY.value }],
  }));

  const handleDemo = (role: UserRole) => {
    haptics.success();
    signInDemoRole(role);
    navigatePostAuth(role);
  };

  const toggleLang = () => {
    haptics.selection();
    i18n.changeLanguage(currentLang === 'en' ? 'es' : 'en');
  };

  return (
    <View
      style={[
        styles.flex,
        {
          paddingTop: Math.max(0, insets.top),
          backgroundColor: isDark ? colors.background : 'transparent',
        },
      ]}
    >
      <StatusBar style="auto" />
      <ScrollView
        style={isDark ? { backgroundColor: colors.background } : undefined}
        keyboardShouldPersistTaps="handled"
        bounces={Platform.OS === 'ios'}
        overScrollMode="auto"
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 16) + 28,
            paddingLeft: Math.max(20, insets.left + 12),
            paddingRight: Math.max(20, insets.right + 12),
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
      <View style={styles.innerColumn}>
        <View style={styles.topRow}>
          <Animated.View style={[styles.brandBadge, animatedLogoStyle]}>
            <TinyOsLogoMark size={38} />
            <Text style={[styles.brandText, { color: colors.textPrimary }]}>TinyOs</Text>
          </Animated.View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Switch language"
            onPress={toggleLang}
            style={[
              styles.langPill,
              { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
            ]}
          >
            <Globe size={15} color={colors.brandPrimaryText} strokeWidth={2} />
            <Text style={[styles.langLabel, { color: colors.textPrimary }]}>
              {currentLang === 'en' ? 'ES' : 'EN'}
            </Text>
          </Pressable>
        </View>

        <GlassCard elevated radius={Radii.cardLarge} style={styles.heroCard}>
          <View style={styles.heroTop}>
            <CloudBadge label="Lavender Cloud Platform" tone="blush" dot />
            <Animated.View style={animatedLogoStyle}>
              <CloudSceneIllustration variant="welcome" width={144} height={92} />
            </Animated.View>
          </View>
          <Text style={[styles.heroTitle, { color: colors.textPrimary }]}>
            {t('auth.welcomeTitle')}
          </Text>
          <Text style={[styles.heroSubtitle, { color: colors.textSecondary }]}>
            {t('auth.welcomeSubtitle')}
          </Text>
        </GlassCard>

        {/* Three Calm Role Selection Cards */}
        <GlassCard
          testID="welcome-admin-choice"
          onPress={() => router.push('/(auth)/admin-signup')}
          accessibilityLabel={t('authFlow.runCenterTitle')}
        >
          <View style={styles.roleRow}>
            <View
              style={[
                styles.roleIcon,
                { backgroundColor: colors.surfaceTintedLavender },
              ]}
            >
              <Building2 size={22} color={colors.brandPrimaryText} strokeWidth={2} />
            </View>
            <View style={styles.roleInfo}>
              <View style={styles.roleTitleRow}>
                <Text style={[styles.roleTitle, { color: colors.textPrimary }]}>
                  Application Owner
                </Text>
                <CloudBadge label="Admin" tone="violet" />
              </View>
              <Text style={[styles.roleDesc, { color: colors.textSecondary }]}>
                {t('authFlow.runCenterDesc')}
              </Text>
            </View>
            <ArrowRight size={18} color={colors.textMuted} strokeWidth={2} />
          </View>
        </GlassCard>

        <GlassCard
          testID="welcome-parent-choice"
          onPress={() => router.push({ pathname: '/(auth)/invite', params: { hint: 'parent' } })}
          accessibilityLabel={t('authFlow.parentTitle')}
        >
          <View style={styles.roleRow}>
            <View style={[styles.roleIcon, { backgroundColor: colors.surfaceTintedBlush }]}>
              <Baby size={22} color={colors.brandPinkText} strokeWidth={2} />
            </View>
            <View style={styles.roleInfo}>
              <View style={styles.roleTitleRow}>
                <Text style={[styles.roleTitle, { color: colors.textPrimary }]}>Parent</Text>
                <CloudBadge label="Family" tone="blush" />
              </View>
              <Text style={[styles.roleDesc, { color: colors.textSecondary }]}>
                {t('authFlow.parentDesc')}
              </Text>
            </View>
            <ArrowRight size={18} color={colors.textMuted} strokeWidth={2} />
          </View>
        </GlassCard>

        <GlassCard
          testID="welcome-teacher-choice"
          onPress={() => router.push({ pathname: '/(auth)/invite', params: { hint: 'teacher' } })}
          accessibilityLabel={t('authFlow.teacherTitle')}
        >
          <View style={styles.roleRow}>
            <View
              style={[
                styles.roleIcon,
                { backgroundColor: colors.surfaceTintedLavender },
              ]}
            >
              <Users size={22} color={colors.brandPrimaryText} strokeWidth={2} />
            </View>
            <View style={styles.roleInfo}>
              <View style={styles.roleTitleRow}>
                <Text style={[styles.roleTitle, { color: colors.textPrimary }]}>Teacher</Text>
                <CloudBadge label="Educator" tone="lavender" />
              </View>
              <Text style={[styles.roleDesc, { color: colors.textSecondary }]}>
                {t('authFlow.teacherDesc')}
              </Text>
            </View>
            <ArrowRight size={18} color={colors.textMuted} strokeWidth={2} />
          </View>
        </GlassCard>

        <View style={styles.returningBox}>
          <Text style={[styles.returningLabel, { color: colors.textSecondary }]}>
            {t('authFlow.returningUser')}
          </Text>
          <GlassButton
            testID="welcome-sign-in-btn"
            label={`${t('auth.signIn')} · Password / OTP`}
            onPress={() => router.push('/(auth)/sign-in')}
          />
        </View>

        {__DEV__ ? (
          <GlassCard style={styles.demoCard}>
            <View style={styles.demoHeader}>
              <Sparkles size={15} color={colors.brandPrimaryText} strokeWidth={2} />
              <Text style={[styles.demoLabel, { color: colors.textSecondary }]}>
                {t('auth.demoTitle')} · Explore Sunnybrook Studio
              </Text>
            </View>
            <View style={styles.demoChips}>
              <GlassButton
                label="Parent View"
                variant="secondary"
                style={styles.demoBtn}
                onPress={() => handleDemo('parent')}
              />
              <GlassButton
                label="Teacher View"
                variant="secondary"
                style={styles.demoBtn}
                onPress={() => handleDemo('teacher')}
              />
              <GlassButton
                label="Owner Admin"
                variant="blush"
                style={styles.demoBtn}
                onPress={() => handleDemo('director')}
              />
            </View>
          </GlassCard>
        ) : null}
      </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flexGrow: 1 },
  innerColumn: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: 16 },
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  brandBadge: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandText: { fontFamily: FontFamilies.extrabold, fontSize: 22 },
  langPill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  langLabel: { fontFamily: FontFamilies.bold, fontSize: 13 },
  heroCard: { gap: 10 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 },
  heroTitle: { fontFamily: FontFamilies.bold, fontSize: 26, lineHeight: 34 },
  heroSubtitle: { fontFamily: FontFamilies.regular, fontSize: 15, lineHeight: 23 },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54 },
  roleIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleInfo: { flex: 1, gap: 4 },
  roleTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  roleTitle: { fontFamily: FontFamilies.bold, fontSize: 17 },
  roleDesc: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 19 },
  returningBox: { gap: 8, marginTop: 4 },
  returningLabel: {
    textAlign: 'center',
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  demoCard: { gap: 12 },
  demoHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  demoLabel: { fontFamily: FontFamilies.semibold, fontSize: 13 },
  demoChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  demoBtn: { flexGrow: 1, minWidth: 140 },
});
