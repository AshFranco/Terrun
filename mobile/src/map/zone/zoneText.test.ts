import type { ZoneDetail } from '@/api';

import {
  formatZoneDate,
  isConquestPending,
  showsConqueredBadge,
  zoneConquerorsText,
  zoneDrawingDescription,
  zoneMessage,
  zoneProgressText,
  zoneStatusLabel,
  zoneProgressParts,
  zoneSubtitle,
  zoneTitle,
  zoneTopEmptyText,
  zoneTopTitle,
} from './zoneText';

type ZoneFields = Pick<
  ZoneDetail,
  'status' | 'owner' | 'pointsExpireOn' | 'myProgress' | 'conqueredAt'
>;

function progress(visitedCells: number, conquestThreshold = 5): ZoneDetail['myProgress'] {
  return { cellMask: 0, visitedCells, conquestThreshold };
}

function zone(overrides: Partial<ZoneFields> = {}): ZoneFields {
  return {
    status: 'in_progress',
    owner: null,
    pointsExpireOn: null,
    myProgress: progress(3),
    conqueredAt: null,
    ...overrides,
  };
}

const ana = { id: 'u-ana', handle: 'ana_corre', points: 42 };
const me = { id: 'u-me', handle: 'jorge', points: 42 };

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

describe('progress and subtitle', () => {
  it('counts the visited cells out of 7', () => {
    expect(zoneProgressText({ myProgress: progress(3) })).toBe('3 de 7 celdas');
  });

  it('says "Llevas" once the runner has visited a cell, and only the count before', () => {
    expect(zoneSubtitle({ myProgress: progress(3) })).toBe('Llevas · 3 de 7 celdas');
    expect(zoneSubtitle({ myProgress: progress(0) })).toBe('0 de 7 celdas');
  });

  it('splits the approved progress text around the count without changing it', () => {
    const parts = zoneProgressParts({ myProgress: progress(3) });
    expect(parts).toEqual({ before: '', count: '3', after: ' de 7 celdas' });
    expect(parts.before + parts.count + parts.after).toBe(
      zoneProgressText({ myProgress: progress(3) }),
    );
  });
});

describe('pending conquest and the "Conquistada" badge', () => {
  it('is pending when the runner has the API threshold but the server has no conquest yet', () => {
    expect(isConquestPending(zone({ myProgress: progress(5) }))).toBe(true);
    expect(isConquestPending(zone({ myProgress: progress(4) }))).toBe(false);
    expect(
      isConquestPending(zone({ myProgress: progress(5), conqueredAt: '2026-11-28T15:00:00Z' })),
    ).toBe(false);
    expect(isConquestPending(zone({ status: 'owned_by_other', myProgress: progress(6) }))).toBe(
      false,
    );
  });

  it('uses the threshold from the API, never a fixed 5', () => {
    expect(isConquestPending(zone({ myProgress: progress(5, 6) }))).toBe(false);
    expect(isConquestPending(zone({ myProgress: progress(6, 6) }))).toBe(true);
    expect(isConquestPending(zone({ myProgress: progress(4, 4) }))).toBe(true);
  });

  it('shows the badge once a conquest is recorded or the threshold is reached', () => {
    const conqueredAt = '2026-11-20T15:00:00Z';
    expect(
      showsConqueredBadge(
        zone({ status: 'owned_by_me', owner: me, myProgress: progress(6), conqueredAt }),
      ),
    ).toBe(true);
    expect(
      showsConqueredBadge(
        zone({ status: 'owned_by_other', owner: ana, myProgress: progress(2), conqueredAt }),
      ),
    ).toBe(true);
    expect(
      showsConqueredBadge(
        zone({ status: 'owned_by_other', owner: ana, myProgress: progress(6, 6) }),
      ),
    ).toBe(true);
  });

  it('hides the badge before the threshold, while pending, and in "conquered" (the title says it)', () => {
    expect(showsConqueredBadge(zone({ myProgress: progress(4) }))).toBe(false);
    expect(showsConqueredBadge(zone({ myProgress: progress(5) }))).toBe(false);
    expect(
      showsConqueredBadge(
        zone({ status: 'conquered', myProgress: progress(5), conqueredAt: '2026-11-20T15:00:00Z' }),
      ),
    ).toBe(false);
    expect(
      showsConqueredBadge(
        zone({ status: 'owned_by_other', owner: ana, myProgress: progress(4, 6) }),
      ),
    ).toBe(false);
  });
});

