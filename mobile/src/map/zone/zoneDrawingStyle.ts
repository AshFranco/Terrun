import type { components } from '@/api/schema';
import type { ColorPalette } from '@/theme';

export type ZoneStatus = components['schemas']['ZoneStatus'];

/**
 * How the zone outline is drawn for each status, so no state relies on color alone (D-52, D-62):
 * in progress = dashed, conquered by me = dots, owned by me = double border and clock,
 * someone else's = stripes, free = thin line. See `docs/producto/marca/FE-DE-ERRATAS.md` and the
 * P-13 wireframe in `docs/producto/wireframes/P-13-detalle-de-zona.md`.
 */
export type ZoneOutlineStyle = {
  stroke: string;
  strokeWidth: number;
  dashed: boolean;
  /** Small dots around the outline: the current runner conquered the zone (5 of 7). */
  dots: boolean;
  /** A second, inner outline: the current runner owns the zone (last 30 days). */
  doubleBorder: boolean;
  /** A clock badge next to the zone: ownership lasts while the runner keeps the lead. */
  clock: boolean;
  /** Diagonal stripes inside the zone: another runner owns it. */
  stripes: boolean;
};

export function zoneOutlineStyle(status: ZoneStatus, colors: ColorPalette): ZoneOutlineStyle {
  switch (status) {
    case 'in_progress':
      return {
        stroke: colors.territory.progress,
        strokeWidth: 2,
        dashed: true,
        dots: false,
        doubleBorder: false,
        clock: false,
        stripes: false,
      };
    case 'owned_by_me':
      return {
        stroke: colors.territory.own,
        strokeWidth: 3,
        dashed: false,
        dots: false,
        doubleBorder: true,
        clock: true,
        stripes: false,
      };
    case 'owned_by_other':
      return {
        stroke: colors.territory.other,
        strokeWidth: 3,
        dashed: false,
        dots: false,
        doubleBorder: false,
        clock: false,
        stripes: true,
      };
    case 'conquered':
      // D-62 (pending Diana's approval): conquered and nobody owns it.
      return {
        stroke: colors.territory.own,
        strokeWidth: 3,
        dashed: false,
        dots: true,
        doubleBorder: false,
        clock: false,
        stripes: false,
      };
    case 'free':
      return {
        stroke: colors.territory.free,
        strokeWidth: 1.5,
        dashed: false,
        dots: false,
        doubleBorder: false,
        clock: false,
        stripes: false,
      };
  }
}
