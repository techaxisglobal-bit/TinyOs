import { Tabs } from 'expo-router';
import { CalendarDays, ClipboardPlus, MessageCircle, Users } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { PebbleTabBar } from '@/design-system';

export default function TeacherTabsLayout() {
  const { t } = useTranslation();

  return (
    <Tabs
      tabBar={(props) => <PebbleTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: 'transparent' },
      }}
    >
      <Tabs.Screen
        name="room"
        options={{
          title: t('tabs.room'),
          tabBarIcon: ({ color, size }) => <Users size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="log"
        options={{
          title: t('tabs.log'),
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
          title: t('tabs.schedule'),
          tabBarIcon: ({ color, size }) => <CalendarDays size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}

