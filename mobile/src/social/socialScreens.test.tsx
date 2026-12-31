import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';

import * as apiModule from '@/api';
import {
  ApiError,
  createAppQueryClient,
  type ActivityResponse,
  type NotificationResponse,
  type RunnerProfile,
  type RunnerSummary,
} from '@/api';
import { resolveNotificationTarget } from '@/feed';
import { es } from '@/i18n';
import { sessionStore } from '@/state';

import ReportScreen from '../../app/report';
import SearchScreen from '../../app/search';
import RunnerScreen from '../../app/user/[id]';
import FollowersScreen from '../../app/user/[id]/followers';
import { ActivitySocialCard } from './ActivitySocialCard';

const ME = '01937c6a-4444-7000-8000-000000000004';
const ANA = '01937c6a-4444-7000-8000-000000000005';
const ACTIVITY = '01937c6a-4444-7000-8000-000000000101';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const runner = (overrides: Partial<RunnerSummary> = {}): RunnerSummary => ({
  id: ANA,
  displayName: 'Ana',
  handle: 'ana.run',
  photoUrl: null,
  level: 3,
  isPrivate: false,
  followStatus: null,
  ...overrides,
});

const profile = (summary: Partial<RunnerSummary> = {}, isVisible = true): RunnerProfile => ({
  runner: runner(summary),
  isMe: false,
  followsMe: false,
  details: isVisible
    ? {
        bio: null,
        city: 'Santo Domingo',
        country: 'DO',
        followers: 2,
        following: 1,
        totalDistanceM: 42_000,
        totalTimeS: 14_000,
        totalActivities: 7,
        zonesConquered: 9,
        zonesOwned: 4,
        totalXp: 900,
        currentStreakWeeks: 2,
        longestStreakWeeks: 3,
        memberSince: '2026-12-01T00:00:00Z',
      }
    : null,
});

const EMPTY_PAGE = { items: [], nextCursor: null };

function mockGet(responses: Record<string, unknown>) {
  return jest.spyOn(apiModule.apiClient, 'get').mockImplementation(async (path) => {
    const response = responses[path.replace('/api/v1', '')];
    if (response instanceof Error) {
      throw response;
    }
    return response ?? EMPTY_PAGE;
  });
}

function renderWithClient(element: React.JSX.Element) {
  const qc = createAppQueryClient();
  qc.setDefaultOptions({
    queries: { retry: false, gcTime: 0 },
    mutations: { retry: false, gcTime: 0 },
  });
  return render(<QueryClientProvider client={qc}>{element}</QueryClientProvider>);
}

beforeEach(async () => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  mockParams = {};
  await sessionStore.getState().setSession({
    accessToken: 'access-1',
    accessTokenExpiresAt: '2030-01-01T00:15:00Z',
    refreshToken: 'refresh-1',
    refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
    user: {
      id: ME,
      email: 'corredor@terrun.test',
      displayName: 'Corredor',
      handle: 'corredor.sd',
      isEmailVerified: true,
      role: 'runner',
    },
  });
});

afterEach(() => sessionStore.getState().clearSession('none'));

describe('CTZ-79 SearchScreen (P-19)', () => {
  it('searches once the runner stops typing and opens the profile', async () => {
    const get = mockGet({ '/users': [runner()] });
    renderWithClient(<SearchScreen />);

    for (const text of ['@', '@a', '@an', '@ana']) {
      fireEvent.changeText(screen.getByTestId('search-text'), text);
    }
    fireEvent.press(await screen.findByTestId(`runner-${ANA}`));

    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0]![1]!.query).toEqual({ search: '@ana' });
    expect(mockRouter.push).toHaveBeenCalledWith(`/user/${ANA}`);
  });

  it('says when there is nobody with that name', async () => {
    mockGet({ '/users': [] });
    renderWithClient(<SearchScreen />);
    fireEvent.changeText(screen.getByTestId('search-text'), 'nadie');

    expect(await screen.findByTestId('search-empty')).toBeTruthy();
  });
});

