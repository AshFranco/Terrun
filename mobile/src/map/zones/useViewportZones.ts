import type { LngLatBounds } from '@maplibre/maplibre-react-native';
import { useCallback, useEffect, useState } from 'react';

import { isBboxTooLargeError, useZonesByBboxQuery, type ZoneFeatureCollection } from '@/api';

/** Debounce interval (ms) after pan/zoom settles before querying `GET /zones?bbox=`. */
export const ZONES_BBOX_DEBOUNCE_MS = 350;

export type ViewportBbox = {
  bboxParam: string;
  bounds: LngLatBounds;
};

export type ViewportZonesState = {
  collection: ZoneFeatureCollection | undefined;
  /** Bounds paired with the last confirmed `200 OK` response (`null` on `422` or before first load). */
  bounds: LngLatBounds | null;
  isBboxTooLarge: boolean;
  isError: boolean;
  isFetching: boolean;
  refetch: () => void;
};

/**
 * Manages debounced H3 zone loading for the visible `P-07` viewport (`CTZ-43`, `RF-19`, `RNF-05`).
 *
 * - Debounces rapid pan/zoom updates so the API is not flooded.
 * - Pairs `collection` with the exact `bounds` of the last non-placeholder `200 OK` response: while
 *   a new viewport is still loading (`query.isPlaceholderData`), we keep the previous response and
 *   previous bounds together so touched zones in the new area never flash as `free`.
 * - Detects `422 BBOX_TOO_LARGE` cleanly and clears zoomed-out hexagons (and `bounds`) so `h3-js`
 *   never synthesizes cells for an oversized area (`D-89`).
 */
export function useViewportZones(
  viewport: ViewportBbox | null,
  enabled = true,
  debounceMs = ZONES_BBOX_DEBOUNCE_MS,
): ViewportZonesState {
  const [debouncedViewport, setDebouncedViewport] = useState<ViewportBbox | null>(viewport);
  const [loadedBounds, setLoadedBounds] = useState<LngLatBounds | null>(null);

  useEffect(() => {
    if (!viewport) {
      setDebouncedViewport(null);
      return undefined;
    }

    // Fire immediately on the very first viewport so the initial map load does not add delay.
    if (debouncedViewport === null) {
      setDebouncedViewport(viewport);
      return undefined;
    }

    if (viewport.bboxParam === debouncedViewport.bboxParam) {
      return undefined;
    }

    const timer = setTimeout(() => {
      setDebouncedViewport(viewport);
    }, debounceMs);

    return () => {
      clearTimeout(timer);
    };
  }, [debounceMs, debouncedViewport, viewport]);

  const query = useZonesByBboxQuery(debouncedViewport?.bboxParam ?? null, enabled);
  const isBboxTooLarge = query.isError && isBboxTooLargeError(query.error);
  const isGenericError = query.isError && !isBboxTooLarge;

  useEffect(() => {
    if (isBboxTooLarge || !debouncedViewport) {
      setLoadedBounds(null);
      return;
    }

    if (!query.isPlaceholderData && query.data !== undefined) {
      setLoadedBounds(debouncedViewport.bounds);
    }
  }, [debouncedViewport, isBboxTooLarge, query.data, query.isPlaceholderData]);

  const refetch = useCallback(() => {
    void query.refetch();
  }, [query]);

  const hasValidData = !isBboxTooLarge && query.data !== undefined;
  const activeBounds = !hasValidData
    ? null
    : query.isPlaceholderData
      ? loadedBounds
      : (debouncedViewport?.bounds ?? loadedBounds);

  return {
    collection: hasValidData ? query.data : undefined,
    bounds: activeBounds,
    isBboxTooLarge,
    isError: isGenericError,
    isFetching: query.isFetching,
    refetch,
  };
}
