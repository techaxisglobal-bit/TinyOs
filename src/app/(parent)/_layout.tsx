import { Tabs } from 'expo-router';
import { BarChart3, BookOpen, HeartHandshake, Home, MessageCircle } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { ResponsiveRoleLayout } from '@/components/ResponsiveRoleLayout';
import { PebbleTabBar, useTheme } from '@/design-system';

export default function ParentTabsLayout() {
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();

  return (
    <ResponsiveRoleLayout
      roleTitle="Parent Portal"
      items={[
        { key: 'today', label: 'Home', href: '/(parent)/today', icon: (c, s) => <Home size={s} color={c} /> },
        { key: 'activities', label: 'Activities', href: '/(parent)/activities', icon: (c, s) => <BookOpen size={s} color={c} /> },
        { key: 'progress', label: 'Progress', href: '/(parent)/progress', icon: (c, s) => <BarChart3 size={s} color={c} /> },
        { key: 'messages', label: t('tabs.messages'), href: '/(parent)/messages', icon: (c, s) => <MessageCircle size={s} color={c} /> },
        { key: 'family', label: t('tabs.family'), href: '/(parent)/family', icon: (c, s) => <HeartHandshake size={s} color={c} /> },
      ]}
    >
      <Tabs
        backBehavior="initialRoute"
        tabBar={(props) => <PebbleTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: isDark ? colors.background : 'transparent' },
        }}
      >
        <Tabs.Screen
          name="today"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="activities"
          options={{
            title: 'Learn',
            tabBarIcon: ({ color, size }) => <BookOpen size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="progress"
          options={{
            title: 'Progress',
            tabBarIcon: ({ color, size }) => <BarChart3 size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="messages"
          options={{
            title: t('tabs.messages'),
            tabBarIcon: ({ color, size }) => <MessageCircle size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="family"
          options={{
            title: t('tabs.family'),
            tabBarIcon: ({ color, size }) => <HeartHandshake size={size} color={color} />,
          }}
        />
      </Tabs>
    </ResponsiveRoleLayout>
  );
}
