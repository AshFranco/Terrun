import { es } from '@/i18n';
import type { ActivityResponse } from '@/api';
import { formatActivityDateTime } from '@/utils';

import {
  activityToEditValues,
  buildActivityPatch,
  validateActivityEdit,
  ACTIVITY_DESCRIPTION_MAX_LENGTH,
  ACTIVITY_TITLE_MAX_LENGTH,
} from './editForm';
import { buildHistoryFilters } from './filters';
import { activityDisplayTitle, activityStatusReasonMessage } from './labels';

function makeActivity(overrides?: Partial<ActivityResponse>): ActivityResponse {
  return {
    id: '3f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e01',
    owner: { id: '01937c6a-4444-7000-8000-000000000004', displayName: 'Rowlis', handle: 'rowlis' },
    isOwner: true,
    type: 'run',
    title: 'Rodaje suave',
    description: 'Piernas pesadas',
    visibility: 'public',
    status: 'processed',
    statusReason: null,
    startedAt: '2026-12-01T10:00:00Z',
    endedAt: '2026-12-01T10:30:00Z',
    elapsedTimeS: 1800,
    movingTimeS: 1750,
    distanceM: 5230.4,
    avgPaceSPerKm: 335,
    maxSpeedMps: 4.2,
    elevationGainM: 31,
    elevationLossM: 28,
    calories: 340,
    newZones: 1,
    xpEarned: 120,
    shoeId: null,
    device: null,
    appVersion: null,
    createdAt: '2026-12-01T10:31:00Z',
    processedAt: '2026-12-01T10:31:05Z',
    territory: null,
    kudosCount: 0,
    commentCount: 0,
    hasMyKudos: false,
    ...overrides,
  };
}

describe('buildHistoryFilters (P-10, LLD §3.3)', () => {
  it('sends the game-calendar midnights: from inclusive, to exclusive after the last typed day', () => {
    const built = buildHistoryFilters({
      type: 'run',
      fromText: '2026-12-01',
      toText: '2026-12-02',
    });

    expect(built.errors).toEqual({});
    expect(built.filters).toEqual({
      type: 'run',
      from: '2026-12-01T04:00:00.000Z',
      to: '2026-12-03T04:00:00.000Z',
    });
  });

  it('returns no filters when nothing is typed and rolls the exclusive day over month ends', () => {
    expect(buildHistoryFilters({ type: null, fromText: ' ', toText: '' }).filters).toEqual({});
    expect(buildHistoryFilters({ type: null, fromText: '', toText: '2026-12-31' }).filters.to).toBe(
      '2027-01-01T04:00:00.000Z',
    );
  });

  it('rejects malformed, impossible and reversed dates without building a query', () => {
    const malformed = buildHistoryFilters({ type: 'walk', fromText: '1/12/2026', toText: '' });
    expect(malformed.errors.from).toBe(es.activities.filters.dateFormatError);
    expect(malformed.filters).toEqual({});

    const impossible = buildHistoryFilters({ type: null, fromText: '', toText: '2026-02-30' });
    expect(impossible.errors.to).toBe(es.activities.filters.dateFormatError);

    const reversed = buildHistoryFilters({
      type: null,
      fromText: '2026-12-10',
      toText: '2026-12-01',
    });
    expect(reversed.errors.to).toBe(es.activities.filters.dateRangeError);
  });
});

describe('activity edit form (P-12, LLD §3.3 PATCH)', () => {
  it('builds an empty patch when nothing changed', () => {
    const activity = makeActivity();
    expect(buildActivityPatch(activity, activityToEditValues(activity))).toEqual({});
  });

  it('sends only changed fields and explicit null when optional text is cleared', () => {
    const activity = makeActivity();
    const values = {
      ...activityToEditValues(activity),
      title: '   ',
      description: 'Mejor de lo esperado',
      type: 'jog' as const,
      visibility: 'private' as const,
    };

    expect(buildActivityPatch(activity, values)).toEqual({
      title: null,
      description: 'Mejor de lo esperado',
      type: 'jog',
      visibility: 'private',
    });
  });

  it('treats a missing title as an unchanged empty field instead of patching it', () => {
    const activity = makeActivity({ title: null, description: null });
    expect(buildActivityPatch(activity, activityToEditValues(activity))).toEqual({});
  });

  it('validates the title (80) and description (500) limits from the backend', () => {
    const values = activityToEditValues(makeActivity());

    expect(validateActivityEdit(values)).toEqual({});

    const errors = validateActivityEdit({
      ...values,
      title: 'x'.repeat(ACTIVITY_TITLE_MAX_LENGTH + 1),
      description: 'y'.repeat(ACTIVITY_DESCRIPTION_MAX_LENGTH + 1),
    });
    expect(errors.title).toBe(es.activities.edit.validation.titleTooLong);
    expect(errors.description).toBe(es.activities.edit.validation.descriptionTooLong);
  });
});

describe('activity labels and dates', () => {
  it('maps known status reasons and falls back to a generic message for unknown ones', () => {
    expect(activityStatusReasonMessage('anticheat')).toBe(es.activities.statusReason.anticheat);
    expect(activityStatusReasonMessage('too_short')).toBe(es.activities.statusReason.too_short);
    expect(activityStatusReasonMessage('something_new')).toBe(es.activities.statusReason.unknown);
    expect(activityStatusReasonMessage(null)).toBe(es.activities.statusReason.unknown);
  });

  it('shows the title or builds a default one from type and date', () => {
    const startedAt = new Date(2026, 11, 2, 18, 5).toISOString();

    expect(activityDisplayTitle({ title: '  Mi salida  ', type: 'run', startedAt })).toBe(
      'Mi salida',
    );
    expect(activityDisplayTitle({ title: null, type: 'walk', startedAt })).toBe(
      'Caminata del 2 dic 2026 · 18:05',
    );
  });

  it('formats local date and time and tolerates invalid input', () => {
    const iso = new Date(2026, 0, 9, 6, 7).toISOString();

    expect(formatActivityDateTime(iso)).toBe('9 ene 2026 · 06:07');
    expect(formatActivityDateTime('not-a-date')).toBe(es.activities.noValue);
  });
});
