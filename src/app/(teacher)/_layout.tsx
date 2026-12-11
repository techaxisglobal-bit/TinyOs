import { Tabs } from 'expo-router';
import { BookOpen, CalendarDays, ClipboardPlus, MessageCircle, Users } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { ResponsiveRoleLayout } from '@/components/ResponsiveRoleLayout';
import { PebbleTabBar, useTheme } from '@/design-system';

export default function TeacherTabsLayout() {
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();

  return (
    <ResponsiveRoleLayout
      roleTitle="Educator Studio"
      items={[
        { key: 'room', label: 'Roster', href: '/(teacher)/room', icon: (c, s) => <Users size={s} color={c} /> },
        { key: 'activities', label: 'Learn', href: '/(teacher)/activities', icon: (c, s) => <BookOpen size={s} color={c} /> },
        { key: 'log', label: 'Observe', href: '/(teacher)/log', icon: (c, s) => <ClipboardPlus size={s} color={c} /> },
        { key: 'messages', label: t('tabs.messages'), href: '/(teacher)/messages', icon: (c, s) => <MessageCircle size={s} color={c} /> },
        { key: 'schedule', label: 'Planner', href: '/(teacher)/schedule', icon: (c, s) => <CalendarDays size={s} color={c} /> },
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
          name="room"
          options={{
            title: 'Roster',
            tabBarIcon: ({ color, size }) => <Users size={size} color={color} />,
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
          name="log"
          options={{
            title: 'Observe',
            tabBarIcon: ({ color, size }) => <ClipboardPlus size={size} color={color} />,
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
          name="schedule"
          options={{
            title: 'Planner',
            tabBarIcon: ({ color, size }) => <CalendarDays size={size} color={color} />,
          }}
        />
      </Tabs>
    </ResponsiveRoleLayout>
  );
}
