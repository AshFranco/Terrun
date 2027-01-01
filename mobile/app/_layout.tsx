import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { queryClient } from '@/api';
import { AuthNavigationGate } from '@/navigation';
import { UploadQueueLifecycle } from '@/recording/upload';
import { useBrandFonts, useTheme } from '@/theme';

// Keep the native splash screen up until the Saira fonts finish loading (D-67).
SplashScreen.preventAutoHideAsync().catch(() => {
  // Already hidden (e.g. a fast refresh): nothing to keep up.
});

export default function RootLayout(): React.JSX.Element | null {
  const { colors, scheme } = useTheme();
  const { isSettled: areFontsSettled } = useBrandFonts();

  useEffect(() => {
    if (areFontsSettled) {
      SplashScreen.hideAsync().catch(() => {
        // The splash screen was already hidden.
      });
    }
  }, [areFontsSettled]);

  // Rendering before the fonts settle would draw a frame in the system font. If loading fails,
  // `areFontsSettled` is still true and the text falls back to the system font.
  if (!areFontsSettled) {
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <UploadQueueLifecycle />
        <AuthNavigationGate>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background.primary },
            }}
          >
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(tabs)" />
          </Stack>
        </AuthNavigationGate>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
