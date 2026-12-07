import type { components } from '@/api/schema';
import type { ColorPalette } from '@/theme';

export type ZoneStatus = components['schemas']['ZoneStatus'];

/**
 * How the zone outline is drawn for each status, so no state relies on color alone (D-52):
 * in progress = dashed, mine = dots, someone else's = stripes. See the P-13 wireframe in
 * `docs/producto/wireframes/P-13-detalle-de-zona.md`.
 */
export type ZoneOutlineStyle = {
  stroke: string;
  strokeWidth: number;
  dashed: boolean;
  /** Small dots around the outline: the zone is owned by the current runner. */
  dots: boolean;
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
        stripes: false,
      };
    case 'owned_by_me':
      return {
        stroke: colors.territory.own,
        strokeWidth: 3,
        dashed: false,
        dots: true,
        stripes: false,
      };
    case 'owned_by_other':
      return {
        stroke: colors.territory.other,
        strokeWidth: 3,
        dashed: false,
        dots: false,
        stripes: true,
      };
    case 'conquered':
      // Proposal pending Diana's review (wireframe open point 2): D-52 does not define it.
      return {
        stroke: colors.territory.own,
        strokeWidth: 3,
        dashed: false,
        dots: false,
        stripes: false,
      };
    case 'free':
      return {
        stroke: colors.territory.free,
        strokeWidth: 1.5,
        dashed: false,
        dots: false,
        stripes: false,
      };
  }
}
