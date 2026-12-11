import { Stack } from 'expo-router';
import React from 'react';

import { useTheme } from '@/design-system';

export default function AuthLayout() {
  const { colors, isDark } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: isDark ? colors.background : 'transparent' },
      }}
    />
  );
}

