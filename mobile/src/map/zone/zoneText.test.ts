import type { ZoneDetail } from '@/api';

import {
  formatZoneDate,
  zoneConquerorsText,
  zoneProgressHint,
  zoneProgressText,
  zoneStateMessage,
  zoneStatusLabel,
  zoneTopEmptyText,
  zoneTopTitle,
} from './zoneText';

function progress(visitedCells: number, conquestThreshold = 5): ZoneDetail['myProgress'] {
  return { cellMask: 0, visitedCells, conquestThreshold };
}

describe('formatZoneDate', () => {
  it('shows a calendar day as that same day, never the day before in UTC−4', () => {
    expect(formatZoneDate('2026-12-19')).toBe('19 dic 2026');
    expect(formatZoneDate('2027-01-01')).toBe('1 ene 2027');
  });

  it('shows an instant as a local day', () => {
    // 15:00 UTC is still the same calendar day in Santo Domingo (UTC−4).
    expect(formatZoneDate('2026-11-28T15:00:00Z')).toBe('28 nov 2026');
  });

  it('returns unreadable values as they came instead of failing', () => {
    expect(formatZoneDate('mañana')).toBe('mañana');
  });
});

describe('progress texts', () => {
  it('counts the visited sub-cells out of 7', () => {
    expect(zoneProgressText({ myProgress: progress(3) })).toBe('3 de 7 sub-celdas');
  });

  it('uses the conquest threshold from the API, never a fixed 5', () => {
    expect(zoneProgressHint({ myProgress: progress(0, 6), conqueredAt: null })).toBe(
      'Recorre 6 de sus 7 sub-celdas para conquistarla.',
    );
    expect(zoneProgressHint({ myProgress: progress(3, 6), conqueredAt: null })).toBe(
      'Te faltan 3 para conquistarla.',
    );
  });

  it('uses the singular when one sub-cell is missing', () => {
    expect(zoneProgressHint({ myProgress: progress(4), conqueredAt: null })).toBe(
      'Te falta 1 para conquistarla.',
    );
  });

  it('says when it was conquered once there is a conquest', () => {
    expect(zoneProgressHint({ myProgress: progress(6), conqueredAt: '2026-11-28T15:00:00Z' })).toBe(
      'La conquistaste el 28 nov 2026.',
    );
  });
});

describe('state texts', () => {
  const owner = { id: 'u-ana', handle: 'ana_corre', points: 42 };

  it('labels every status, naming the owner when it is someone else', () => {
    expect(zoneStatusLabel({ status: 'free', owner: null })).toBe('Zona libre');
    expect(zoneStatusLabel({ status: 'in_progress', owner: null })).toBe('En progreso');
    expect(zoneStatusLabel({ status: 'conquered', owner: null })).toBe('Conquistada');
    expect(zoneStatusLabel({ status: 'owned_by_me', owner })).toBe('La dominas');
    expect(zoneStatusLabel({ status: 'owned_by_other', owner })).toBe('La domina @ana_corre');
  });

  it('tells the owner when their oldest points expire', () => {
    expect(zoneStateMessage({ status: 'owned_by_me', owner, pointsExpireOn: '2026-12-19' })).toBe(
      'Tienes 42 puntos. Tus puntos más antiguos vencen el 19 dic 2026.',
    );
    expect(zoneStateMessage({ status: 'owned_by_me', owner, pointsExpireOn: null })).toBe(
      'Tienes 42 puntos.',
    );
  });

  it('tells how to take the zone from another runner', () => {
    expect(zoneStateMessage({ status: 'owned_by_other', owner, pointsExpireOn: null })).toBe(
      '@ana_corre tiene 42 puntos. Supéralo para quitársela.',
    );
  });

  it('says nobody owns a free, in-progress or conquered zone', () => {
    for (const status of ['free', 'in_progress'] as const) {
      expect(zoneStateMessage({ status, owner: null, pointsExpireOn: null })).toBe(
        'Nadie domina esta zona todavía.',
      );
    }
    expect(zoneStateMessage({ status: 'conquered', owner: null, pointsExpireOn: null })).toBe(
      'Nadie la domina. Suma puntos para dominarla.',
    );
  });

  it('counts conquerors in singular and plural, and hides the line when there are none', () => {
    expect(zoneConquerorsText({ totalConquerors: 0 })).toBeNull();
    expect(zoneConquerorsText({ totalConquerors: 1 })).toBe('1 corredor la ha conquistado.');
    expect(zoneConquerorsText({ totalConquerors: 12 })).toBe('12 corredores la han conquistado.');
  });
});

describe('top texts', () => {
  it('takes the ownership window from the settings and falls back without a number', () => {
    expect(zoneTopTitle(30)).toBe('Más activos en los últimos 30 días');
    expect(zoneTopTitle(undefined)).toBe('Más activos');
    expect(zoneTopEmptyText(14)).toBe(
      'Nadie ha corrido aquí en los últimos 14 días. Sé el primero.',
    );
    expect(zoneTopEmptyText(undefined)).toBe('Nadie ha corrido aquí todavía. Sé el primero.');
  });
});
