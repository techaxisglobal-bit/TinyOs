import React, { forwardRef, type RefObject } from 'react';
import { type TextInputProps } from 'react-native';

import {
  GlassInput,
  type GlassInputHandle,
  type GlassInputProps,
} from '@/design-system';

export type FormInputPreset =
  | 'email'
  | 'name'
  | 'givenName'
  | 'organization'
  | 'phone'
  | 'currentPassword'
  | 'newPassword'
  | 'confirmPassword'
  | 'oneTimeCode'
  | 'inviteCode'
  | 'pin'
  | 'numeric'
  | 'multiline'
  | 'text';

export type FormInputHandle = GlassInputHandle;

export interface FormInputProps extends GlassInputProps {
  /** Semantic input preset configuring iOS/Android autofill, capitalization, keyboard type, and return behavior cleanly. */
  preset?: FormInputPreset;
  /** Optional ref to focus smoothly when pressing Next on the keyboard. */
  nextFieldRef?: RefObject<FormInputHandle | null>;
}

const PRESET_CONFIG: Record<FormInputPreset, Partial<GlassInputProps>> = {
  email: {
    keyboardType: 'email-address',
    autoCapitalize: 'none',
    autoCorrect: false,
    spellCheck: false,
    textContentType: 'emailAddress',
    autoComplete: 'email',
  },
  name: {
    keyboardType: 'default',
    autoCapitalize: 'words',
    autoCorrect: false,
    textContentType: 'name',
    autoComplete: 'name',
  },
  givenName: {
    keyboardType: 'default',
    autoCapitalize: 'words',
    autoCorrect: false,
    textContentType: 'givenName',
    autoComplete: 'given-name',
  },
  organization: {
    keyboardType: 'default',
    autoCapitalize: 'words',
    autoCorrect: true,
    textContentType: 'organizationName',
    autoComplete: 'organization',
  },
  phone: {
    keyboardType: 'phone-pad',
    autoCapitalize: 'none',
    autoCorrect: false,
    textContentType: 'telephoneNumber',
    autoComplete: 'tel',
  },
  currentPassword: {
    secureTextEntry: true,
    showPasswordToggle: true,
    autoCapitalize: 'none',
    autoCorrect: false,
    spellCheck: false,
    textContentType: 'password',
    autoComplete: 'password',
  },
  newPassword: {
    secureTextEntry: true,
    showPasswordToggle: true,
    autoCapitalize: 'none',
    autoCorrect: false,
    spellCheck: false,
    textContentType: 'newPassword',
    autoComplete: 'new-password',
  },
  /**
   * Deliberately avoids repeating textContentType="newPassword" alongside the primary
   * newPassword field so iOS Strong Password / Keychain autofill overlays never collide
   * or dismiss the keyboard while typing confirmation.
   */
  confirmPassword: {
    secureTextEntry: true,
    showPasswordToggle: true,
    autoCapitalize: 'none',
    autoCorrect: false,
    spellCheck: false,
    textContentType: 'none',
    autoComplete: 'off',
  },
  oneTimeCode: {
    keyboardType: 'number-pad',
    autoCapitalize: 'none',
    autoCorrect: false,
    spellCheck: false,
    textContentType: 'oneTimeCode',
    autoComplete: 'one-time-code',
  },
  inviteCode: {
    keyboardType: 'default',
    autoCapitalize: 'characters',
    autoCorrect: false,
    spellCheck: false,
    textContentType: 'none',
    autoComplete: 'off',
  },
  pin: {
    keyboardType: 'number-pad',
    autoCapitalize: 'none',
    autoCorrect: false,
    spellCheck: false,
    secureTextEntry: true,
    showPasswordToggle: true,
    textContentType: 'none',
    autoComplete: 'off',
  },
  numeric: {
    keyboardType: 'number-pad',
    autoCapitalize: 'none',
    autoCorrect: false,
    spellCheck: false,
    textContentType: 'none',
    autoComplete: 'off',
  },
  multiline: {
    multiline: true,
    autoCapitalize: 'sentences',
    autoCorrect: true,
    textContentType: 'none',
    autoComplete: 'off',
  },
  text: {
    keyboardType: 'default',
    autoCapitalize: 'sentences',
    textContentType: 'none',
  },
};

export const FormInput = forwardRef<FormInputHandle, FormInputProps>(function FormInput(
  {
    preset = 'text',
    nextFieldRef,
    returnKeyType,
    blurOnSubmit,
    onSubmitEditing,
    multiline,
    ...props
  },
  ref
) {
  const presetDefaults = PRESET_CONFIG[preset];
  const resolvedMultiline = multiline ?? presetDefaults.multiline ?? false;
  const resolvedReturnKeyType: TextInputProps['returnKeyType'] =
    returnKeyType ??
    (nextFieldRef ? 'next' : resolvedMultiline ? 'default' : 'done');
  const resolvedBlurOnSubmit =
    blurOnSubmit ?? (nextFieldRef ? false : !resolvedMultiline);

  const handleSubmitEditing: TextInputProps['onSubmitEditing'] = (event) => {
    if (nextFieldRef?.current) {
      nextFieldRef.current.focus();
    }
    onSubmitEditing?.(event);
  };

  return (
    <GlassInput
      ref={ref}
      {...presetDefaults}
      multiline={resolvedMultiline}
      returnKeyType={resolvedReturnKeyType}
      blurOnSubmit={resolvedBlurOnSubmit}
      onSubmitEditing={handleSubmitEditing}
      {...props}
    />
  );
});
