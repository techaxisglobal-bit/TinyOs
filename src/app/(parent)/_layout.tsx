import { Tabs } from 'expo-router';
import { CreditCard, HeartHandshake, MessageCircle, Sparkles } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { PebbleTabBar } from '@/design-system';

export default function ParentTabsLayout() {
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
        name="today"
        options={{
          title: t('tabs.today'),
          tabBarIcon: ({ color, size }) => <Sparkles size={size} color={color} />,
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
        name="billing"
        options={{
          title: t('tabs.billing'),
          tabBarIcon: ({ color, size }) => <CreditCard size={size} color={color} />,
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
  );
}

