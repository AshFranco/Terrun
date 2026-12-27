import { ApiError, NetworkError } from '@/api';

import {
  buildCreateActivityRequest,
  classifyUploadError,
  computeBackoffMs,
  computeNextRetryAt,
  LocalPayloadValidationError,
  UPLOAD_BACKOFF_MS,
} from './uploadPolicy';
import type { UploadRecordedPoint, UploadStoredRecording } from './uploadTypes';

const CLIENT_ID = '01937c6a-3400-7000-8000-000000000001';
const USER_ID = '01937c6a-1111-7000-8000-000000000001';
const SHOE_ID = '01937c6a-9999-7000-8000-000000000001';

const T0 = Date.UTC(2026, 11, 26, 10, 0, 0);
const T1 = T0 + 15_000;
const T2 = T0 + 30_000;

function makeRecording(
  overrides: Partial<UploadStoredRecording['session']> = {},
): UploadStoredRecording {
  return {
    clientId: CLIENT_ID,
    userId: USER_ID,
    session: {
      state: 'finished',
      startedAt: T0,
      endedAt: T2,
      distanceM: 120,
      ...overrides,
    },
  };
}

function makePoints(): UploadRecordedPoint[] {
  return [
    {
      seq: 0,
      segment: 0,
      recordedAt: T0,
      lat: 18.47,
      lon: -69.94,
      altitudeM: 22,
      accuracyM: 6,
      speedMps: 3.1,
    },
    {
      seq: 1,
      segment: 0,
      recordedAt: T1,
      lat: 18.4704,
      lon: -69.9403,
      altitudeM: null,
      accuracyM: 5,
      speedMps: 3.2,
    },
  ];
}

