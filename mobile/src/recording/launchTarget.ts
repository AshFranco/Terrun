import type { RecordingStore } from '@/storage/recordingStore';

export type LaunchTarget = '/(tabs)/record' | '/(tabs)/map';

/**
 * The tab the app opens on for a signed-in runner (D-93 (d)(2), Diana, #247, 29/12): «Grabar»
 * while the runner has a run left unfinished (recording, or paused by hand, by auto-pause or by an
 * interruption), so P-08 mounts and recovers it; «Mapa» otherwise. The read is synchronous. If the
 * store cannot open or read, the app opens on «Mapa», as before this rule, and P-08 reports the
 * store when the runner goes there.
 */
export function resolveLaunchTarget(
  openStore: () => RecordingStore,
  userId: string | null,
): LaunchTarget {
  if (!userId) {
    return '/(tabs)/map';
  }
  try {
    return openStore().findUnfinished(userId) ? '/(tabs)/record' : '/(tabs)/map';
  } catch {
    return '/(tabs)/map';
  }
}
