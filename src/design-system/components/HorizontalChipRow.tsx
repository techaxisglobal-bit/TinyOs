import React, { type ComponentRef, useCallback, useEffect, useRef } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { HORIZONTAL_CHIP_SCROLL_PROPS } from '@/lib/scrollDefaults';

export interface HorizontalChipRowProps<T> {
  data: readonly T[];
  keyExtractor: (item: T, index: number) => string;
  renderChip: (item: T, index: number) => React.ReactNode;
  selectedKey?: string | null;
  selectedKeys?: readonly string[];
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  /** Negative horizontal bleed to extend edge-to-edge inside padded screens while preserving inner padding. */
  edgeBleed?: number;
  accessibilityLabel?: string;
  /** Optional observer invoked whenever a chip is scrolled into view. */
  onScrollToChip?: (offsetX: number, animated: boolean) => void;
}

export function computeChipScrollOffset(params: {
  chipX: number;
  chipWidth: number;
  viewportWidth: number;
  contentWidth: number;
}): number | null {
  const { chipX, chipWidth, viewportWidth, contentWidth } = params;
  if (viewportWidth <= 0 || contentWidth <= viewportWidth) {
    return null;
  }
  const maxScrollX = Math.max(0, contentWidth - viewportWidth);
  const centeredX = chipX + chipWidth / 2 - viewportWidth / 2;
  return Math.max(0, Math.min(maxScrollX, centeredX));
}

interface ChipLayout {
  x: number;
  width: number;
}

export function HorizontalChipRow<T>({
  data,
  keyExtractor,
  renderChip,
  selectedKey,
  selectedKeys,
  contentContainerStyle,
  style,
  edgeBleed = 0,
  accessibilityLabel,
  onScrollToChip,
}: HorizontalChipRowProps<T>) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const chipLayoutsRef = useRef<Record<string, ChipLayout>>({});
  const viewportWidthRef = useRef(0);
  const contentWidthRef = useRef(0);
  const hasScrolledInitialRef = useRef(false);

  const targetKey =
    selectedKey ??
    (selectedKeys && selectedKeys.length > 0 ? selectedKeys[selectedKeys.length - 1] : null);

  const scrollKeyIntoView = useCallback(
    (key: string | null | undefined, animated: boolean) => {
      if (!key) return;
      const chip = chipLayoutsRef.current[key];
      const clampedX = chip
        ? computeChipScrollOffset({
            chipX: chip.x,
            chipWidth: chip.width,
            viewportWidth: viewportWidthRef.current,
            contentWidth: contentWidthRef.current,
          })
        : null;
      if (clampedX === null) {
        return;
      }
      scrollRef.current?.scrollTo({ x: clampedX, animated });
      onScrollToChip?.(clampedX, animated);
      hasScrolledInitialRef.current = true;
    },
    [onScrollToChip]
  );

  useEffect(() => {
    if (!targetKey) return;
    scrollKeyIntoView(targetKey, hasScrolledInitialRef.current);
  }, [targetKey, scrollKeyIntoView]);

  const handleContainerLayout = (e: LayoutChangeEvent) => {
    viewportWidthRef.current = e.nativeEvent.layout.width;
    if (targetKey) {
      scrollKeyIntoView(targetKey, false);
    }
  };

  const handleContentSizeChange = (width: number) => {
    contentWidthRef.current = width;
    if (targetKey && !hasScrolledInitialRef.current) {
      scrollKeyIntoView(targetKey, false);
    }
  };

  const handleChipLayout = (key: string, e: LayoutChangeEvent) => {
    chipLayoutsRef.current[key] = {
      x: e.nativeEvent.layout.x,
      width: e.nativeEvent.layout.width,
    };
    if (key === targetKey && !hasScrolledInitialRef.current) {
      scrollKeyIntoView(key, false);
    }
  };

  return (
    <ScrollView
      ref={scrollRef}
      {...HORIZONTAL_CHIP_SCROLL_PROPS}
      accessibilityLabel={accessibilityLabel}
      onLayout={handleContainerLayout}
      onContentSizeChange={handleContentSizeChange}
      style={[
        edgeBleed > 0 ? { marginHorizontal: -edgeBleed } : undefined,
        style,
      ]}
      contentContainerStyle={[
        styles.content,
        edgeBleed > 0 ? { paddingHorizontal: edgeBleed } : undefined,
        contentContainerStyle,
      ]}
    >
      {data.map((item, index) => {
        const key = keyExtractor(item, index);
        return (
          <View key={key} onLayout={(e) => handleChipLayout(key, e)}>
            {renderChip(item, index)}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});

