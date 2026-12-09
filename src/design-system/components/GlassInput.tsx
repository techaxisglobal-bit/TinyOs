import { Eye, EyeOff } from 'lucide-react-native';
import React, { type ComponentRef, forwardRef, useState } from 'react';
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

import { useTinyTheme } from '../theme/useTinyTheme';
import { Accents, FontFamilies, Radii } from '../tokens';

export interface GlassInputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  rightAccessory?: React.ReactNode;
  showPasswordToggle?: boolean;
}

export type GlassInputHandle = ComponentRef<typeof TextInput>;

export const GlassInput = forwardRef<GlassInputHandle, GlassInputProps>(function GlassInput(
  {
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
    style,
    ...rest
  },
  ref
) {
  const { tokens } = useTinyTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const isSecure = Boolean(secureTextEntry && !revealed);

  const handleFocus = (e: NativeSyntheticEvent<TargetedEvent>) => {
    setFocused(true);
    onFocus?.(e);
  };

  const handleBlur = (e: NativeSyntheticEvent<TargetedEvent>) => {
    setFocused(false);
    onBlur?.(e);
  };

  const borderColor = error
    ? Accents.danger
    : focused
      ? Accents.aqua
      : tokens.specularStart;

  return (
    <View style={styles.wrapper}>
      {label ? (
        <Text style={[styles.label, { color: tokens.textSecondary }]}>{label}</Text>
      ) : null}
      <View
        style={[
          styles.inputShell,
          {
            backgroundColor: tokens.glassFillElevated,
            borderColor,
            borderWidth: focused || error ? 1.75 : 1.25,
          },
          Platform.OS === 'ios' && {
            shadowColor: error ? Accents.danger : focused ? Accents.aqua : 'transparent',
            shadowOpacity: focused || error ? 0.22 : 0,
            shadowRadius: focused ? 10 : 0,
            shadowOffset: { width: 0, height: 3 },
          },
        ]}
      >
        <TextInput
          ref={ref}
          placeholderTextColor={tokens.textMuted}
          accessibilityLabel={rest.accessibilityLabel ?? label}
          accessibilityHint={error ?? helperText}
          editable={editable}
          showSoftInputOnFocus={showSoftInputOnFocus}
          underlineColorAndroid="transparent"
          secureTextEntry={isSecure}
          onFocus={handleFocus}
          onBlur={handleBlur}
          style={[
            styles.input,
            {
              color: tokens.textPrimary,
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
              <EyeOff size={18} color={tokens.textSecondary} />
            ) : (
              <Eye size={18} color={tokens.textSecondary} />
            )}
          </Pressable>
        ) : (
          rightAccessory ?? null
        )}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      ) : helperText ? (
        <Text style={[styles.helper, { color: tokens.textMuted }]}>{helperText}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  label: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    paddingHorizontal: 4,
  },
  inputShell: {
    minHeight: 50,
    borderRadius: Radii.input,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    minHeight: 50,
    paddingLeft: 16,
    paddingVertical: 12,
    fontFamily: FontFamilies.regular,
    fontSize: 15,
  },
  eyeBtn: {
    width: 44,
    height: 44,
    marginRight: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    color: Accents.danger,
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    paddingHorizontal: 4,
  },
  helper: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    paddingHorizontal: 4,
  },
});

