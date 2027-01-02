import type { ZoneStatus } from '@/api';
import { opacity, type ColorPalette } from '@/theme';

/**
 * Measures of the five zone states (D-62, D-69), shared by the map layer (`ZonesLayer`) and its
 * legend (`ZoneLegendSample`, CTZ-54), so the legend cannot drift from the map.
 */
export const ZONE_LINE_WIDTH: Record<ZoneStatus, number> = {
  free: 1.2,
  in_progress: 2.6,
  conquered: 2.6,
  owned_by_me: 3,
  owned_by_other: 2.6,
};

/** Second, inner border of `owned_by_me`. */
export const OWNED_INNER_LINE_WIDTH = 1.6;

/** `in_progress` outline: dash and gap, in px. */
export const IN_PROGRESS_DASH_PX: readonly [number, number] = [7, 5];

/**
 * `free` in the legend has a full outline (`text.secondary`, 1.8), as approved by Diana on 30/12:
 * alone on the card, the faint outline of the map would not reach 3:1. The map keeps its own.
 */
export const LEGEND_FREE_LINE_WIDTH = 1.8;

export function zoneFill(
  status: ZoneStatus,
  colors: ColorPalette,
): { color: string; opacity: number } {
  switch (status) {
    case 'free':
      return { color: colors.territory.free, opacity: opacity.fillZoneFree };
    case 'in_progress':
      return { color: colors.background.elevated, opacity: opacity.fillZoneProgress };
    case 'conquered':
      return { color: colors.territory.own, opacity: opacity.fillTerritory };
    case 'owned_by_me':
      return { color: colors.territory.own, opacity: opacity.fillZoneOwned };
    case 'owned_by_other':
      return { color: colors.territory.other, opacity: opacity.fillZoneOther };
  }
}

export function zoneLine(
  status: ZoneStatus,
  colors: ColorPalette,
): { color: string; width: number; opacity: number } {
  const width = ZONE_LINE_WIDTH[status];
  switch (status) {
    case 'free':
      return { color: colors.territory.free, width, opacity: opacity.strokeZoneFree };
    case 'in_progress':
      return { color: colors.territory.progress, width, opacity: opacity.strokeTerritory };
    case 'conquered':
      return { color: colors.territory.own, width, opacity: opacity.strokeTerritory };
    case 'owned_by_me':
      return { color: colors.territory.own, width, opacity: opacity.strokeZoneOwned };
    case 'owned_by_other':
      return { color: colors.territory.other, width, opacity: opacity.strokeTerritory };
  }
}
