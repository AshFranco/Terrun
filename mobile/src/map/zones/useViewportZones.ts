import { useCallback, useEffect, useState } from 'react';

import { isBboxTooLargeError, useZonesByBboxQuery, type ZoneFeatureCollection } from '@/api';

/** Debounce interval (ms) after pan/zoom settles before querying `GET /zones?bbox=`. */
export const ZONES_BBOX_DEBOUNCE_MS = 350;

export type ViewportZonesState = {
  collection: ZoneFeatureCollection | undefined;
  isBboxTooLarge: boolean;
  isError: boolean;
  isFetching: boolean;
  refetch: () => void;
};

/**
 * Manages debounced H3 zone loading for the visible `P-07` viewport (`CTZ-43`, `RF-19`, `RNF-05`).
 *
 * - Debounces rapid pan/zoom updates so the API is not flooded.
 * - Detects `422 BBOX_TOO_LARGE` cleanly and clears zoomed-out hexagons while asking the runner
 *   to zoom in, without showing a generic error banner.
 */
export function useViewportZones(
  bboxParam: string | null,
  enabled = true,
  debounceMs = ZONES_BBOX_DEBOUNCE_MS,
): ViewportZonesState {
  const [debouncedBbox, setDebouncedBbox] = useState<string | null>(bboxParam);

  useEffect(() => {
    if (!bboxParam) {
      setDebouncedBbox(null);
      return undefined;
    }

    // Fire immediately on the very first viewport so the initial map load does not add delay.
    if (debouncedBbox === null) {
      setDebouncedBbox(bboxParam);
      return undefined;
    }

    if (bboxParam === debouncedBbox) {
      return undefined;
    }

    const timer = setTimeout(() => {
      setDebouncedBbox(bboxParam);
    }, debounceMs);

    return () => {
      clearTimeout(timer);
    };
  }, [bboxParam, debounceMs, debouncedBbox]);

  const query = useZonesByBboxQuery(debouncedBbox, enabled);
  const isBboxTooLarge = query.isError && isBboxTooLargeError(query.error);
  const isGenericError = query.isError && !isBboxTooLarge;

  const refetch = useCallback(() => {
    void query.refetch();
  }, [query]);

  return {
    collection: isBboxTooLarge ? undefined : query.data,
    isBboxTooLarge,
    isError: isGenericError,
    isFetching: query.isFetching,
    refetch,
  };
}
