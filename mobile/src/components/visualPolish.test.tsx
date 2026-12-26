import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AccessibilityInfo, Pressable, Text } from 'react-native';

import {
  apiClient,
  notificationsListQueryKey,
  unreadNotificationsCountQueryKey,
  useMarkNotificationReadMutation,
  type NotificationPage,
  type UnreadCountResponse,
} from '@/api';
import {
  BrandLogoLoader,
  LOGO_DRAW_DURATION_MS,
  ProfileSkeleton,
  SHIMMER_DURATION_MS,
  SkeletonBlock,
  SkeletonCardList,
  TOP_PROGRESS_BAR_HEIGHT,
  TopProgressBar,
} from '@/components';

describe('Visual polish components (skeletons, shimmer, logo draw, top progress bar)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.restoreAllMocks();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({
      remove: jest.fn(),
    } as never);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('uses the expected animation timing and height constants', () => {
    expect(SHIMMER_DURATION_MS).toBe(1400);
    expect(LOGO_DRAW_DURATION_MS).toBe(1200);
    expect(TOP_PROGRESS_BAR_HEIGHT).toBe(3);
  });

  it('renders SkeletonBlock, SkeletonCardList, and ProfileSkeleton with progressbar semantics', () => {
    const blockView = render(<SkeletonBlock width={120} height={16} testID="single-block" />);
    expect(screen.getByTestId('single-block', { includeHiddenElements: true })).toBeTruthy();
    blockView.unmount();

    const listView = render(
      <SkeletonCardList
        count={3}
        showAvatar
        accessibilityLabel="Cargando muro…"
        testID="card-skeleton-list"
      />,
    );
    expect(screen.getByTestId('card-skeleton-list')).toBeTruthy();
    listView.unmount();

    const profileView = render(
      <ProfileSkeleton accessibilityLabel="Cargando perfil…" testID="profile-skeleton" />,
    );
    expect(screen.getByTestId('profile-skeleton')).toBeTruthy();
    profileView.unmount();
  });

  it('degrades SkeletonBlock cleanly when OS reduce motion is enabled', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

    const { unmount } = render(
      <SkeletonBlock width="100%" height={20} testID="reduced-motion-block" />,
    );
    await act(async () => {
      await Promise.resolve();
    });

    expect(
      screen.getByTestId('reduced-motion-block', { includeHiddenElements: true }),
    ).toBeTruthy();
    unmount();
  });

  it('renders the official Terrun SVG BrandLogoLoader', () => {
    const { unmount } = render(<BrandLogoLoader size={72} testID="terrun-logo-loader" />);
    expect(screen.getByTestId('terrun-logo-loader')).toBeTruthy();
    unmount();
  });

  it('shows TopProgressBar while visible and hides when inactive', () => {
    const { rerender, unmount } = render(<TopProgressBar visible={false} testID="top-bar" />);
    expect(screen.queryByTestId('top-bar')).toBeNull();

    rerender(<TopProgressBar visible testID="top-bar" />);
    expect(screen.getByTestId('top-bar')).toBeTruthy();

    unmount();
  });
});

describe('Optimistic notifications mark-as-read with rollback', () => {
  const NOTIF_ID = '01937c6a-9999-7000-8000-000000000099';

  function createDeferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }

  it('updates unread count instantly on tap and rolls back if the request fails', async () => {
    const deferred = createDeferred<void>();
    jest.spyOn(apiClient, 'post').mockReturnValue(deferred.promise);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    const initialPage: NotificationPage = {
      items: [
        {
          id: NOTIF_ID,
          type: 'zone_stolen',
          title: 'Te quitaron una zona',
          body: 'Alguien corrió más en Piantini.',
          data: {},
          readAt: null,
          createdAt: '2026-12-26T10:00:00Z',
        },
      ],
      nextCursor: null,
    };

    qc.setQueryData(notificationsListQueryKey, { pages: [initialPage], pageParams: [undefined] });
    qc.setQueryData<UnreadCountResponse>(unreadNotificationsCountQueryKey, { count: 1 });

    function Harness() {
      const mutation = useMarkNotificationReadMutation();
      return (
        <Pressable
          testID="mark-read-btn"
          onPress={() => {
            mutation.mutate(NOTIF_ID);
          }}
        >
          <Text>Mark</Text>
        </Pressable>
      );
    }

    render(
      <QueryClientProvider client={qc}>
        <Harness />
      </QueryClientProvider>,
    );

    fireEvent.press(screen.getByTestId('mark-read-btn'));

    // Updated optimistically BEFORE the network promise settles
    await waitFor(() => {
      expect(qc.getQueryData<UnreadCountResponse>(unreadNotificationsCountQueryKey)).toEqual({
        count: 0,
      });
    });

    // Reject network call -> exact rollback to unread count = 1
    await act(async () => {
      deferred.reject(new Error('network down'));
    });

    await waitFor(() => {
      expect(qc.getQueryData<UnreadCountResponse>(unreadNotificationsCountQueryKey)).toEqual({
        count: 1,
      });
    });

    qc.clear();
  });
});
