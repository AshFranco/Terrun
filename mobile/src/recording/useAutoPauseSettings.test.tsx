import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import React from 'react';

import { createAppQueryClient, publicSettingsQueryKey, type PublicSettings } from '@/api';

import { AUTO_PAUSE_FALLBACK } from './autoPauseFallback';
import { useAutoPauseSettings } from './useAutoPauseSettings';

const SETTINGS = {
  territory: { zoneResolution: 9, conquestThreshold: 5, ownershipWindowDays: 30 },
  activity: {
    maxPoints: 30_000,
    maxDurationH: 12,
    autoPauseSpeedMps: 0.8,
    autoPauseDelayS: 15,
    autoResumeSpeedMps: 1.4,
  },
  xp: { levelCurve: { base: 100, exponent: 1.5 } },
  privacy: { routeTrimM: 200 },
} as PublicSettings;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' },
  });
}

/** Answers GET /settings/public with `status`; `paths` records every request. */
function installFakeServer(status: number): { paths: string[] } {
  const server = { paths: [] as string[] };
  global.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    server.paths.push(url.pathname);
    if (url.pathname === '/api/v1/settings/public') {
      return status === 200
        ? json(200, SETTINGS)
        : json(status, { status, code: 'INTERNAL_ERROR' });
    }
    return json(404, { status: 404, code: 'NOT_FOUND' });
  }) as typeof fetch;
  return server;
}

function makeTestQueryClient(): QueryClient {
  const client = createAppQueryClient();
  client.setDefaultOptions({ queries: { retry: false, staleTime: 30_000 } });
  return client;
}

function renderSettingsHook(client: QueryClient, isEnabled: boolean) {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook((props: { isEnabled: boolean }) => useAutoPauseSettings(props.isEnabled), {
    wrapper,
    initialProps: { isEnabled },
  });
}

describe('useAutoPauseSettings (CTZ-33)', () => {
  const originalFetch = global.fetch;
  let client: QueryClient;

  beforeEach(() => {
    client = makeTestQueryClient();
  });

  afterEach(() => {
    client.clear();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('starts with the fallback and switches to the server values once they load', async () => {
    const server = installFakeServer(200);
    const { result } = renderSettingsHook(client, true);

    expect(result.current).toEqual({ isEnabled: true, ...AUTO_PAUSE_FALLBACK });

    await waitFor(() => expect(result.current.pauseSpeedMps).toBe(0.8));
    expect(result.current).toEqual({
      isEnabled: true,
      pauseSpeedMps: 0.8,
      pauseDelayS: 15,
      resumeSpeedMps: 1.4,
    });
    expect(server.paths).toEqual(['/api/v1/settings/public']);
  });

  it('keeps the fallback when the settings request fails', async () => {
    const server = installFakeServer(500);
    const { result } = renderSettingsHook(client, true);

    await waitFor(() => expect(server.paths).toHaveLength(1));
    await waitFor(() => expect(client.getQueryState(publicSettingsQueryKey)?.status).toBe('error'));
    expect(result.current).toEqual({ isEnabled: true, ...AUTO_PAUSE_FALLBACK });
  });

  it('follows the runner preference without asking the server again', async () => {
    const server = installFakeServer(200);
    const { result, rerender } = renderSettingsHook(client, true);
    await waitFor(() => expect(result.current.pauseSpeedMps).toBe(0.8));

    rerender({ isEnabled: false });

    expect(result.current).toEqual({
      isEnabled: false,
      pauseSpeedMps: 0.8,
      pauseDelayS: 15,
      resumeSpeedMps: 1.4,
    });
    expect(server.paths).toHaveLength(1);
  });
});
