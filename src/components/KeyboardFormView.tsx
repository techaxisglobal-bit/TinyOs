import React from 'react';

import { KeyboardAwareScreen, type KeyboardAwareScreenProps } from './KeyboardAwareScreen';

export type KeyboardFormViewProps = KeyboardAwareScreenProps;

/**
 * Shared responsive, keyboard-aware scrollable form wrapper for Android & iOS.
 * Delegates to KeyboardAwareScreen so all forms share the same keyboard avoidance,
 * interactive dismissal, and scroll-to-focused-field behavior.
 */
export function KeyboardFormView({
  transparentSurface = true,
  ...props
}: KeyboardFormViewProps) {
  return <KeyboardAwareScreen transparentSurface={transparentSurface} {...props} />;
}
