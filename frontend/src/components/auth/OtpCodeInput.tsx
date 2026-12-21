import React, { type ComponentRef, useRef, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputKeyPressEvent,
} from 'react-native';

import { FontFamilies, Radii, useTheme } from '@/design-system';

export const OTP_CODE_LENGTH = 6;
export const EMAIL_OTP_MIN_LENGTH = 6;
export const EMAIL_OTP_MAX_LENGTH = 8;

export interface OtpCodeInputProps {
  value: string;
  onChange: (nextCode: string) => void;
  onComplete?: (fullCode: string) => void;
  length?: number;
  label?: string;
  error?: string | null;
  disabled?: boolean;
  testIDPrefix?: string;
}

/**
 * Module-level numeric OTP input supporting auto-advance, backspace reverse navigation,
 * multi-digit paste, and iOS/Android one-time-code autofill (6 digits for TOTP, 8 digits for email OTP).
 */
export function OtpCodeInput({
  value,
  onChange,
  onComplete,
  length = OTP_CODE_LENGTH,
  label = `${length}-digit verification code`,
  error,
  disabled = false,
  testIDPrefix = 'otp-box',
}: OtpCodeInputProps) {
  const { colors } = useTheme();
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const boxRefs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const boxCount = Math.max(1, length);
  const isCompact = boxCount > 6;

  const normalized = value.replace(/\D/g, '').slice(0, boxCount);
  const digits = Array.from({ length: boxCount }, (_, idx) => normalized[idx] ?? '');

  const focusBox = (index: number) => {
    const nextSequential = Math.min(boxCount - 1, normalized.length);
    const target = index > nextSequential ? nextSequential : index;
    const clamped = Math.max(0, Math.min(boxCount - 1, target));
    boxRefs.current[clamped]?.focus();
  };

  const applyDigitsAt = (index: number, rawText: string) => {
    const clean = rawText.replace(/\D/g, '');

    if (clean.length > 1) {
      // Handle full paste or OS SMS/Email oneTimeCode autofill
      const filled =
        index === 0 || clean.length >= boxCount
          ? clean.slice(0, boxCount)
          : `${normalized.slice(0, index)}${clean}`.slice(0, boxCount);
      onChange(filled);
      const nextFocus = Math.min(boxCount - 1, filled.length);
      focusBox(nextFocus);
      if (filled.length === boxCount) {
        onComplete?.(filled);
      }
      return;
    }

    const effectiveIndex = index > normalized.length ? normalized.length : index;
    const chars = Array.from({ length: boxCount }, (_, i) => normalized[i] ?? '');
    if (clean.length === 0) {
      chars[effectiveIndex] = '';
      const compact = chars.join('').slice(0, boxCount);
      onChange(compact);
      return;
    }

    chars[effectiveIndex] = clean;
    const nextCode = chars.join('').slice(0, boxCount);
    onChange(nextCode);

    if (effectiveIndex < boxCount - 1) {
      boxRefs.current[effectiveIndex + 1]?.focus();
    }
    if (nextCode.length === boxCount) {
      onComplete?.(nextCode);
    }
  };

  const handleKeyPress = (index: number, event: TextInputKeyPressEvent) => {
    if (event.nativeEvent.key === 'Backspace' && !digits[index] && index > 0) {
      const chars = [...digits];
      chars[index - 1] = '';
      onChange(chars.join(''));
      focusBox(index - 1);
    }
  };

  return (
    <View style={styles.wrapper}>
      {label ? (
        <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      ) : null}

      <View style={[styles.row, isCompact && styles.rowCompact]}>
        {digits.map((digit, index) => {
          const isFocused = focusedIndex === index;
          const borderColor = error
            ? colors.statusDanger
            : isFocused || digit
              ? colors.brandPrimary
              : colors.cardBorder;

          return (
            <View
              key={`${testIDPrefix}-${index}`}
              style={styles.boxPress}
            >
              <TextInput
                ref={(el) => {
                  boxRefs.current[index] = el;
                }}
                nativeID={`${testIDPrefix}-${index}`}
                testID={`${testIDPrefix}-${index}`}
                value={digit}
                editable={!disabled}
                onFocus={() => {
                  const nextSequential = Math.min(boxCount - 1, normalized.length);
                  if (index > nextSequential) {
                    requestAnimationFrame(() => boxRefs.current[nextSequential]?.focus());
                    return;
                  }
                  setFocusedIndex(index);
                }}
                onBlur={() => setFocusedIndex((prev) => (prev === index ? null : prev))}
                onChangeText={(text) => applyDigitsAt(index, text)}
                onKeyPress={(e) => handleKeyPress(index, e)}
                keyboardType="number-pad"
                keyboardAppearance={colors.isDark ? 'dark' : 'light'}
                textContentType={index === 0 ? 'oneTimeCode' : 'none'}
                autoComplete={
                  index === 0
                    ? Platform.OS === 'ios'
                      ? 'one-time-code'
                      : 'sms-otp'
                    : 'off'
                }
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType={index === boxCount - 1 ? 'done' : 'next'}
                maxLength={boxCount}
                selectTextOnFocus
                accessibilityLabel={`Digit ${index + 1} of ${boxCount}`}
                style={[
                  styles.box,
                  isCompact && styles.boxCompact,
                  {
                    backgroundColor: colors.inputBg,
                    color: colors.textPrimary,
                    borderColor,
                    // Constant borderWidth prevents mid-focus Fabric/Yoga text-inset re-layout on iOS.
                    borderWidth: 1.5,
                  },
                ]}
              />
            </View>
          );
        })}
      </View>

      {error ? (
        <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.statusDanger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 8,
    width: '100%',
  },
  label: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    paddingHorizontal: 4,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowCompact: {
    gap: 5,
  },
  boxPress: {
    flex: 1,
  },
  box: {
    height: 54,
    borderRadius: Radii.input,
    textAlign: 'center',
    fontFamily: FontFamilies.bold,
    fontSize: 22,
    paddingHorizontal: 0,
    includeFontPadding: false,
  },
  boxCompact: {
    height: 48,
    borderRadius: 12,
    fontSize: 18,
  },
  error: {
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
    paddingHorizontal: 4,
  },
});
