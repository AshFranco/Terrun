import { Stack } from 'expo-router';
import React from 'react';

import { useTheme } from '@/theme';

export default function ActivityStackLayout(): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background.primary },
      }}
    />
  );
}
