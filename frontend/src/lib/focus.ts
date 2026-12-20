import { type RefObject } from 'react';

export interface FocusableInputHandle {
  focus: () => void;
}

/**
 * Defers programmatic `.focus()` across animation frame commits so iOS does not
 * immediately dismiss the keyboard during a screen or modal presentation transition.
 */
export function focusAfterInteractions(
  targetRef: RefObject<FocusableInputHandle | null>
): void {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      targetRef.current?.focus();
    });
  });
}
