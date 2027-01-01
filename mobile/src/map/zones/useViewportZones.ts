import type { LngLatBounds } from '@maplibre/maplibre-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  ZONES_BBOX_STALE_MS,
  isBboxTooLargeError,
  isValidZoneH3,
  useZonesByBboxQuery,
  type ZoneFeature,
  type ZoneFeatureCollection,
} from '@/api';
import { useSessionStore } from '@/state';

import {
  DEFAULT_ZONE_RESOLUTION,
  estimateZonesInBounds,
  formatOverscanViewport,
  isViewportInsideCoveredBounds,
} from './zoneMapData';

/** Fast debounce (ms) after pan/zoom settles before querying `GET /zones?bbox=`. */
export const ZONES_BBOX_DEBOUNCE_MS = 90;

/** Maximum number of recent confirmed `200 OK` overscanned sectors retained while panning. */
const MAX_CONFIRMED_SECTORS = 6;

/** Upper zone-count threshold above which the runner zoomed out into `BBOX_TOO_LARGE` territory. */
const LOCAL_BBOX_TOO_LARGE_ESTIMATE = 2050;

export type ViewportBbox = {
  bboxParam: string;
  bounds: LngLatBounds;
};

type ConfirmedSector = {
  key: string;
  bounds: LngLatBounds;
  features: readonly ZoneFeature[];
  fetchedAt: number;
};

export type ViewportZonesState = {
  collection: ZoneFeatureCollection | undefined;
  /** Latest confirmed `200 OK` sector bounds (`null` on `422` or before first load). */
  bounds: LngLatBounds | null;
  /** Ordered list of recent confirmed `200 OK` sector bounds (newest first) for smooth panning. */
  boundsList: readonly LngLatBounds[];
  isBboxTooLarge: boolean;
  isError: boolean;
  isFetching: boolean;
  refetch: () => void;
};

function mergeConfirmedCollection(
  sectors: readonly ConfirmedSector[],
): ZoneFeatureCollection | undefined {
  if (sectors.length === 0) {
    return undefined;
  }

  const seenH3 = new Set<string>();
  const mergedFeatures: ZoneFeature[] = [];

  for (const sector of sectors) {
    for (const feature of sector.features) {
      const rawH3 = feature.properties?.h3;
      if (!isValidZoneH3(rawH3)) {
        continue;
      }
      const h3 = rawH3.toLowerCase();
      if (seenH3.has(h3)) {
        continue;
      }
      seenH3.add(h3);
      mergedFeatures.push(feature);
    }
  }

  return {
    type: 'FeatureCollection',
    features: mergedFeatures,
  };
}

/**
 * Manages overscanned, cached H3 zone loading for `P-07` (`CTZ-43`, `RF-19`, `RNF-05`, `D-89`).
 *
 * - Prefetches an overscanned ~2.1x x 2.1x area around the visible viewport (clamped safely below
 *   the server's `2.000`-zone spherical limit) so normal street panning already has hexagons ready
 *   off-screen with zero lag or rectangular cloth edges.
 * - Skips redundant API requests while micro-pans remain inside the inner safe margin of an
 *   already-confirmed fresh sector.
 * - Retains up to `MAX_CONFIRMED_SECTORS` recent `200 OK` sectors in session memory so previously
 *   seen hexagons stay visible while panning and never flash touched zones as `free` while an
 *   uncovered sector is still fetching.
 */
