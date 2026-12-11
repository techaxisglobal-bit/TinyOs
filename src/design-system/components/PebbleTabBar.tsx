import { BlurView } from 'expo-blur';
import type { Tabs } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/lib/haptics';

import { useTinyTheme } from '../theme/useTinyTheme';
import { Accents, FontFamilies, Radii } from '../tokens';

type PebbleTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

export function PebbleTabBar({ state, descriptors, emitter, navigateToTab }: PebbleTabBarProps) {
  const insets = useSafeAreaInsets();
  const { tokens, isDark, reduceMotion } = useTinyTheme();
  const [dockWidth, setDockWidth] = useState(0);

  const count = state.routes.length;
  const innerWidth = Math.max(0, dockWidth - 12);
  const tabWidth = count > 0 ? innerWidth / count : 0;

  const translateX = useSharedValue(0);
  const stretchX = useSharedValue(1);
  const panActive = useSharedValue(false);

  useEffect(() => {
    if (tabWidth <= 0) return;
    const target = state.index * tabWidth;
    if (reduceMotion) {
      translateX.value = target;
      stretchX.value = 1;
    } else {
      stretchX.value = withSpring(1.12, { damping: 12, stiffness: 280 }, () => {
        stretchX.value = withSpring(1, { damping: 16, stiffness: 260 });
      });
      translateX.value = withSpring(target, { damping: 19, stiffness: 230, mass: 0.75 });
    }
  }, [state.index, tabWidth, reduceMotion, translateX, stretchX]);

  const navigateToIndex = (index: number) => {
    const clamped = Math.max(0, Math.min(count - 1, index));
    const route = state.routes[clamped];
    if (!route || clamped === state.index) return;
    haptics.selection();
    navigateToTab(route.key);
  };

  const panGesture = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-10, 10])
    .onStart(() => {
      panActive.set(true);
    })
    .onUpdate((e) => {
      if (tabWidth <= 0) return;
      const base = state.index * tabWidth + e.translationX;
      const maxOffset = Math.max(0, (count - 1) * tabWidth);
      translateX.set(Math.max(0, Math.min(maxOffset, base)));
      stretchX.set(1.08);
    })
    .onEnd((e) => {
      panActive.set(false);
      stretchX.set(withSpring(1, { damping: 16, stiffness: 260 }));
      if (tabWidth <= 0) return;
      const projected = state.index * tabWidth + e.translationX + e.velocityX * 0.08;
      const nextIdx = Math.round(projected / tabWidth);
      const clamped = Math.max(0, Math.min(count - 1, nextIdx));
      translateX.set(withSpring(clamped * tabWidth, { damping: 18, stiffness: 240 }));
      runOnJS(navigateToIndex)(clamped);
    })
    .onFinalize(() => {
      panActive.set(false);
      stretchX.set(withSpring(1, { damping: 16, stiffness: 260 }));
    });

  const pebbleStyle = useAnimatedStyle(() => ({
    width: Math.max(0, tabWidth),
    transform: [{ translateX: translateX.value }, { scaleX: stretchX.value }],
  }));

  return (
    <View
      pointerEvents="box-none"
      style={[styles.container, { paddingBottom: Math.max(insets.bottom, 10) }]}
    >
      <GestureDetector gesture={panGesture}>
        <View
          onLayout={(e) => setDockWidth(e.nativeEvent.layout.width)}
          style={[
            styles.dock,
            {
              backgroundColor: tokens.tabDockFill,
              borderColor: tokens.specularStart,
              shadowColor: tokens.shadowColor,
            },
          ]}
        >
          {Platform.OS === 'ios' ? (
            <BlurView
              intensity={46}
              tint={isDark ? 'dark' : 'light'}
              style={StyleSheet.absoluteFill}
            />
          ) : null}

          {tabWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pebble,
                pebbleStyle,
                {
                  backgroundColor: tokens.tabPebbleFill,
                  borderColor: tokens.specularStart,
                },
              ]}
            />
          ) : null}

          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : options.title ?? route.name;
            const isFocused = state.index === index;
            const color = isFocused ? Accents.coral : tokens.textSecondary;

            const onPress = () => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                haptics.selection();
                navigateToTab(route.key);
              }
            };

            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: isFocused }}
                accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                onPress={onPress}
                style={styles.tabItem}
              >
                {options.tabBarIcon?.({ focused: isFocused, color, size: 20 })}
                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabLabel,
                    {
                      color,
                      fontFamily: isFocused ? FontFamilies.bold : FontFamilies.medium,
                    },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 0,
    alignItems: 'center',
  },
  dock: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 6,
    borderRadius: Radii.pill,
    borderWidth: 1.2,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 10,
  },
  pebble: {
    position: 'absolute',
    left: 6,
    top: 6,
    bottom: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  tabItem: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    zIndex: 2,
  },
  tabLabel: {
    fontSize: 11,
  },
});

