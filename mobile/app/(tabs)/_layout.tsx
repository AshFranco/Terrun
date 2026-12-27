import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { layout, typography, useTheme } from '@/theme';

export default function TabsLayout(): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.background.surface,
        },
        headerTitleStyle: {
          color: colors.text.primary,
          fontSize: typography.size.lg,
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
          tabBarAccessibilityLabel: t('tabs.accessibility.map'),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'map' : 'map-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="feed"
        options={{
          title: t('tabs.feed'),
          tabBarAccessibilityLabel: t('tabs.accessibility.feed'),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'newspaper' : 'newspaper-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="record"
        options={{
          title: t('tabs.record'),
          tabBarAccessibilityLabel: t('tabs.accessibility.record'),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'radio-button-on' : 'radio-button-on-outline'}
              size={size}
              color={color}
            />
          ),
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
          tabBarAccessibilityLabel: t('tabs.accessibility.profile'),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'person' : 'person-outline'} size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