export function useViewportZones(
  viewport: ViewportBbox | null,
  enabled = true,
  zoneResolution = DEFAULT_ZONE_RESOLUTION,
  debounceMs = ZONES_BBOX_DEBOUNCE_MS,
): ViewportZonesState {
  const userId = useSessionStore((state) =>
    state.status === 'authenticated' ? (state.user?.id ?? null) : null,
  );

  const [targetViewport, setTargetViewport] = useState<ViewportBbox | null>(() =>
    viewport ? formatOverscanViewport(viewport.bounds, zoneResolution) : null,
  );
  const [confirmedSectors, setConfirmedSectors] = useState<readonly ConfirmedSector[]>([]);

  const query = useZonesByBboxQuery(targetViewport?.bboxParam ?? null, enabled);
  const isBboxTooLarge = query.isError && isBboxTooLargeError(query.error);
  const isGenericError = query.isError && !isBboxTooLarge;

  // Include the just-settled non-placeholder response synchronously on the very render it arrives
  // so consumers never wait an extra commit after `query.data` resolves, while preserving the true
  // fetch timestamp so sectors expire cleanly after `ZONES_BBOX_STALE_MS` (30 s).
  const activeSectors = useMemo<readonly ConfirmedSector[]>(() => {
    if (isBboxTooLarge) {
      return [];
    }

    if (!query.isPlaceholderData && query.data !== undefined && targetViewport !== null) {
      const existing = confirmedSectors.find((sector) => sector.key === targetViewport.bboxParam);
      const settledAt =
        existing?.fetchedAt ?? (query.dataUpdatedAt > 0 ? query.dataUpdatedAt : Date.now());
      const currentEntry: ConfirmedSector = {
        key: targetViewport.bboxParam,
        bounds: targetViewport.bounds,
        features: query.data.features ?? [],
        fetchedAt: settledAt,
      };
      const rest = confirmedSectors.filter((sector) => sector.key !== currentEntry.key);
      return [currentEntry, ...rest].slice(0, MAX_CONFIRMED_SECTORS);
    }

    return confirmedSectors;
  }, [
    confirmedSectors,
    isBboxTooLarge,
    query.data,
    query.dataUpdatedAt,
    query.isPlaceholderData,
    targetViewport,
  ]);

  const activeSectorsRef = useRef<readonly ConfirmedSector[]>(activeSectors);
  activeSectorsRef.current = activeSectors;

  const prevUserIdRef = useRef<string | null>(userId);
  useEffect(() => {
    if (prevUserIdRef.current !== userId) {
      prevUserIdRef.current = userId;
      setConfirmedSectors([]);
    }
  }, [userId]);

  useEffect(() => {
    if (!viewport) {
      setTargetViewport(null);
      return undefined;
    }

    const now = Date.now();
    const estimatedVisibleZones = estimateZonesInBounds(viewport.bounds, zoneResolution);
    const isLikelyValidZoom = estimatedVisibleZones <= LOCAL_BBOX_TOO_LARGE_ESTIMATE;

    if (isLikelyValidZoom && targetViewport !== null) {
      const coveredByInFlightTarget =
        query.isFetching &&
        !query.isError &&
        isViewportInsideCoveredBounds(viewport.bounds, targetViewport.bounds);
      const coveredByFreshSector = activeSectorsRef.current.some(
        (sector) =>
          now - sector.fetchedAt < ZONES_BBOX_STALE_MS &&
          isViewportInsideCoveredBounds(viewport.bounds, sector.bounds),
      );
      if (coveredByInFlightTarget || coveredByFreshSector) {
        return undefined;
      }
    }

    const nextTarget = formatOverscanViewport(viewport.bounds, zoneResolution);

    if (targetViewport === null) {
      setTargetViewport(nextTarget);
      return undefined;
    }

    if (nextTarget.bboxParam === targetViewport.bboxParam) {
      if (
        !query.isFetching &&
        query.dataUpdatedAt > 0 &&
        now - query.dataUpdatedAt >= ZONES_BBOX_STALE_MS
      ) {
        const refetchTimer = setTimeout(() => {
          void query.refetch();
        }, debounceMs);
        return () => {
          clearTimeout(refetchTimer);
        };
      }
      return undefined;
    }

    const timer = setTimeout(() => {
      setTargetViewport(nextTarget);
    }, debounceMs);

    return () => {
      clearTimeout(timer);
    };
  }, [
    debounceMs,
    query,
    query.dataUpdatedAt,
    query.isError,
    query.isFetching,
    targetViewport,
    viewport,
    zoneResolution,
  ]);

  useEffect(() => {
    if (isBboxTooLarge) {
      setConfirmedSectors([]);
      return;
    }

    if (!targetViewport || query.isPlaceholderData || query.data === undefined) {
      return;
    }

    const now = Date.now();
    const incoming: ConfirmedSector = {
      key: targetViewport.bboxParam,
      bounds: targetViewport.bounds,
      features: query.data.features ?? [],
      fetchedAt: now,
    };

    setConfirmedSectors((previous) => {
      const freshOthers = previous.filter(
        (sector) => sector.key !== incoming.key && now - sector.fetchedAt < ZONES_BBOX_STALE_MS,
      );
      return [incoming, ...freshOthers].slice(0, MAX_CONFIRMED_SECTORS);
    });
  }, [isBboxTooLarge, query.data, query.dataUpdatedAt, query.isPlaceholderData, targetViewport]);

  const refetch = useCallback(() => {
    void query.refetch();
  }, [query]);

  const mergedCollection = useMemo(() => mergeConfirmedCollection(activeSectors), [activeSectors]);
  const activeBoundsList = useMemo(
    () => activeSectors.map((sector) => sector.bounds),
    [activeSectors],
  );

  return {
    collection: mergedCollection,
    bounds: activeBoundsList[0] ?? null,
    boundsList: activeBoundsList,
    isBboxTooLarge,
    isError: isGenericError,
    isFetching: query.isFetching,
    refetch,
  };
}
