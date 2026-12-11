import { router } from 'expo-router';
import { ArrowRight, Baby, Building2, Globe, Sparkles, Users } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
  Accents,
  FontFamilies,
  GlassButton,
  GlassCard,
  Radii,
  useTinyTheme,
} from '@/design-system';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { haptics } from '@/lib/haptics';
import i18n from '@/lib/i18n';
import { VERTICAL_SCROLL_PROPS } from '@/lib/scrollDefaults';
import type { UserRole } from '@/lib/types/domain';
import { useAuthStore } from '@/stores/authStore';

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { tokens, reduceMotion } = useTinyTheme();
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
    <ScrollView
      {...VERTICAL_SCROLL_PROPS}
      alwaysBounceVertical={false}
      style={styles.flex}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 },
      ]}
    >
      <View style={styles.topRow}>
        <Animated.View style={[styles.brandBadge, animatedLogoStyle]}>
          <View style={[styles.logoOrb, { backgroundColor: Accents.coralSoft, borderColor: Accents.coral }]}>
            <Sparkles size={16} color={Accents.coral} />
          </View>
          <Text style={[styles.brandText, { color: tokens.textPrimary }]}>TinyOs</Text>
        </Animated.View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Switch language"
          onPress={toggleLang}
          style={[
            styles.langPill,
            { backgroundColor: tokens.glassFillElevated, borderColor: tokens.specularStart },
          ]}
        >
          <Globe size={15} color={Accents.aqua} />
          <Text style={[styles.langLabel, { color: tokens.textPrimary }]}>
            {currentLang === 'en' ? 'ES' : 'EN'}
          </Text>
        </Pressable>
      </View>

      <GlassCard elevated radius={Radii.cardLarge} style={styles.heroCard}>
        <Animated.View style={[styles.orbRow, animatedLogoStyle]}>
          <View style={[styles.orb, { backgroundColor: Accents.violetSoft, borderColor: Accents.violet }]}>
            <Building2 size={24} color={Accents.violet} />
          </View>
          <View style={[styles.orb, { backgroundColor: Accents.aquaSoft, borderColor: Accents.aqua }]}>
            <Users size={24} color={Accents.aqua} />
          </View>
          <View style={[styles.orb, { backgroundColor: Accents.coralSoft, borderColor: Accents.coral }]}>
            <Baby size={24} color={Accents.coral} />
          </View>
        </Animated.View>

        <Text style={[styles.heroTitle, { color: tokens.textPrimary }]}>
          {t('auth.welcomeTitle')}
        </Text>
        <Text style={[styles.heroSubtitle, { color: tokens.textSecondary }]}>
          {t('auth.welcomeSubtitle')}
        </Text>
      </GlassCard>

      {/* Three Calm Role Choices */}
      <GlassCard
        testID="welcome-admin-choice"
        onPress={() => router.push('/(auth)/admin-signup')}
        accessibilityLabel={t('authFlow.runCenterTitle')}
      >
        <View style={styles.roleRow}>
          <View style={[styles.roleIcon, { backgroundColor: Accents.violetSoft }]}>
            <Building2 size={22} color={Accents.violet} />
          </View>
          <View style={styles.roleInfo}>
            <Text style={[styles.roleTitle, { color: tokens.textPrimary }]}>
              {t('authFlow.runCenterTitle')}
            </Text>
            <Text style={[styles.roleDesc, { color: tokens.textSecondary }]}>
              {t('authFlow.runCenterDesc')}
            </Text>
          </View>
          <ArrowRight size={18} color={tokens.textMuted} />
        </View>
      </GlassCard>

      <GlassCard
        testID="welcome-teacher-choice"
        onPress={() => router.push({ pathname: '/(auth)/invite', params: { hint: 'teacher' } })}
        accessibilityLabel={t('authFlow.teacherTitle')}
      >
        <View style={styles.roleRow}>
          <View style={[styles.roleIcon, { backgroundColor: Accents.aquaSoft }]}>
            <Users size={22} color={Accents.aqua} />
          </View>
          <View style={styles.roleInfo}>
            <Text style={[styles.roleTitle, { color: tokens.textPrimary }]}>
              {t('authFlow.teacherTitle')}
            </Text>
            <Text style={[styles.roleDesc, { color: tokens.textSecondary }]}>
              {t('authFlow.teacherDesc')}
            </Text>
          </View>
          <ArrowRight size={18} color={tokens.textMuted} />
        </View>
      </GlassCard>

      <GlassCard
        testID="welcome-parent-choice"
        onPress={() => router.push({ pathname: '/(auth)/invite', params: { hint: 'parent' } })}
        accessibilityLabel={t('authFlow.parentTitle')}
      >
        <View style={styles.roleRow}>
          <View style={[styles.roleIcon, { backgroundColor: Accents.coralSoft }]}>
            <Baby size={22} color={Accents.coral} />
          </View>
          <View style={styles.roleInfo}>
            <Text style={[styles.roleTitle, { color: tokens.textPrimary }]}>
              {t('authFlow.parentTitle')}
            </Text>
            <Text style={[styles.roleDesc, { color: tokens.textSecondary }]}>
              {t('authFlow.parentDesc')}
            </Text>
          </View>
          <ArrowRight size={18} color={tokens.textMuted} />
        </View>
      </GlassCard>

      <View style={styles.returningBox}>
        <Text style={[styles.returningLabel, { color: tokens.textSecondary }]}>
          {t('authFlow.returningUser')}
        </Text>
        <GlassButton
          testID="welcome-sign-in-btn"
          label={t('auth.signIn')}
          onPress={() => router.push('/(auth)/sign-in')}
        />
      </View>

      {__DEV__ ? (
        <View style={styles.demoSection}>
          <Text style={[styles.demoLabel, { color: tokens.textMuted }]}>
            {t('auth.demoTitle')} · Sunnybrook
          </Text>
          <View style={styles.demoChips}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quick demo Parent"
              onPress={() => handleDemo('parent')}
              style={[styles.demoChip, { backgroundColor: tokens.glassFill, borderColor: tokens.specularStart }]}
            >
              <Text style={[styles.demoChipText, { color: tokens.textPrimary }]}>Parent</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quick demo Teacher"
              onPress={() => handleDemo('teacher')}
              style={[styles.demoChip, { backgroundColor: tokens.glassFill, borderColor: tokens.specularStart }]}
            >
              <Text style={[styles.demoChipText, { color: tokens.textPrimary }]}>Teacher</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quick demo Admin"
              onPress={() => handleDemo('director')}
              style={[styles.demoChip, { backgroundColor: tokens.glassFill, borderColor: tokens.specularStart }]}
            >
              <Text style={[styles.demoChipText, { color: tokens.textPrimary }]}>Admin</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flexGrow: 1, paddingHorizontal: 20, gap: 14 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brandBadge: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoOrb: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { fontFamily: FontFamilies.extrabold, fontSize: 20 },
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
  heroCard: { gap: 14 },
  orbRow: { flexDirection: 'row', gap: 12 },
  orb: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontFamily: FontFamilies.extrabold, fontSize: 26, lineHeight: 32 },
  heroSubtitle: { fontFamily: FontFamilies.regular, fontSize: 15, lineHeight: 22 },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  roleIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleInfo: { flex: 1, gap: 2 },
  roleTitle: { fontFamily: FontFamilies.bold, fontSize: 17 },
  roleDesc: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 18 },
  returningBox: { gap: 8, marginTop: 4 },
  returningLabel: {
    textAlign: 'center',
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  demoSection: { gap: 8, marginTop: 8, alignItems: 'center' },
  demoLabel: { fontFamily: FontFamilies.medium, fontSize: 12 },
  demoChips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  demoChip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: Radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  demoChipText: { fontFamily: FontFamilies.semibold, fontSize: 13 },
});
