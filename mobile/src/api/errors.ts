import { t, type TranslationKey } from '@/i18n';

import type { components } from './schema';

export type ApiProblem = components['schemas']['ApiProblem'];
export type ErrorCode = ApiProblem['code'];
export type FieldErrors = Readonly<Record<string, readonly string[]>>;

type ExpectedErrorTranslationKey = `errors.${ErrorCode}`;
type MissingErrorTranslationKey = Exclude<ExpectedErrorTranslationKey, TranslationKey>;

// Compile-time guard: fails `npm run typecheck` whenever a new ErrorCode is added to OpenAPI without `errors.<CODE>` in es.json
const _exhaustiveErrorTranslations: [MissingErrorTranslationKey] extends [never]
  ? true
  : MissingErrorTranslationKey = true;
void _exhaustiveErrorTranslations;

const KNOWN_ERROR_CODES: ReadonlySet<string> = new Set<ErrorCode>([
  'VALIDATION_ERROR',
  'INVALID_CREDENTIALS',
  'INVALID_TOKEN',
  'EMAIL_NOT_VERIFIED',
  'VERIFICATION_CODE_INVALID',
  'CONSENT_REQUIRED',
  'FORBIDDEN',
  'USER_SUSPENDED',
  'NOT_FOUND',
  'EMAIL_ALREADY_REGISTERED',
  'HANDLE_TAKEN',
  'ACTIVITY_OVERLAP',
  'REVIEW_ALREADY_RESOLVED',
  'CONCURRENCY_CONFLICT',
  'PAYLOAD_TOO_LARGE',
  'BBOX_TOO_LARGE',
  'BUSINESS_RULE_VIOLATION',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  'SERVICE_UNAVAILABLE',
]);

export function isKnownErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && KNOWN_ERROR_CODES.has(value);
}

export type ApiErrorInit = {
  status: number;
  code: ErrorCode;
  traceId?: string;
  fieldErrors?: FieldErrors;
  retryAfterSeconds?: number | null;
};

/**
 * Typed representation of an RFC 7807 `application/problem+json` response (`LLD §3.4`, `CTZ-106`).
 * Screens read `userMessage` and `fieldErrors`; raw backend `detail` is never shown to runners.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly traceId: string;
  readonly fieldErrors: FieldErrors;
  readonly retryAfterSeconds: number | null;

  constructor(init: ApiErrorInit) {
    const traceId = init.traceId?.trim() ?? '';
    const retryAfterSeconds = init.retryAfterSeconds ?? null;
    const message = formatErrorCodeMessage(init.code, traceId, retryAfterSeconds);
    super(message);
    this.name = 'ApiError';
    this.status = init.status;
    this.code = init.code;
    this.traceId = traceId;
    this.fieldErrors = init.fieldErrors ?? {};
    this.retryAfterSeconds = retryAfterSeconds;
  }

  get userMessage(): string {
    return this.message;
  }
}

/**
 * Thrown when `fetch` fails before receiving an HTTP response (offline, DNS failure or timeout).
 */
export class NetworkError extends Error {
  readonly causeError?: unknown;

  constructor(causeError?: unknown) {
    super(t('errors.NETWORK_ERROR'));
    this.name = 'NetworkError';
    this.causeError = causeError;
  }

  get userMessage(): string {
    return this.message;
  }
}

export function formatErrorCodeMessage(
  code: ErrorCode,
  traceId: string = '',
  retryAfterSeconds: number | null = null,
): string {
  if (code === 'RATE_LIMITED' && retryAfterSeconds !== null && retryAfterSeconds > 0) {
    return t('errors.RATE_LIMITED_SECONDS', { seconds: retryAfterSeconds });
  }

  if (code === 'INTERNAL_ERROR') {
    return traceId.length > 0
      ? t('errors.INTERNAL_ERROR', { traceId })
      : t('errors.INTERNAL_ERROR_NO_TRACE');
  }

  const key: ExpectedErrorTranslationKey = `errors.${code}`;
  return t(key);
}

export function getUserErrorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof NetworkError) {
    return error.userMessage;
  }

  return t('errors.INTERNAL_ERROR_NO_TRACE');
}

export function parseRetryAfterHeader(
  headerValue: string | null,
  nowMs: number = Date.now(),
): number | null {
  if (!headerValue) {
    return null;
  }

  const trimmed = headerValue.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number.parseInt(trimmed, 10);
    return seconds > 0 ? seconds : null;
  }

  const parsedDateMs = Date.parse(trimmed);
  if (!Number.isNaN(parsedDateMs)) {
    const deltaSeconds = Math.ceil((parsedDateMs - nowMs) / 1000);
    return deltaSeconds > 0 ? deltaSeconds : null;
  }

  return null;
}

export function parseApiProblem(
  payload: unknown,
  fallbackStatus: number,
  retryAfterHeader: string | null = null,
): ApiError {
  const retryAfterSeconds = parseRetryAfterHeader(retryAfterHeader);

  if (typeof payload === 'object' && payload !== null) {
    const record = payload as Record<string, unknown>;
    const status = typeof record.status === 'number' ? record.status : fallbackStatus;
    const code: ErrorCode = isKnownErrorCode(record.code)
      ? record.code
      : fallbackCodeForStatus(status);
    const traceId = typeof record.traceId === 'string' ? record.traceId : '';
    const fieldErrors = normalizeFieldErrors(record.errors);

    return new ApiError({
      status,
      code,
      traceId,
      fieldErrors,
      retryAfterSeconds,
    });
  }

  return new ApiError({
    status: fallbackStatus,
    code: fallbackCodeForStatus(fallbackStatus),
    retryAfterSeconds,
  });
}

function normalizeFieldErrors(raw: unknown): FieldErrors {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {};
  }

  const normalized: Record<string, readonly string[]> = {};
  for (const [field, messages] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(messages)) {
      const strings = messages.filter((item): item is string => typeof item === 'string');
      if (strings.length > 0) {
        normalized[field] = strings;
      }
    }
  }

  return normalized;
}

function fallbackCodeForStatus(status: number): ErrorCode {
  switch (status) {
    case 400:
    case 415:
      return 'VALIDATION_ERROR';
    case 401:
      return 'INVALID_TOKEN';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONCURRENCY_CONFLICT';
    case 413:
      return 'PAYLOAD_TOO_LARGE';
    case 422:
      return 'BUSINESS_RULE_VIOLATION';
    case 429:
      return 'RATE_LIMITED';
    case 503:
      return 'SERVICE_UNAVAILABLE';
    default:
      return 'INTERNAL_ERROR';
  }
}
