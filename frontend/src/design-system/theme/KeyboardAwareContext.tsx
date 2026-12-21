import {
  type ComponentRef,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  Platform,
  ScrollView,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  useWindowDimensions,
} from 'react-native';

export type KeyboardAwareTargetHandle = ComponentRef<typeof View>;
export type KeyboardAwareScrollHandle = ComponentRef<typeof ScrollView>;

export interface KeyboardAwareContextValue {
  keyboardVisible: boolean;
  keyboardHeight: number;
  scrollToTarget: (node: KeyboardAwareTargetHandle | null, extraClearance?: number) => void;
  /** True when native iOS UIScrollView handles keyboard insets directly via automaticallyAdjustKeyboardInsets. */
  useNativeKeyboardInsets?: boolean;
}

export interface UseKeyboardScrollControllerOptions {
  /** Disables keyboard listeners and programmatic scrolling completely (used when native iOS insets handle everything). */
  disabled?: boolean;
  /** When false, tracks keyboard position in a ref for scrollToTarget without triggering React state re-renders. */
  emitState?: boolean;
}

export const KeyboardAwareContext = createContext<KeyboardAwareContextValue | null>(null);

export function useKeyboardAware() {
  return useContext(KeyboardAwareContext);
}

/**
 * Tracks keyboard visibility/height and scrolls any focused input wrapper
 * (including its label, error text, and trailing primary CTA) into the visible
 * region above the keyboard using container-relative window coordinates.
 */
export function useKeyboardScrollController({
  disabled = false,
  emitState = true,
}: UseKeyboardScrollControllerOptions = {}) {
  const { height: windowHeight } = useWindowDimensions();
  const scrollRef = useRef<KeyboardAwareScrollHandle>(null);
  const scrollOffsetRef = useRef(0);
  const keyboardTopRef = useRef<number | null>(null);
  const activeTargetRef = useRef<{ node: KeyboardAwareTargetHandle | null; clearance: number }>({
    node: null,
    clearance: 96,
  });

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const performScroll = useCallback(
    (node: KeyboardAwareTargetHandle | null, clearance = 96) => {
      if (!node || typeof node.measureInWindow !== 'function' || !scrollRef.current) return;
      node.measureInWindow((_x, y, _w, h) => {
        if (!Number.isFinite(y) || !Number.isFinite(h)) return;

        const scrollNode = scrollRef.current as
          | (KeyboardAwareScrollHandle & {
              measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
            })
          | null;

        const applyScrollAdjustment = (containerTop: number, containerBottom: number) => {
          const keyboardTop = keyboardTopRef.current ?? Math.round(windowHeight * 0.56);
          const visibleBottom = Math.min(containerBottom, keyboardTop) - 12;
          const desiredBottom = y + h + clearance;

          if (desiredBottom > visibleBottom) {
            const delta = desiredBottom - visibleBottom;
            scrollRef.current?.scrollTo({
              y: Math.max(0, scrollOffsetRef.current + delta),
              animated: true,
            });
            return;
          }

          if (y < containerTop + 12) {
            const upwardDelta = containerTop + 12 - y;
            scrollRef.current?.scrollTo({
              y: Math.max(0, scrollOffsetRef.current - upwardDelta),
              animated: true,
            });
          }
        };

        if (scrollNode && typeof scrollNode.measureInWindow === 'function') {
          scrollNode.measureInWindow((_sx, sy, _sw, sh) => {
            const hasValidContainer =
              Number.isFinite(sy) && Number.isFinite(sh) && sh > 0;
            const containerTop = hasValidContainer ? sy : 0;
            const containerBottom = hasValidContainer ? sy + sh : windowHeight;
            applyScrollAdjustment(containerTop, containerBottom);
          });
        } else {
          applyScrollAdjustment(0, windowHeight);
        }
      });
    },
    [windowHeight]
  );

  const scrollToTarget = useCallback(
    (node: KeyboardAwareTargetHandle | null, extraClearance = 96) => {
      if (disabled) return;
      activeTargetRef.current = { node, clearance: extraClearance };
      if (!emitState) {
        // When UIKit/KeyboardAvoidingView animates container bounds, wait for keyboard metrics rather than guessing before show.
        if (keyboardTopRef.current != null) {
          requestAnimationFrame(() => performScroll(node, extraClearance));
        }
        return;
      }
      requestAnimationFrame(() => performScroll(node, extraClearance));
    },
    [disabled, emitState, performScroll]
  );

  useEffect(() => {
    if (disabled) {
      return;
    }

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (event) => {
      const nextHeight = event?.endCoordinates?.height ?? 0;
      const screenY = event?.endCoordinates?.screenY;
      keyboardTopRef.current =
        typeof screenY === 'number' && screenY > 0
          ? screenY
          : nextHeight > 0
            ? windowHeight - nextHeight
            : null;
      if (emitState) {
        setKeyboardHeight(nextHeight);
        setKeyboardVisible(true);
      }

      const { node, clearance } = activeTargetRef.current;
      if (node) {
        setTimeout(() => performScroll(node, clearance), emitState ? 40 : 120);
      }
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardTopRef.current = null;
      if (emitState) {
        setKeyboardHeight(0);
        setKeyboardVisible(false);
      }
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [disabled, emitState, performScroll, windowHeight]);

  const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
  }, []);

  return {
    scrollRef,
    handleScroll,
    keyboardVisible,
    keyboardHeight,
    scrollToTarget,
  };
}
