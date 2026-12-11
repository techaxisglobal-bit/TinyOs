import { router } from 'expo-router';
import { ArrowLeft, WifiOff } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';

import { KeyboardAwareScreen } from '@/components/KeyboardAwareScreen';
import { FontFamilies, Radii, useTheme } from '@/design-system';
import { resolveSafeHome } from '@/lib/auth/navigation';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';

export interface AuthScaffoldProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  step?: number;
  totalSteps?: number;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}

export function AuthScaffold({
  title,
  subtitle,
  showBack = true,
  onBack,
  step,
  totalSteps,
  rightSlot,
  children,
}: AuthScaffoldProps) {
  const { t } = useTranslation();
  const { colors, reduceMotion } = useTheme();
  const isOnline = useAppStore((s) => s.isOnline);

  const progressRatio = step && totalSteps ? Math.min(1, Math.max(0.08, step / totalSteps)) : 0;

  const progressBarStyle = useAnimatedStyle(() => ({
    width: `${progressRatio * 100}%`,
    transform: [{ scaleX: reduceMotion ? 1 : withSpring(1, { damping: 18, stiffness: 220 }) }],
  }));

  const handleBack = () => {
    haptics.light();
    if (onBack) {
      onBack();
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(resolveSafeHome());
    }
  };

  return (
    <KeyboardAwareScreen maxWidth={600} keyboardVerticalOffset={8} extraBottomPadding={36} transparentSurface>
      <View style={styles.topBar}>
        {showBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={handleBack}
            style={[
              styles.backBtn,
              {
                backgroundColor: colors.glassFillElevated,
                borderColor: colors.specularStart,
              },
            ]}
          >
            <ArrowLeft size={20} color={colors.textPrimary} />
          </Pressable>
        ) : (
          <View style={styles.backPlaceholder} />
        )}

        {step && totalSteps ? (
          <Text style={[styles.stepText, { color: colors.textSecondary }]}>
            {t('authFlow.stepOf', { step, total: totalSteps })}
          </Text>
        ) : null}

        {rightSlot ?? <View style={styles.backPlaceholder} />}
      </View>

      {step && totalSteps ? (
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 1, max: totalSteps, now: step }}
          style={[styles.track, { backgroundColor: colors.progressTrack }]}
        >
          <Animated.View style={[styles.fill, { backgroundColor: colors.brandPinkText }, progressBarStyle]} />
        </View>
      ) : null}

      {!isOnline ? (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.offlinePill,
            {
              backgroundColor: colors.surfaceWarning,
              borderColor: colors.statusWarning,
            },
          ]}
        >
          <WifiOff size={15} color={colors.statusWarning} />
          <Text style={[styles.offlineText, { color: colors.textPrimary }]}>
            {t('authFlow.offlineAuthNotice')}
          </Text>
        </View>
      ) : null}

      <View style={styles.headerBlock}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
        ) : null}
      </View>

      <View style={styles.body}>{children}</View>
    </KeyboardAwareScreen>
  );
}

export const AuthScreen = AuthScaffold;

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPlaceholder: {
    width: 44,
    height: 44,
  },
  stepText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 13,
  },
  track: {
    height: 6,
    borderRadius: Radii.pill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: Radii.pill,
  },
  offlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  offlineText: {
    flex: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  headerBlock: {
    gap: 6,
  },
  title: {
    fontFamily: FontFamilies.extrabold,
    fontSize: 28,
    lineHeight: 34,
  },
  subtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 15,
    lineHeight: 22,
  },
  body: {
    gap: 14,
  },
});
