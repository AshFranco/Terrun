import React from 'react';

import { Notice } from '@/components';

export type AuthBannerProps = {
  message: string;
  tone?: 'error' | 'info' | 'success';
  testID?: string;
};

const LOOK = {
  error: { icon: 'alert-circle', tone: 'error' },
  info: { icon: 'info-circle', tone: 'neutral' },
  success: { icon: 'circle-check', tone: 'success' },
} as const;

/** Answer to what the runner just did in an access screen. The icon tells an error from a note. */
export function AuthBanner({
  message,
  tone = 'error',
  testID,
}: AuthBannerProps): React.JSX.Element {
  return <Notice {...LOOK[tone]} message={message} isAlert testID={testID} />;
}