describe('title by state', () => {
  it('labels every status, naming the owner when it is someone else', () => {
    expect(zoneStatusLabel({ status: 'free', owner: null })).toBe('Zona libre');
    expect(zoneStatusLabel({ status: 'in_progress', owner: null })).toBe('En progreso');
    expect(zoneStatusLabel({ status: 'conquered', owner: null })).toBe('Conquistada');
    expect(zoneStatusLabel({ status: 'owned_by_me', owner: me })).toBe('La dominas');
    expect(zoneStatusLabel({ status: 'owned_by_other', owner: ana })).toBe('La domina @ana_corre');
  });

  it('keeps "En progreso" while the conquest is pending', () => {
    expect(zoneTitle(zone({ myProgress: progress(5) }))).toBe('En progreso');
    expect(zoneTitle(zone({ status: 'free', myProgress: progress(5) }))).toBe('En progreso');
  });

  it('describes the 7-cell component for screen readers with the title', () => {
    expect(zoneDrawingDescription(zone())).toBe('3 de 7 celdas visitadas. Estado: En progreso.');
  });
});

describe('message by state', () => {
  it('free: how to conquer it, with the API threshold, and that nobody owns it', () => {
    expect(zoneMessage(zone({ status: 'free', myProgress: progress(0, 6) }))).toBe(
      'Recorre 6 de sus 7 celdas para conquistarla. Nadie domina esta zona todavía.',
    );
  });

  it('in progress: the cells left, in plural and singular', () => {
    expect(zoneMessage(zone({ myProgress: progress(3) }))).toBe(
      'Te faltan 2 celdas para conquistarla. Nadie domina esta zona todavía.',
    );
    expect(zoneMessage(zone({ myProgress: progress(4) }))).toBe(
      'Te falta 1 celda para conquistarla. Nadie domina esta zona todavía.',
    );
    expect(zoneMessage(zone({ myProgress: progress(3, 6) }))).toBe(
      'Te faltan 3 celdas para conquistarla. Nadie domina esta zona todavía.',
    );
  });

  it('pending conquest: only the pending text', () => {
    expect(zoneMessage(zone({ myProgress: progress(5) }))).toBe(
      'Ya tienes las celdas. Tu conquista aparece al terminar de procesar la carrera.',
    );
  });

  it('conquered: when it was conquered and how to own it', () => {
    expect(
      zoneMessage(
        zone({ status: 'conquered', myProgress: progress(6), conqueredAt: '2026-11-28T15:00:00Z' }),
      ),
    ).toBe('La conquistaste el 28 nov 2026. Nadie la domina. Recórrela otra vez para dominarla.');
  });

  it('owned by me: the points and when the oldest ones expire', () => {
    const owned = zone({
      status: 'owned_by_me',
      owner: me,
      myProgress: progress(6),
      conqueredAt: '2026-11-20T15:00:00Z',
    });
    expect(zoneMessage({ ...owned, pointsExpireOn: '2026-12-19' })).toBe(
      'La dominas con 42 puntos. Tus puntos más antiguos vencen el 19 dic 2026.',
    );
    expect(zoneMessage(owned)).toBe('La dominas con 42 puntos.');
  });

  it('owned by another runner: who, and the cells left when the runner has not conquered it', () => {
    expect(
      zoneMessage(zone({ status: 'owned_by_other', owner: ana, myProgress: progress(4) })),
    ).toBe(
      '@ana_corre la domina con 42 puntos. Suma más para dominarla tú. Te falta 1 celda para conquistarla.',
    );
    expect(
      zoneMessage(zone({ status: 'owned_by_other', owner: ana, myProgress: progress(0) })),
    ).toBe('@ana_corre la domina con 42 puntos. Suma más para dominarla tú.');
    expect(
      zoneMessage(
        zone({
          status: 'owned_by_other',
          owner: ana,
          myProgress: progress(6),
          conqueredAt: '2026-11-20T15:00:00Z',
        }),
      ),
    ).toBe('@ana_corre la domina con 42 puntos. Suma más para dominarla tú.');
  });
});

describe('conquerors and top', () => {
  it('counts conquerors in singular and plural, and hides the line when there are none', () => {
    expect(zoneConquerorsText({ totalConquerors: 0 })).toBeNull();
    expect(zoneConquerorsText({ totalConquerors: 1 })).toBe('1 persona la ha conquistado.');
    expect(zoneConquerorsText({ totalConquerors: 12 })).toBe('12 personas la han conquistado.');
  });

  it('takes the ownership window from the settings and falls back without a number', () => {
    expect(zoneTopTitle(30)).toBe('Quienes más corren aquí · últimos 30 días');
    expect(zoneTopTitle(undefined)).toBe('Quienes más corren aquí');
    expect(zoneTopEmptyText(14)).toBe(
      'Nadie ha corrido aquí en 14 días. Corre una calle de esta zona.',
    );
    expect(zoneTopEmptyText(undefined)).toBe(
      'Nadie ha corrido aquí todavía. Corre una calle de esta zona.',
    );
  });
});
