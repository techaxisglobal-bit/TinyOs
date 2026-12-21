import { BlurView } from 'expo-blur';
import type { Tabs } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/lib/haptics';

import { reportMeasuredTabBarDockHeight } from '../theme/useTabBarSpacing';
import { useTheme } from '../theme/useTheme';
import { FontFamilies, Radii, TabBarMetrics } from '../tokens';

type PebbleTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

export function PebbleTabBar(props: PebbleTabBarProps) {
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const hiddenStyle =
    Platform.OS === 'ios' ? styles.iosKeyboardHiddenWrapper : styles.keyboardHiddenWrapper;

  return (
    <View
      testID="pebble-tab-bar-host"
      pointerEvents={keyboardVisible ? 'none' : 'box-none'}
      accessibilityElementsHidden={keyboardVisible}
      importantForAccessibility={keyboardVisible ? 'no-hide-descendants' : 'auto'}
      style={keyboardVisible ? hiddenStyle : styles.keyboardVisibleWrapper}
    >
      <PebbleTabBarDock {...props} />
    </View>
  );
}

function PebbleTabBarDock({ state, descriptors, emitter, navigateToTab }: PebbleTabBarProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { colors, isDark, reduceMotion, reduceTransparency } = useTheme();
  const [dockWidth, setDockWidth] = useState(0);
  const isCompactHeight = height < 460;

  const currentRouteKey = state.routes[state.index]?.key;
  const visibleRoutes = state.routes.filter((route) => {
    const opts = descriptors[route.key]?.options as
      | { href?: string | null; hidden?: boolean }
      | undefined;
    return opts?.hidden !== true && opts?.href !== null;
  });
  const activeIndex = Math.max(
    0,
    visibleRoutes.findIndex((route) => route.key === currentRouteKey)
  );

  const count = visibleRoutes.length;
  const innerWidth = Math.max(0, dockWidth - 12);
  const tabWidth = count > 0 ? innerWidth / count : 0;

  const translateX = useSharedValue(0);
  const stretchX = useSharedValue(1);
  const panActive = useSharedValue(false);

  useEffect(() => {
    if (tabWidth <= 0) return;
    const target = activeIndex * tabWidth;
    if (reduceMotion) {
      translateX.value = target;
      stretchX.value = 1;
    } else {
      stretchX.value = withSpring(1.1, { damping: 14, stiffness: 280 }, () => {
        stretchX.value = withSpring(1, { damping: 16, stiffness: 260 });
      });
      translateX.value = withSpring(target, { damping: 19, stiffness: 230, mass: 0.75 });
    }
  }, [activeIndex, tabWidth, reduceMotion, translateX, stretchX]);

  const navigateToIndex = (index: number) => {
    const clamped = Math.max(0, Math.min(count - 1, index));
    const route = visibleRoutes[clamped];
    if (!route || clamped === activeIndex) return;
    haptics.selection();
    navigateToTab(route.key);
  };

  const panGesture = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-10, 10])
    .onStart(() => {
      panActive.set(true);
    })
    .onUpdate((e) => {
      if (tabWidth <= 0) return;
      const base = activeIndex * tabWidth + e.translationX;
      const maxOffset = Math.max(0, (count - 1) * tabWidth);
      translateX.set(Math.max(0, Math.min(maxOffset, base)));
      stretchX.set(1.08);
    })
    .onEnd((e) => {
      panActive.set(false);
      stretchX.set(withSpring(1, { damping: 16, stiffness: 260 }));
      if (tabWidth <= 0) return;
      const projected = activeIndex * tabWidth + e.translationX + e.velocityX * 0.08;
      const nextIdx = Math.round(projected / tabWidth);
      const clamped = Math.max(0, Math.min(count - 1, nextIdx));
      translateX.set(withSpring(clamped * tabWidth, { damping: 18, stiffness: 240 }));
      runOnJS(navigateToIndex)(clamped);
    });

  const pebbleStyle = useAnimatedStyle(() => ({
    width: Math.max(0, tabWidth),
    transform: [{ translateX: translateX.value }, { scaleX: stretchX.value }],
  }));

  if (width >= 768) {
    return null;
  }

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.container,
        {
          left: Math.max(TabBarMetrics.horizontalMargin, insets.left),
          right: Math.max(TabBarMetrics.horizontalMargin, insets.right),
          paddingBottom: Math.max(insets.bottom, TabBarMetrics.bottomMargin),
        },
      ]}
    >
      <GestureDetector gesture={panGesture}>
        <View
          onLayout={(e) => {
            setDockWidth(e.nativeEvent.layout.width);
            reportMeasuredTabBarDockHeight(e.nativeEvent.layout.height);
          }}
          style={[
            styles.dock,
            {
              minHeight: TabBarMetrics.height,
              backgroundColor: reduceTransparency ? colors.tabDockFillOpaque : colors.tabDockFill,
              borderColor: colors.cardBorder,
              shadowColor: colors.shadowColor,
            },
          ]}
        >
          {Platform.OS === 'ios' && !reduceTransparency ? (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <BlurView
                intensity={46}
                tint={isDark ? 'dark' : 'light'}
                style={StyleSheet.absoluteFill}
              />
            </View>
          ) : null}

          {tabWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pebble,
                pebbleStyle,
                {
                  backgroundColor: colors.tabPebbleFill,
                  borderColor: colors.brandLavender,
                  shadowColor: colors.shadowColor,
                },
              ]}
            />
          ) : null}

          {visibleRoutes.map((route, index) => {
            const { options } = descriptors[route.key];
            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : options.title ?? route.name;
            const isFocused = activeIndex === index;
            const color = isFocused ? colors.textOnViolet : colors.tabInactiveColor;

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
                style={[styles.tabItem, isCompactHeight && styles.tabItemCompact]}
              >
                {options.tabBarIcon?.({ focused: isFocused, color, size: isCompactHeight ? 18 : 20 })}
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  maxFontSizeMultiplier={1.45}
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
  keyboardVisibleWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  // On iOS, keep host mounted in Yoga layout instead of display:'none' so keyboardWillShow never triggers parent layout thrash.
  iosKeyboardHiddenWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0,
    transform: [{ translateY: 160 }],
  },
  keyboardHiddenWrapper: {
    display: 'none',
  },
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
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  tabItem: {
    flex: 1,
    minHeight: 50,
    paddingVertical: 4,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    zIndex: 2,
  },
  tabItemCompact: {
    minHeight: 44,
    paddingVertical: 2,
  },
  tabLabel: {
    fontSize: 11,
    textAlign: 'center',
  },
});