describe('uploadPolicy (CTZ-34, LLD §5.1, D-34)', () => {
  it('follows the LLD §5.1 exponential backoff schedule: 5 s, 30 s, 2 min, 10 min (capped)', () => {
    expect(UPLOAD_BACKOFF_MS).toEqual([5_000, 30_000, 120_000, 600_000]);
    expect(computeBackoffMs(1)).toBe(5_000);
    expect(computeBackoffMs(2)).toBe(30_000);
    expect(computeBackoffMs(3)).toBe(120_000);
    expect(computeBackoffMs(4)).toBe(600_000);
    expect(computeBackoffMs(8)).toBe(600_000);
  });

  it('honors Retry-After from 429 RATE_LIMITED when longer than exponential backoff', () => {
    const now = 1_000_000;
    expect(computeNextRetryAt(1, now, 45)).toBe(now + 45_000);
    expect(computeNextRetryAt(3, now, 10)).toBe(now + 120_000);
    expect(computeNextRetryAt(1, now, null)).toBe(now + 5_000);
  });

  it('classifies network/5xx/429 as retryable, 401/403 as auth_required, and 4xx business rejections as permanent', () => {
    expect(classifyUploadError(new NetworkError()).kind).toBe('retryable');
    expect(
      classifyUploadError(new ApiError({ status: 503, code: 'SERVICE_UNAVAILABLE' })).kind,
    ).toBe('retryable');
    expect(
      classifyUploadError(
        new ApiError({ status: 429, code: 'RATE_LIMITED', retryAfterSeconds: 60 }),
      ),
    ).toMatchObject({ kind: 'retryable', code: 'RATE_LIMITED', retryAfterSeconds: 60 });

    expect(classifyUploadError(new ApiError({ status: 401, code: 'INVALID_TOKEN' })).kind).toBe(
      'auth_required',
    );
    expect(
      classifyUploadError(new ApiError({ status: 403, code: 'EMAIL_NOT_VERIFIED' })).kind,
    ).toBe('auth_required');

    expect(classifyUploadError(new ApiError({ status: 409, code: 'ACTIVITY_OVERLAP' })).kind).toBe(
      'permanent',
    );
    expect(classifyUploadError(new ApiError({ status: 413, code: 'PAYLOAD_TOO_LARGE' })).kind).toBe(
      'permanent',
    );
    expect(classifyUploadError(new ApiError({ status: 400, code: 'VALIDATION_ERROR' })).kind).toBe(
      'permanent',
    );
    expect(classifyUploadError(new LocalPayloadValidationError('bad points')).kind).toBe(
      'permanent',
    );
  });

  it('builds a valid CreateActivityRequest matching backend ActivityValidators', () => {
    const payload = buildCreateActivityRequest({
      recording: makeRecording(),
      points: makePoints(),
      activityType: 'run',
      shoeId: SHOE_ID,
      device: 'android 35',
      appVersion: '0.1.0',
    });

    expect(payload).toEqual({
      clientId: CLIENT_ID,
      type: 'run',
      startedAt: new Date(T0).toISOString(),
      endedAt: new Date(T2).toISOString(),
      shoeId: SHOE_ID,
      device: 'android 35',
      appVersion: '0.1.0',
      points: [
        {
          seq: 0,
          segment: 0,
          recordedAt: new Date(T0).toISOString(),
          lat: 18.47,
          lon: -69.94,
          altitudeM: 22,
          accuracyM: 6,
          speedMps: 3.1,
        },
        {
          seq: 1,
          segment: 0,
          recordedAt: new Date(T1).toISOString(),
          lat: 18.4704,
          lon: -69.9403,
          altitudeM: null,
          accuracyM: 5,
          speedMps: 3.2,
        },
      ],
    });
  });

  it('sanitizes negative OS speed/accuracy to null and caps device/appVersion length', () => {
    const points = makePoints();
    points[0]!.speedMps = -1;
    points[0]!.accuracyM = -5;

    const payload = buildCreateActivityRequest({
      recording: makeRecording(),
      points,
      activityType: 'walk',
      shoeId: 'not-a-uuid',
      device: 'x'.repeat(200),
      appVersion: '1'.repeat(60),
    });

    expect(payload.points![0]!.speedMps).toBeNull();
    expect(payload.points![0]!.accuracyM).toBeNull();
    expect(payload.shoeId).toBeNull();
    expect(payload.device?.length).toBe(100);
    expect(payload.appVersion?.length).toBe(32);
  });

  it('rejects unfinished runs, fewer than 2 points, invalid timestamps, or out-of-order seq/segment', () => {
    expect(() =>
      buildCreateActivityRequest({
        recording: makeRecording({ state: 'recording' }),
        points: makePoints(),
        activityType: 'run',
      }),
    ).toThrow(LocalPayloadValidationError);

    expect(() =>
      buildCreateActivityRequest({
        recording: makeRecording(),
        points: [makePoints()[0]!],
        activityType: 'run',
      }),
    ).toThrow(LocalPayloadValidationError);

    expect(() =>
      buildCreateActivityRequest({
        recording: makeRecording({ endedAt: T0 }),
        points: makePoints(),
        activityType: 'run',
      }),
    ).toThrow(LocalPayloadValidationError);

    const outOfRange = makePoints();
    outOfRange[1]!.recordedAt = T2 + 1000;
    expect(() =>
      buildCreateActivityRequest({
        recording: makeRecording(),
        points: outOfRange,
        activityType: 'run',
      }),
    ).toThrow(LocalPayloadValidationError);

    const badSeq = makePoints();
    badSeq[1]!.seq = 0;
    expect(() =>
      buildCreateActivityRequest({
        recording: makeRecording(),
        points: badSeq,
        activityType: 'run',
      }),
    ).toThrow(LocalPayloadValidationError);

    const badSegment = makePoints();
    badSegment[0]!.segment = 2;
    badSegment[1]!.segment = 1;
    expect(() =>
      buildCreateActivityRequest({
        recording: makeRecording(),
        points: badSegment,
        activityType: 'run',
      }),
    ).toThrow(LocalPayloadValidationError);
  });
});
