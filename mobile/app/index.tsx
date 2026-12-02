import { Redirect } from 'expo-router';
import React from 'react';

import { useSessionStore } from '@/state';

export default function IndexRoute(): React.JSX.Element {
  const status = useSessionStore((state) => state.status);
  const lastSignOutReason = useSessionStore((state) => state.lastSignOutReason);

  if (status === 'authenticated') {
    return <Redirect href="/(tabs)/map" />;
  }

  return <Redirect href={lastSignOutReason === 'expired' ? '/(auth)/login' : '/(auth)/welcome'} />;
}
