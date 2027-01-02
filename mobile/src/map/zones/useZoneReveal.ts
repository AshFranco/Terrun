import type { LngLatBounds } from '@maplibre/maplibre-react-native';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { REVEAL_WAVES } from './zoneShapes';

const WAVE_INTERVAL_MS = 75;

/**
 * The first zones of the session appear in steps from the center of the screen. Later areas are
 * already loaded outside the screen, so they are drawn at once. Nothing is animated when the phone
 * asks for reduced motion, nor when the zones are already there on mount: that is a map created again
 * after a change of scheme, and steps sent before its style loads get lost, leaving zones hidden.
 */
export function useZoneReveal(bounds: LngLatBounds | null): {
  /** Last step on screen, or `null` when everything is visible. */
  wave: number | null;
  revealFrom: LngLatBounds | null;
} {
  const [revealFrom, setRevealFrom] = useState<LngLatBounds | null>(null);
  const [wave, setWave] = useState<number | null>(bounds ? null : 0);
  const hasStarted = useRef(bounds !== null);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(() => {
    let isActive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((isReduced) => {
        if (isActive && isReduced) {
          clearInterval(timer.current);
          setWave(null);
        }
      })
      .catch(() => undefined);
    return () => {
      isActive = false;
      clearInterval(timer.current);
    };
  }, []);

  useEffect(() => {
    if (!bounds || hasStarted.current) {
      return;
    }
    hasStarted.current = true;
    setRevealFrom(bounds);
    timer.current = setInterval(() => {
      setWave((current) => {
        if (current === null || current >= REVEAL_WAVES - 1) {
          clearInterval(timer.current);
          return null;
        }
        return current + 1;
      });
    }, WAVE_INTERVAL_MS);
  }, [bounds]);

  return { wave, revealFrom };
}
