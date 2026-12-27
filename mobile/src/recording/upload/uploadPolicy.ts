import {
  ApiError,
  NetworkError,
  formatErrorCodeMessage,
  getUserErrorMessage,
  isKnownErrorCode,
  isValidActivityId,
  type ActivityType,
  type CreateActivityRequest,
  type GpsPointRequest,
} from '@/api';
import { t } from '@/i18n';

import type { UploadRecordedPoint, UploadStoredRecording } from './uploadTypes';

/**
 * Exponential backoff schedule for failed activity uploads (`LLD §5.1`, `RF-16`):
 * 5 s → 30 s → 2 min → 10 min (capped at 10 min for further attempts).
 */
export const UPLOAD_BACKOFF_MS: readonly number[] = [5_000, 30_000, 120_000, 600_000];

/**
 * Per-request timeout for `POST /api/v1/activities` (ms). Android React Native defaults to no
 * timeout (`0`), so without an explicit abort a hung socket would wedge the serial queue and P-08.
 * 90 s leaves headroom for a Render cold start (~60 s) plus large GPS payloads.
 */
export const UPLOAD_REQUEST_TIMEOUT_MS = 90_000;

const MIN_ACTIVITY_POINTS = 2;
const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;
const MAX_DEVICE_LENGTH = 100;
const MAX_APP_VERSION_LENGTH = 32;

const ALLOWED_ACTIVITY_TYPES: ReadonlySet<ActivityType> = new Set(['run', 'jog', 'walk']);

export type LocalPayloadValidationCode = 'LOCAL_TOO_FEW_POINTS' | 'LOCAL_INVALID_DATA';

export type UploadErrorClassification = {
  kind: 'retryable' | 'auth_required' | 'permanent';
  code: string;
  message: string;
  retryAfterSeconds: number | null;
};

/**
 * Thrown when a local recording fails client-side `ActivityValidators` invariants before upload.
 * `message` holds the English diagnostic for logs; user-facing text always comes from `es.json`
 * via `resolveUploadErrorMessage(error.code)`.
 */
export class LocalPayloadValidationError extends Error {
  readonly code: LocalPayloadValidationCode;

  constructor(message: string, code: LocalPayloadValidationCode = 'LOCAL_INVALID_DATA') {
    super(message);
    this.name = 'LocalPayloadValidationError';
    this.code = code;
  }
}

