import { useMemo } from 'react';

import { usePublicSettingsQuery } from '@/api';

import { resolveAutoPauseSettings } from './autoPauseSettings';
import type { AutoPauseSettings } from './recordingSession';

/**
 * Auto-pause thresholds for the screens: the live values from GET /settings/public, or the
 * fallback while they load or when the request fails. `isEnabled` is the runner's preference.
 */
export function useAutoPauseSettings(isEnabled: boolean): AutoPauseSettings {
  const { data } = usePublicSettingsQuery();
  return useMemo(() => resolveAutoPauseSettings(data, isEnabled), [data, isEnabled]);
}
