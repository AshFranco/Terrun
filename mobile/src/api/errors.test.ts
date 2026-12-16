import { es } from '@/i18n';

import {
  ApiError,
  formatErrorCodeMessage,
  getUserErrorMessage,
  NetworkError,
  parseApiProblem,
  parseRetryAfterHeader,
  type ErrorCode,
} from './errors';

const ALL_CATALOG_CODES: readonly ErrorCode[] = [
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
];

describe('API error catalog and Spanish translations', () => {
  it('translates every ErrorCode to a Spanish message and never falls back to raw keys', () => {
    for (const code of ALL_CATALOG_CODES) {
      const message = formatErrorCodeMessage(code, 'trace-123');
      expect(message.length).toBeGreaterThan(5);
      expect(message).not.toBe(`errors.${code}`);
      expect(es.errors[code]).toBeDefined();
    }
  });

  it('parses ApiProblem without exposing developer detail and extracts camelCase field errors', () => {
    const error = parseApiProblem(
      {
        status: 400,
        code: 'VALIDATION_ERROR',
        detail: 'Internal developer message that must never reach the UI.',
        traceId: '00-abc123',
        errors: {
          handle: ['The handle is invalid.'],
          birthDate: ['Must be at least 18 years old.'],
        },
      },
      400,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.traceId).toBe('00-abc123');
    expect(error.userMessage).not.toContain('Internal developer message');
    expect(error.fieldErrors).toEqual({
      handle: ['The handle is invalid.'],
      birthDate: ['Must be at least 18 years old.'],
    });
  });

  it('includes traceId on 500 INTERNAL_ERROR so support can find the request log', () => {
    const withTrace = new ApiError({
      status: 500,
      code: 'INTERNAL_ERROR',
      traceId: '00-trace-support-99',
    });
    const withoutTrace = new ApiError({
      status: 500,
      code: 'INTERNAL_ERROR',
    });

    expect(withTrace.userMessage).toContain('00-trace-support-99');
    expect(withoutTrace.userMessage).not.toContain('{{traceId}}');
  });

  it('parses Retry-After seconds and HTTP dates for 429 RATE_LIMITED', () => {
    expect(parseRetryAfterHeader('42')).toBe(42);
    expect(
      parseRetryAfterHeader(
        'Wed, 21 Oct 2026 07:28:30 GMT',
        Date.parse('Wed, 21 Oct 2026 07:28:00 GMT'),
      ),
    ).toBe(30);

    const rateLimited = parseApiProblem(
      { status: 429, code: 'RATE_LIMITED', traceId: 'trace-429' },
      429,
      '15',
    );
    expect(rateLimited.retryAfterSeconds).toBe(15);
    expect(rateLimited.userMessage).toContain('15 s');
  });

  it('formats NetworkError and unknown failures safely', () => {
    const networkError = new NetworkError(new Error('TypeError: Network request failed'));
    expect(getUserErrorMessage(networkError)).toBe(es.errors.NETWORK_ERROR);
    expect(getUserErrorMessage(new Error('unexpected crash'))).toBe(
      es.errors.INTERNAL_ERROR_NO_TRACE,
    );
  });
});
