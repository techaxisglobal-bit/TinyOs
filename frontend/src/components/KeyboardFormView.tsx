import React from 'react';

import { KeyboardScreen, type KeyboardScreenProps } from './KeyboardScreen';

export type KeyboardFormViewProps = KeyboardScreenProps;

/**
 * Delegates to KeyboardScreen so all forms share identical keyboard avoidance,
 * safe scroll clearance, and iOS/Android interaction semantics.
 */
export function KeyboardFormView({
  transparentSurface = true,
  ...props
}: KeyboardFormViewProps) {
  return <KeyboardScreen transparentSurface={transparentSurface} {...props} />;
}
