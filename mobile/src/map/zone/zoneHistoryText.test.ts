import type { ZoneEvent, ZoneEventRunner } from '@/api';

import {
  ZONE_HISTORY_ROWS,
  zoneHistoryPoints,
  zoneHistoryRows,
  zoneHistoryText,
  type ZoneHistoryEvent,
} from './zoneHistoryText';

const ME: ZoneEventRunner = { id: 'me', handle: 'jorge' };
const ANA: ZoneEventRunner = { id: 'ana', handle: 'ana_corre' };
const PEDRO: ZoneEventRunner = { id: 'pedro', handle: 'pedro' };

function event(
  type: ZoneEvent['type'],
  user: ZoneEventRunner | null,
  previousOwner: ZoneEventRunner | null = null,
  points = 10,
): ZoneHistoryEvent {
  return {
    type,
    user,
    previousOwner,
    points,
    occurredAt: '2026-12-28T15:00:00Z',
  } as ZoneHistoryEvent;
}

describe('zone history texts (CTZ-54, approved on 30/12)', () => {
  it.each([
    ['stolen from me', event('stolen', ANA, ME), '@ana_corre te robó la zona.'],
    ['stolen by me', event('stolen', ME, PEDRO), 'Le robaste la zona a @pedro.'],
    ['stolen between others', event('stolen', ANA, PEDRO), '@ana_corre le robó la zona a @pedro.'],
    ['defended by me', event('defended', ME), 'Defendiste la zona.'],
    ['defended by another', event('defended', ANA), '@ana_corre defendió la zona.'],
    ['gained by me', event('ownership_gained', ME), 'Tomaste el dominio.'],
    ['gained by another', event('ownership_gained', ANA), '@ana_corre tomó el dominio.'],
    ['lost by me', event('lost_inactivity', null, ME, 0), 'Perdiste el dominio.'],
    ['lost by another', event('lost_inactivity', null, ANA, 0), '@ana_corre perdió el dominio.'],
  ])('%s', (_name, zoneEvent, expected) => {
    expect(zoneHistoryText(zoneEvent, 'me')).toBe(expected);
  });

  it('says «un corredor» when the profile no longer exists', () => {
    expect(zoneHistoryText(event('stolen', null, ME), 'me')).toBe('Un corredor te robó la zona.');
    expect(zoneHistoryText(event('stolen', ME, null), 'me')).toBe(
      'Le robaste la zona a un corredor.',
    );
    expect(zoneHistoryText(event('stolen', null, null), 'me')).toBe(
      'Un corredor le robó la zona a un corredor.',
    );
    expect(zoneHistoryText(event('lost_inactivity', null, null, 0), 'me')).toBe(
      'Un corredor perdió el dominio.',
    );
  });

  it('never takes a missing profile for the runner when the session has no user', () => {
    expect(zoneHistoryText(event('defended', null), undefined)).toBe(
      'Un corredor defendió la zona.',
    );
  });

  it('shows the total of the ruler, and nothing once the zone has no ruler', () => {
    expect(zoneHistoryPoints(event('stolen', ANA, ME, 42))).toBe('42 pts');
    expect(zoneHistoryPoints(event('lost_inactivity', null, ME, 0))).toBeNull();
  });
});

describe('zone history rows', () => {
  it('keeps only the most recent of several defenses in a row, without adding points', () => {
    const rows = zoneHistoryRows([
      event('defended', ANA, null, 25),
      event('defended', ANA, null, 20),
      event('defended', ANA, null, 15),
      event('stolen', ANA, ME, 12),
      event('defended', ME, null, 9),
    ]);

    expect(rows.map((row) => [row.type, row.points])).toEqual([
      ['defended', 25],
      ['stolen', 12],
      ['defended', 9],
    ]);
  });

  it('does not group defenses of different runners or separated by another event', () => {
    expect(zoneHistoryRows([event('defended', ANA), event('defended', PEDRO)])).toHaveLength(2);
    expect(
      zoneHistoryRows([event('defended', ANA), event('stolen', ANA, ME), event('defended', ANA)]),
    ).toHaveLength(3);
  });

  it('groups before cutting, so a long streak does not hide the theft', () => {
    const streak = Array.from({ length: 12 }, () => event('defended', ANA));
    expect(zoneHistoryRows([...streak, event('stolen', ANA, ME)]).map((row) => row.type)).toEqual([
      'defended',
      'stolen',
    ]);
  });

  it('shows at most 5 rows and ignores neighborhood crowns', () => {
    const thefts = Array.from({ length: 8 }, (_, i) =>
      event('stolen', i % 2 === 0 ? ANA : PEDRO, i % 2 === 0 ? PEDRO : ANA),
    );
    expect(zoneHistoryRows([event('ruler_gained', ANA), ...thefts])).toHaveLength(
      ZONE_HISTORY_ROWS,
    );
    expect(zoneHistoryRows([event('ruler_gained', ANA), event('ruler_lost', ANA)])).toEqual([]);
  });
});
