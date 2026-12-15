import type { ApiProblem, components, ErrorCode, paths } from './index';

describe('OpenAPI generated types', () => {
  it('exposes typed ApiProblem, ErrorCode union, and core endpoint schemas', () => {
    const problem: ApiProblem = {
      status: 409,
      code: 'HANDLE_TAKEN',
      traceId: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
    };

    // ErrorCode is the closed union of the catalog (LLD §3.4), not a plain string: a code outside it must not compile.
    // Not listing every code on purpose, so adding one to the backend only needs npm run api:types
    // @ts-expect-error An undeclared error code outside the OpenAPI catalog must fail compilation
    const invalidCode: ErrorCode = 'UNKNOWN_ERROR_CODE';

    type MeGetSuccess = paths['/api/v1/me']['get']['responses'][200]['content']['application/json'];
    type ActivityDetail = components['schemas']['ActivityResponse'];

    const sampleSummaryPeriod: components['schemas']['SummaryPeriod'] = 'week';

    expect(problem.code).toBe('HANDLE_TAKEN');
    expect(invalidCode).toBeDefined();
    expect(sampleSummaryPeriod).toBe('week');
    expectTypeMarker<MeGetSuccess>();
    expectTypeMarker<ActivityDetail>();
  });
});

function expectTypeMarker<_T>(): void {
  // Compile-time type assertion helper
}
