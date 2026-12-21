import { Eye, EyeOff } from 'lucide-react-native';
import React, { type ComponentRef, forwardRef, useContext, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TargetedEvent,
  type TextInputProps,
} from 'react-native';

import { KeyboardAwareContext } from '../theme/KeyboardAwareContext';
import { useTheme } from '../theme/useTheme';
import { FontFamilies, Radii } from '../tokens';

export interface GlassInputProps extends TextInputProps {
  name?: string;
  label?: string;
  error?: string;
  helperText?: string;
  rightAccessory?: React.ReactNode;
  showPasswordToggle?: boolean;
}

export type GlassInputHandle = ComponentRef<typeof TextInput>;

export const GlassInput = forwardRef<GlassInputHandle, GlassInputProps>(function GlassInput(
  {
    name,
    label,
    error,
    helperText,
    rightAccessory,
    showPasswordToggle = false,
    secureTextEntry,
    onFocus,
    onBlur,
    editable = true,
    showSoftInputOnFocus = true,
    multiline = false,
    textAlignVertical,
    returnKeyType,
    blurOnSubmit,
    nativeID,
    style,
    ...rest
  },
  ref
) {
  const { colors } = useTheme();
  const keyboardAware = useContext(KeyboardAwareContext);
  const wrapperRef = useRef<ComponentRef<typeof View>>(null);
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const isSecure = Boolean(secureTextEntry && !revealed);

  const handleFocus = (e: NativeSyntheticEvent<TargetedEvent>) => {
    setFocused(true);
    if (!keyboardAware?.useNativeKeyboardInsets) {
      keyboardAware?.scrollToTarget(wrapperRef.current);
    }
    onFocus?.(e);
  };

  const handleBlur = (e: NativeSyntheticEvent<TargetedEvent>) => {
    setFocused(false);
    onBlur?.(e);
  };

  const borderColor = error
    ? colors.statusDanger
    : focused
      ? colors.brandPrimary
      : colors.cardBorder;

  return (
    <View ref={wrapperRef} style={styles.wrapper}>
      {label ? (
        <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      ) : null}
      <View
        style={[
          styles.inputShell,
          {
            backgroundColor: colors.inputBg,
            borderColor,
            // Keep borderWidth static so focusing never mutates Yoga layout metrics mid-becomeFirstResponder on iOS.
            borderWidth: 1.5,
          },
          Platform.OS === 'ios' && {
            shadowColor: error ? colors.statusDanger : focused ? colors.brandPrimary : 'transparent',
            shadowOpacity: focused || error ? 0.2 : 0,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 3 },
          },
        ]}
      >
        <TextInput
          ref={ref}
          nativeID={nativeID ?? name}
          placeholderTextColor={colors.textMuted}
          keyboardAppearance={colors.isDark ? 'dark' : 'light'}
          accessibilityLabel={rest.accessibilityLabel ?? label}
          accessibilityHint={error ?? helperText}
          editable={editable}
          showSoftInputOnFocus={showSoftInputOnFocus}
          multiline={multiline}
          textAlignVertical={textAlignVertical ?? (multiline ? 'top' : 'center')}
          returnKeyType={returnKeyType ?? (multiline ? 'default' : 'done')}
          blurOnSubmit={blurOnSubmit ?? !multiline}
          underlineColorAndroid="transparent"
          secureTextEntry={isSecure}
          onFocus={handleFocus}
          onBlur={handleBlur}
          style={[
            styles.input,
            multiline ? styles.multilineInput : null,
            {
              color: colors.textPrimary,
              paddingRight: showPasswordToggle || rightAccessory ? 6 : 16,
            },
            style,
          ]}
          {...rest}
        />
        {showPasswordToggle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
            onPress={() => setRevealed((prev) => !prev)}
            style={styles.eyeBtn}
          >
            {revealed ? (
              <EyeOff size={18} color={colors.textSecondary} />
            ) : (
              <Eye size={18} color={colors.textSecondary} />
            )}
          </Pressable>
        ) : (
          rightAccessory ?? null
        )}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.statusDanger }]}>
          {error}
        </Text>
      ) : helperText ? (
        <Text style={[styles.helper, { color: colors.textMuted }]}>{helperText}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    flexShrink: 1,
    gap: 6,
  },
  label: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    paddingHorizontal: 4,
    flexShrink: 1,
  },
  inputShell: {
    width: '100%',
    minHeight: 50,
    borderRadius: Radii.input,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    paddingLeft: 16,
    paddingVertical: 12,
    fontFamily: FontFamilies.regular,
    fontSize: 15,
  },
  multilineInput: {
    minHeight: 92,
    paddingTop: 12,
    paddingBottom: 12,
  },
  eyeBtn: {
    width: 44,
    height: 44,
    marginRight: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
    paddingHorizontal: 4,
  },
  helper: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    paddingHorizontal: 4,
  },
});

