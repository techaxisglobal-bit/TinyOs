import { router } from 'expo-router';
import { ArrowLeft, WifiOff } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Accents, FontFamilies, Radii, useTinyTheme } from '@/design-system';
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
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { tokens, reduceMotion } = useTinyTheme();
  const isOnline = useAppStore((s) => s.isOnline);
  const [androidKeyboardHeight, setAndroidKeyboardHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      setAndroidKeyboardHeight(e.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setAndroidKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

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
      router.replace('/(auth)/welcome');
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + 12,
            paddingBottom: insets.bottom + 32 + androidKeyboardHeight,
          },
        ]}
      >
        <View style={styles.topBar}>
          {showBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={handleBack}
              style={[
                styles.backBtn,
                {
                  backgroundColor: tokens.glassFillElevated,
                  borderColor: tokens.specularStart,
                },
              ]}
            >
              <ArrowLeft size={20} color={tokens.textPrimary} />
            </Pressable>
          ) : (
            <View style={styles.backPlaceholder} />
          )}

          {step && totalSteps ? (
            <Text style={[styles.stepText, { color: tokens.textSecondary }]}>
              {t('authFlow.stepOf', { step, total: totalSteps })}
            </Text>
          ) : null}

          {rightSlot ?? <View style={styles.backPlaceholder} />}
        </View>

        {step && totalSteps ? (
          <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 1, max: totalSteps, now: step }}
            style={[styles.track, { backgroundColor: tokens.glassFill }]}
          >
            <Animated.View style={[styles.fill, progressBarStyle]} />
          </View>
        ) : null}

        {!isOnline ? (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.offlinePill,
              {
                backgroundColor: 'rgba(245, 158, 11, 0.2)',
                borderColor: Accents.sun,
              },
            ]}
          >
            <WifiOff size={15} color={Accents.amberAlert} />
            <Text style={[styles.offlineText, { color: tokens.textPrimary }]}>
              {t('authFlow.offlineAuthNotice')}
            </Text>
          </View>
        ) : null}

        <View style={styles.headerBlock}>
          <Text style={[styles.title, { color: tokens.textPrimary }]}>{title}</Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>{subtitle}</Text>
          ) : null}
        </View>

        <View style={styles.body}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 20,
    gap: 16,
    flexGrow: 1,
  },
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
    backgroundColor: Accents.coral,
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

