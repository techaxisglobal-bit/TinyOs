import React, { type ComponentRef, useCallback, useEffect, useRef } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type LayoutRectangle,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

export interface HorizontalChipScrollerProps<T> {
  data: readonly T[];
  keyExtractor: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => React.ReactNode;
  selectedKey?: string | null;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
}

/**
 * Non-shrinking horizontal chip/carousel scroller tuned for smooth iOS/Android
 * scrolling inside vertical lists and auto-centering the active selection into view.
 */
export function HorizontalChipScroller<T>({
  data,
  keyExtractor,
  renderItem,
  selectedKey,
  testID,
  style,
  contentContainerStyle,
}: HorizontalChipScrollerProps<T>) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewportWidthRef = useRef(0);
  const contentWidthRef = useRef(0);
  const itemLayoutsRef = useRef<Record<string, LayoutRectangle>>({});

  const scrollSelectedIntoView = useCallback((key?: string | null) => {
    if (!key) return;
    const layout = itemLayoutsRef.current[key];
    const viewportWidth = viewportWidthRef.current;
    if (!layout || viewportWidth <= 0 || !scrollRef.current) return;

    const contentWidth = contentWidthRef.current;
    if (contentWidth > 0 && contentWidth <= viewportWidth) {
      scrollRef.current.scrollTo({ x: 0, animated: false });
      return;
    }

    const maxScrollX = Math.max(0, contentWidth - viewportWidth);
    const centeredX = layout.x + layout.width / 2 - viewportWidth / 2;
    const targetX = Math.max(0, contentWidth > 0 ? Math.min(maxScrollX, centeredX) : centeredX);
    scrollRef.current.scrollTo({ x: targetX, animated: true });
  }, []);

  useEffect(() => {
    const timer = requestAnimationFrame(() => scrollSelectedIntoView(selectedKey));
    return () => cancelAnimationFrame(timer);
  }, [selectedKey, data.length, scrollSelectedIntoView]);

  return (
    <ScrollView
      ref={scrollRef}
      testID={testID}
      horizontal
      showsHorizontalScrollIndicator={false}
      directionalLockEnabled
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      bounces={Platform.OS === 'ios'}
      alwaysBounceHorizontal={false}
      overScrollMode="never"
      decelerationRate="fast"
      onLayout={(e) => {
        viewportWidthRef.current = e.nativeEvent.layout.width;
        scrollSelectedIntoView(selectedKey);
      }}
      onContentSizeChange={(w) => {
        contentWidthRef.current = w;
        scrollSelectedIntoView(selectedKey);
      }}
      style={[styles.scroller, style]}
      contentContainerStyle={[styles.row, contentContainerStyle]}
    >
      {data.map((item, index) => {
        const key = keyExtractor(item, index);
        return (
          <View
            key={key}
            onLayout={(e) => {
              itemLayoutsRef.current[key] = e.nativeEvent.layout;
              if (key === selectedKey) {
                scrollSelectedIntoView(selectedKey);
              }
            }}
          >
            {renderItem(item, index)}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroller: {
    flexGrow: 0,
    flexShrink: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
});