describe('CTZ-79 RunnerScreen (P-16)', () => {
  beforeEach(() => {
    mockParams = { id: ANA };
  });

  it.each([
    [{ followStatus: null }, es.runner.follow, 'post'],
    [{ followStatus: 'accepted' }, es.runner.unfollow, 'delete'],
    [{ followStatus: 'pending', isPrivate: true }, es.runner.cancelRequest, 'delete'],
    [{ followStatus: null, isPrivate: true }, es.runner.request, 'post'],
  ] as const)('with %o offers «%s»', async (summary, label, method) => {
    mockGet({ [`/users/${ANA}`]: profile(summary), [`/users/${ANA}/achievements`]: [] });
    const call = jest.spyOn(apiModule.apiClient, method).mockResolvedValue(undefined);
    renderWithClient(<RunnerScreen />);

    fireEvent.press(await screen.findByText(label));

    await waitFor(() => expect(call).toHaveBeenCalledWith(`/api/v1/users/${ANA}/follow`));
  });

  it('does not ask for anything else of a private profile', async () => {
    const get = mockGet({ [`/users/${ANA}`]: profile({ isPrivate: true }, false) });
    renderWithClient(<RunnerScreen />);

    expect(await screen.findByTestId('runner-private')).toBeTruthy();
    expect(screen.queryByTestId('runner-followers')).toBeNull();
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('blocks only after confirming and leaves the profile', async () => {
    mockGet({ [`/users/${ANA}`]: profile(), [`/users/${ANA}/achievements`]: [] });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const post = jest.spyOn(apiModule.apiClient, 'post').mockResolvedValue(undefined);
    renderWithClient(<RunnerScreen />);

    fireEvent.press(await screen.findByTestId('runner-block'));
    expect(post).not.toHaveBeenCalled();
    act(() => alert.mock.calls[0]![2]![1]!.onPress!());

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith(`/api/v1/users/${ANA}/block`);
  });

  it('explains a profile that does not exist or blocked the runner', async () => {
    mockGet({ [`/users/${ANA}`]: new ApiError({ status: 404, code: 'NOT_FOUND' }) });
    renderWithClient(<RunnerScreen />);

    expect(await screen.findByText(es.runner.notFound)).toBeTruthy();
    expect(screen.queryByTestId('runner-retry')).toBeNull();
  });
});

describe('CTZ-79 FollowersScreen (P-18)', () => {
  it('answers the requests on the own list', async () => {
    mockParams = { id: ME, tab: 'requests' };
    mockGet({ '/me/follow-requests': { items: [runner()], nextCursor: null } });
    const post = jest.spyOn(apiModule.apiClient, 'post').mockResolvedValue(undefined);
    renderWithClient(<FollowersScreen />);

    fireEvent.press(await screen.findByTestId(`request-${ANA}-accept`));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(`/api/v1/me/follow-requests/${ANA}/accept`),
    );
  });

  it('never shows the requests of someone else and reads the next page', async () => {
    mockParams = { id: ANA, tab: 'requests' };
    const get = mockGet({
      [`/users/${ANA}/followers`]: { items: [runner({ id: ME })], nextCursor: 'c2' },
    });
    renderWithClient(<FollowersScreen />);

    fireEvent.press(await screen.findByTestId('followers-list-more'));

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(get.mock.calls[1]![1]!.query).toEqual({ limit: 20, cursor: 'c2' });
    expect(screen.queryByTestId('followers-tab-requests')).toBeNull();
  });
});

describe('CTZ-79 kudos and comments (P-11)', () => {
  const activity = (overrides: Partial<ActivityResponse> = {}) =>
    ({
      id: ACTIVITY,
      isOwner: false,
      kudosCount: 1,
      commentCount: 1,
      hasMyKudos: false,
      ...overrides,
    }) as ActivityResponse;
  const comment = {
    id: 'c1',
    author: runner(),
    body: '¡Buena carrera!',
    createdAt: '2026-12-31T12:00:00Z',
    canDelete: false,
  };

  it('gives kudos, and never to an own activity', async () => {
    mockGet({});
    const post = jest.spyOn(apiModule.apiClient, 'post').mockResolvedValue(undefined);
    const view = renderWithClient(<ActivitySocialCard activity={activity()} />);
    fireEvent.press(screen.getByTestId('activity-kudos-button'));
    await waitFor(() => expect(post).toHaveBeenCalledWith(`/api/v1/activities/${ACTIVITY}/kudos`));
    view.unmount();

    renderWithClient(<ActivitySocialCard activity={activity({ isOwner: true })} />);
    expect(screen.queryByTestId('activity-kudos-button')).toBeNull();
  });

  it('keeps the text when sending fails and clears it when it works', async () => {
    mockGet({ [`/activities/${ACTIVITY}/comments`]: { items: [comment], nextCursor: null } });
    const post = jest
      .spyOn(apiModule.apiClient, 'post')
      .mockRejectedValueOnce(new ApiError({ status: 500, code: 'INTERNAL_ERROR' }))
      .mockResolvedValueOnce(comment);
    renderWithClient(<ActivitySocialCard activity={activity()} />);
    expect(await screen.findByText(comment.body)).toBeTruthy();

    fireEvent.changeText(screen.getByTestId('comment-body'), ' ¡Bien! ');
    fireEvent.press(screen.getByTestId('comment-send'));
    expect(await screen.findByTestId('comments-error')).toBeTruthy();
    expect(screen.getByTestId('comment-body').props.value).toBe(' ¡Bien! ');

    fireEvent.press(screen.getByTestId('comment-send'));
    await waitFor(() => expect(screen.getByTestId('comment-body').props.value).toBe(''));
    expect(post).toHaveBeenLastCalledWith(`/api/v1/activities/${ACTIVITY}/comments`, {
      body: '¡Bien!',
    });
  });

  it('deletes what the runner may delete and reports the rest', async () => {
    mockGet({
      [`/activities/${ACTIVITY}/comments`]: {
        items: [comment, { ...comment, id: 'c2', canDelete: true }],
        nextCursor: null,
      },
    });
    const remove = jest.spyOn(apiModule.apiClient, 'delete').mockResolvedValue(undefined);
    renderWithClient(<ActivitySocialCard activity={activity()} />);

    fireEvent.press(await screen.findByTestId('comment-c1-report'));
    fireEvent.press(screen.getByTestId('comment-c2-delete'));

    expect(mockRouter.push).toHaveBeenCalledWith('/report?type=comment&id=c1');
    await waitFor(() => expect(remove).toHaveBeenCalledWith('/api/v1/comments/c2'));
  });
});

describe('CTZ-79 ReportScreen (P-33)', () => {
  it('sends the reason and confirms it', async () => {
    mockParams = { type: 'user', id: ANA };
    const post = jest.spyOn(apiModule.apiClient, 'post').mockResolvedValue(undefined);
    renderWithClient(<ReportScreen />);

    fireEvent.press(screen.getByTestId('report-send'));
    expect(post).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('report-reason-cheating'));
    fireEvent.press(screen.getByTestId('report-send'));

    expect(await screen.findByTestId('report-sent')).toBeTruthy();
    expect(post).toHaveBeenCalledWith('/api/v1/reports', {
      targetType: 'user',
      targetId: ANA,
      reason: 'cheating',
      details: null,
    });
  });

  it.each([{ type: 'otro', id: ANA }, { type: 'user', id: 'x' }, {}])(
    'rejects the link %o',
    (params) => {
      mockParams = params as Record<string, string>;
      renderWithClient(<ReportScreen />);

      expect(screen.getByText(es.report.invalid)).toBeTruthy();
      expect(screen.queryByTestId('report-send')).toBeNull();
    },
  );
});

describe('CTZ-79 notifications', () => {
  it('opens the profile of a new follower, only with a valid id', () => {
    const notification = (data: Record<string, string>) =>
      ({ type: 'new_follower', data }) as unknown as NotificationResponse;

    expect(resolveNotificationTarget(notification({ userId: ANA }))).toEqual({
      kind: 'runner',
      pathname: `/user/${ANA}`,
    });
    expect(resolveNotificationTarget(notification({ userId: '../settings' }))).toBeNull();
  });
});
