import { Stack } from 'expo-router';
import React from 'react';

import { useTheme } from '@/theme';

export default function SettingsLayout(): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background.primary },
      }}
    >
      <Stack.Screen name="profile" />
    </Stack>
  );
}
