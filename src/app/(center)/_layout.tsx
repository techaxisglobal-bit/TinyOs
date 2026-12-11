import { Tabs } from 'expo-router';
import {
  Activity,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  CreditCard,
  MessageCircle,
  Settings,
  Users,
} from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { ResponsiveRoleLayout } from '@/components/ResponsiveRoleLayout';
import { PebbleTabBar, useTheme } from '@/design-system';

export default function DirectorTabsLayout() {
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();

  return (
    <ResponsiveRoleLayout
      roleTitle="Owner Admin"
      items={[
        { key: 'pulse', label: 'Overview', href: '/(center)/pulse', icon: (c, s) => <Activity size={s} color={c} /> },
        { key: 'users', label: 'Users', href: '/(center)/users', icon: (c, s) => <Users size={s} color={c} /> },
        { key: 'classes', label: 'Classes', href: '/(center)/classes', icon: (c, s) => <BookOpen size={s} color={c} /> },
        { key: 'analytics', label: 'Analytics', href: '/(center)/analytics', icon: (c, s) => <BarChart3 size={s} color={c} /> },
        { key: 'attendance', label: t('tabs.attendance'), href: '/attendance', icon: (c, s) => <ClipboardCheck size={s} color={c} /> },
        { key: 'director-billing', label: t('tabs.billing'), href: '/director-billing', icon: (c, s) => <CreditCard size={s} color={c} /> },
        { key: 'director-messages', label: t('tabs.messages'), href: '/director-messages', icon: (c, s) => <MessageCircle size={s} color={c} /> },
        { key: 'more', label: 'System', href: '/(center)/more', icon: (c, s) => <Settings size={s} color={c} /> },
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
          name="pulse"
          options={{
            title: 'Overview',
            tabBarIcon: ({ color, size }) => <Activity size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="users"
          options={{
            title: 'Users',
            tabBarIcon: ({ color, size }) => <Users size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="classes"
          options={{
            title: 'Classes',
            tabBarIcon: ({ color, size }) => <BookOpen size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="analytics"
          options={{
            title: 'Reports',
            tabBarIcon: ({ color, size }) => <BarChart3 size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="more"
          options={{
            title: 'Admin',
            tabBarIcon: ({ color, size }) => <Settings size={size} color={color} />,
          }}
        />
      </Tabs>
    </ResponsiveRoleLayout>
  );
}
