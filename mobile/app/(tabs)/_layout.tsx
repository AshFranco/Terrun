import { Tabs } from 'expo-router';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components';
import { t } from '@/i18n';
import { layout, typography, useTheme } from '@/theme';

export default function TabsLayout(): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.background.primary,
        },
        headerTitleStyle: {
          color: colors.text.primary,
          fontSize: typography.scale.titleTab.fontSize,
          ...typography.font.bold,
        },
        headerShadowVisible: false,
        // Neutral active tab tint matches P-13 / P-23 and keeps cyan reserved for one primary CTA
        // per screen (brand manual p. 16, e.g. P-08's start button).
        tabBarActiveTintColor: colors.text.primary,
        tabBarInactiveTintColor: colors.text.muted,
        tabBarStyle: {
          backgroundColor: colors.background.surface,
          borderTopColor: colors.border.subtle,
          height: layout.tabBarHeight + insets.bottom,
          paddingBottom: insets.bottom,
        },
        tabBarItemStyle: {
          minHeight: layout.minTouchTargetSize,
        },
        tabBarLabelStyle: {
          fontSize: typography.size.xs,
          ...typography.font.medium,
        },
      }}
    >
      <Tabs.Screen
        name="map"
        options={{
          title: t('tabs.map'),
          // The map fills the screen; its title goes over it.
          headerShown: false,
          tabBarAccessibilityLabel: t('tabs.accessibility.map'),
          tabBarIcon: ({ color }) => <Icon name="map" color={color} />,
        }}
      />
      <Tabs.Screen
        name="feed"
        options={{
          title: t('tabs.feed'),
          headerShown: false,
          tabBarAccessibilityLabel: t('tabs.accessibility.feed'),
          tabBarIcon: ({ color }) => <Icon name="news" color={color} />,
        }}
      />
      <Tabs.Screen
        name="record"
        options={{
          title: t('tabs.record'),
          tabBarAccessibilityLabel: t('tabs.accessibility.record'),
          tabBarIcon: ({ color }) => <Icon name="player-record" color={color} />,
        }}
      />
      <Tabs.Screen
        name="clubs"
        options={{
          // Clubs UI is deferred until after the 6/1 delivery freeze (Diana's 26/12 decision).
          href: null,
          title: t('tabs.clubs'),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          // The map of the profile goes up to the top of the screen.
          headerShown: false,
          tabBarAccessibilityLabel: t('tabs.accessibility.profile'),
          tabBarIcon: ({ color }) => <Icon name="user" color={color} />,
        }}
      />
    </Tabs>
  );
}