/** Thrown when `POST /api/v1/activities` exceeds `UPLOAD_REQUEST_TIMEOUT_MS`. */
export class UploadTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Activity upload timed out after ${timeoutMs} ms.`);
    this.name = 'UploadTimeoutError';
  }
}

/**
 * Resolves a localized Spanish message from `es.json` for any upload error code so raw English
 * technical details or backend strings never appear in the UI.
 */
export function resolveUploadErrorMessage(code: string | null | undefined): string {
  if (!code) {
    return t('uploadQueue.failedDefaultReason');
  }
  if (code === 'LOCAL_TOO_FEW_POINTS') {
    return t('uploadQueue.errors.tooFewPoints');
  }
  if (code === 'LOCAL_INVALID_DATA') {
    return t('uploadQueue.errors.invalidData');
  }
  if (code === 'NETWORK_ERROR' || code === 'UPLOAD_TIMEOUT') {
    return t('errors.NETWORK_ERROR');
  }
  if (isKnownErrorCode(code)) {
    return formatErrorCodeMessage(code);
  }
  return t('uploadQueue.failedDefaultReason');
}

/** Returns the backoff delay (ms) for a 1-based failed attempt number. */
export function computeBackoffMs(attempts: number): number {
  const safeAttempt = Math.max(1, Math.floor(attempts));
  const index = Math.min(safeAttempt - 1, UPLOAD_BACKOFF_MS.length - 1);
  return UPLOAD_BACKOFF_MS[index]!;
}

/**
 * Computes the next retry timestamp (ms since epoch), respecting `Retry-After` from `429`
 * responses whenever the server asks for a longer wait than our exponential backoff.
 */
export function computeNextRetryAt(
  attempts: number,
  now: number,
  retryAfterSeconds?: number | null,
): number {
  const backoffMs = computeBackoffMs(attempts);
  const serverWaitMs =
    typeof retryAfterSeconds === 'number' &&
    Number.isFinite(retryAfterSeconds) &&
    retryAfterSeconds > 0
      ? Math.ceil(retryAfterSeconds * 1000)
      : 0;
  return now + Math.max(backoffMs, serverWaitMs);
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/**
 * Classifies an upload failure so transient outages and timeouts retry with backoff, auth errors
 * pause safely without losing the run, and permanent server rejections stop retrying automatically.
 */
export function classifyUploadError(error: unknown): UploadErrorClassification {
  if (error instanceof LocalPayloadValidationError) {
    return {
      kind: 'permanent',
      code: error.code,
      message: resolveUploadErrorMessage(error.code),
      retryAfterSeconds: null,
    };
  }

  if (error instanceof UploadTimeoutError || isAbortError(error)) {
    return {
      kind: 'retryable',
      code: 'UPLOAD_TIMEOUT',
      message: resolveUploadErrorMessage('UPLOAD_TIMEOUT'),
      retryAfterSeconds: null,
    };
  }

  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) {
      return {
        kind: 'auth_required',
        code: error.code,
        message: error.userMessage,
        retryAfterSeconds: null,
      };
    }

    if (error.status === 408 || error.status === 429 || error.status >= 500) {
      return {
        kind: 'retryable',
        code: error.code,
        message: error.userMessage,
        retryAfterSeconds: error.retryAfterSeconds,
      };
    }

    // 400 VALIDATION_ERROR, 404, 409 ACTIVITY_OVERLAP, 413 PAYLOAD_TOO_LARGE, 422 BUSINESS_RULE_VIOLATION
    return {
      kind: 'permanent',
      code: error.code,
      message: error.userMessage,
      retryAfterSeconds: null,
    };
  }

  if (error instanceof NetworkError) {
    return {
      kind: 'retryable',
      code: 'NETWORK_ERROR',
      message: error.userMessage,
      retryAfterSeconds: null,
    };
  }

  return {
    kind: 'retryable',
    code: 'NETWORK_ERROR',
    message: getUserErrorMessage(error),
    retryAfterSeconds: null,
  };
}

function sanitizeOptionalText(value: string | null | undefined, maxLength: number): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return trimmed.slice(0, maxLength);
}

function sanitizeOptionalNonNegative(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  return value >= 0 ? value : null;
}

function sanitizeOptionalNumber(value: number | null): number | null {
  return value !== null && Number.isFinite(value) ? value : null;
}

export type BuildUploadPayloadInput = {
  recording: UploadStoredRecording;
  points: readonly UploadRecordedPoint[];
  activityType: ActivityType;
  shoeId?: string | null;
  device?: string | null;
  appVersion?: string | null;
};

/**
 * Builds and validates a `CreateActivityRequest` matching the backend `ActivityValidators`
 * contract (`LLD §3.3`, `D-34`) before sending it over the network.
 */
export function buildCreateActivityRequest(input: BuildUploadPayloadInput): CreateActivityRequest {
  const { recording, points, activityType } = input;

  if (!isValidActivityId(recording.clientId)) {
    throw new LocalPayloadValidationError('clientId must be a valid UUID.', 'LOCAL_INVALID_DATA');
  }

  if (!ALLOWED_ACTIVITY_TYPES.has(activityType)) {
    throw new LocalPayloadValidationError(
      'activityType must be run, jog, or walk.',
      'LOCAL_INVALID_DATA',
    );
  }

  if (recording.session.state !== 'finished') {
    throw new LocalPayloadValidationError(
      'Only finished recordings can be uploaded.',
      'LOCAL_INVALID_DATA',
    );
  }

  const { startedAt, endedAt } = recording.session;
  if (
    typeof startedAt !== 'number' ||
    typeof endedAt !== 'number' ||
    !Number.isFinite(startedAt) ||
    !Number.isFinite(endedAt) ||
    endedAt <= startedAt
  ) {
    throw new LocalPayloadValidationError(
      'The activity must end after it starts.',
      'LOCAL_INVALID_DATA',
    );
  }

  if (points.length < MIN_ACTIVITY_POINTS) {
    throw new LocalPayloadValidationError(
      `An activity needs at least ${MIN_ACTIVITY_POINTS} GPS points.`,
      'LOCAL_TOO_FEW_POINTS',
    );
  }

  const mappedPoints: GpsPointRequest[] = [];
  let previousSeq = -1;
  let previousSegment = 0;

  for (let i = 0; i < points.length; i += 1) {
    const point = points[i]!;
    if (!Number.isInteger(point.seq) || point.seq < 0 || point.seq <= previousSeq) {
      throw new LocalPayloadValidationError(
        `Point ${i} has an invalid or non-increasing seq.`,
        'LOCAL_INVALID_DATA',
      );
    }
    if (
      !Number.isInteger(point.segment) ||
      point.segment < 0 ||
      (i > 0 && point.segment < previousSegment)
    ) {
      throw new LocalPayloadValidationError(
        `Point ${i} has an invalid or decreasing segment.`,
        'LOCAL_INVALID_DATA',
      );
    }
    if (
      !Number.isFinite(point.lat) ||
      point.lat < -MAX_LATITUDE ||
      point.lat > MAX_LATITUDE ||
      !Number.isFinite(point.lon) ||
      point.lon < -MAX_LONGITUDE ||
      point.lon > MAX_LONGITUDE
    ) {
      throw new LocalPayloadValidationError(
        `Point ${i} has out-of-range coordinates.`,
        'LOCAL_INVALID_DATA',
      );
    }
    if (
      !Number.isFinite(point.recordedAt) ||
      point.recordedAt < startedAt ||
      point.recordedAt > endedAt
    ) {
      throw new LocalPayloadValidationError(
        `Point ${i} timestamp falls outside the activity.`,
        'LOCAL_INVALID_DATA',
      );
    }

    previousSeq = point.seq;
    previousSegment = point.segment;

    mappedPoints.push({
      seq: point.seq,
      segment: point.segment,
      recordedAt: new Date(point.recordedAt).toISOString(),
      lat: point.lat,
      lon: point.lon,
      altitudeM: sanitizeOptionalNumber(point.altitudeM),
      accuracyM: sanitizeOptionalNonNegative(point.accuracyM),
      speedMps: sanitizeOptionalNonNegative(point.speedMps),
    });
  }

  const shoeId =
    typeof input.shoeId === 'string' && isValidActivityId(input.shoeId) ? input.shoeId : null;

  return {
    clientId: recording.clientId,
    type: activityType,
    startedAt: new Date(startedAt).toISOString(),
    endedAt: new Date(endedAt).toISOString(),
    points: mappedPoints,
    shoeId,
    device: sanitizeOptionalText(input.device, MAX_DEVICE_LENGTH),
    appVersion: sanitizeOptionalText(input.appVersion, MAX_APP_VERSION_LENGTH),
  };
}
