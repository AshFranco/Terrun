import type { ZoneEvent } from '@/api';

import {
  ZONE_HISTORY_ROWS,
  visibleZoneEvents,
  zoneEventPoints,
  zoneEventText,
  type OwnershipEvent,
} from './zoneHistoryText';

const ME = { id: 'me', handle: 'jorge' };
const ANA = { id: 'ana', handle: 'ana_corre' };
const MARTA = { id: 'marta', handle: 'marta' };

function event(
  type: ZoneEvent['type'],
  user: ZoneEvent['user'],
  previousOwner: ZoneEvent['user'] = null,
  points = 10,
): OwnershipEvent {
  return {
    type,
    user,
    previousOwner,
    points,
    occurredAt: '2026-12-28T15:00:00Z',
  } as OwnershipEvent;
}

describe('zone history texts (CTZ-54, RF-22)', () => {
  it.each([
    ['te robó', event('stolen', ANA, ME), '@ana_corre te robó la zona.'],
    ['robaste', event('stolen', ME, MARTA), 'Le robaste la zona a @marta.'],
    ['entre otros', event('stolen', ANA, MARTA), '@ana_corre le robó la zona a @marta.'],
    ['defiendes', event('defended', ME), 'Defendiste la zona.'],
    ['defiende otro', event('defended', MARTA), '@marta defendió la zona.'],
    ['tomas', event('ownership_gained', ME), 'Tomaste el dominio.'],
    ['toma otro', event('ownership_gained', MARTA), '@marta tomó el dominio.'],
    ['pierdes', event('lost_inactivity', null, ME), 'Perdiste el dominio.'],
    ['pierde otro', event('lost_inactivity', null, MARTA), '@marta perdió el dominio.'],
  ])('%s', (_name, item, expected) => {
    expect(zoneEventText(item, ME.id)).toBe(expected);
  });

  it('says «un corredor» when the API does not send the person', () => {
    expect(zoneEventText(event('stolen', null, ME), ME.id)).toBe('Un corredor te robó la zona.');
    expect(zoneEventText(event('stolen', ME, null), ME.id)).toBe(
      'Le robaste la zona a un corredor.',
    );
    expect(zoneEventText(event('lost_inactivity', null, null), ME.id)).toBe(
      'Un corredor perdió el dominio.',
    );
  });

  it('never takes a missing person for the runner while the session has no user', () => {
    expect(zoneEventText(event('defended', null), undefined)).toBe('Un corredor defendió la zona.');
  });

  it('shows the points except when the ownership was lost', () => {
    expect(zoneEventPoints(event('stolen', ANA, ME, 42))).toBe('42 pts');
    expect(zoneEventPoints(event('lost_inactivity', null, ME, 0))).toBeNull();
  });
});

describe('visibleZoneEvents', () => {
  it('keeps only the newest of several defenses in a row by the same runner', () => {
    const newest = event('defended', MARTA, null, 30);
    const rows = visibleZoneEvents([
      newest,
      event('defended', MARTA, null, 20),
      event('defended', ANA, null, 15),
      event('stolen', ANA, MARTA, 12),
      event('defended', MARTA, null, 9),
    ]);
    expect(rows.map((row) => row.points)).toEqual([30, 15, 12, 9]);
    expect(rows[0]).toBe(newest);
  });

  it('does not group defenses of unknown runners, which could be different people', () => {
    expect(visibleZoneEvents([event('defended', null), event('defended', null)])).toHaveLength(2);
  });

  it('groups before cutting, and ignores crowns and unknown types', () => {
    const rows = visibleZoneEvents([
      event('ruler_gained' as ZoneEvent['type'], ANA),
      ...Array.from({ length: 10 }, () => event('defended', ANA)),
      ...Array.from({ length: 6 }, () => event('stolen', ANA, MARTA)),
    ]);
    expect(rows).toHaveLength(ZONE_HISTORY_ROWS);
    expect(rows.map((row) => row.type)).toEqual([
      'defended',
      'stolen',
      'stolen',
      'stolen',
      'stolen',
    ]);
  });
});
