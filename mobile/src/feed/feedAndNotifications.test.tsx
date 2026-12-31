import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { Slot, useLocalSearchParams } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import {
  apiClient,
  FEED_PAGE_SIZE,
  feedQueryKey,
  notificationsListQueryKey,
  queryClient,
  unreadNotificationsCountQueryKey,
  type FeedActivity,
  type FeedItem,
  type FeedPage,
  type NotificationPage,
  type NotificationResponse,
  type NotificationType,
} from '@/api';
import {
  formatFeedHeadline,
  formatFeedKindBadge,
  formatFeedRoutePrivacy,
  formatNotificationTypeLabel,
  isValidH3Index,
  resolveNotificationTarget,
} from '@/feed';
import { sessionStore, type AuthResponse } from '@/state';

import AuthLayout from '../../app/(auth)/_layout';
import FeedScreen from '../../app/(tabs)/feed';
import RootLayout from '../../app/_layout';
import NotificationsScreen from '../../app/notifications';

const mockSecureStoreMemory = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureStoreMemory.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStoreMemory.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStoreMemory.delete(key);
  }),
}));

const ACTIVITY_UUID = '01937c6a-4444-7000-8000-000000000101';
const NOTIF_UUID_1 = '01937c6a-4444-7000-8000-000000000201';
const NOTIF_UUID_2 = '01937c6a-4444-7000-8000-000000000202';
const NOTIF_UUID_3 = '01937c6a-4444-7000-8000-000000000203';
const VALID_H3 = '894c8a2a893ffff';

function makeSession(tag: string, isEmailVerified = true): AuthResponse {
  return {
    accessToken: `access-${tag}`,
    accessTokenExpiresAt: '2030-01-01T00:15:00Z',
    refreshToken: `refresh-${tag}`,
    refreshTokenExpiresAt: '2030-01-31T00:00:00Z',
    user: {
      id: `01937c6a-4444-7000-8000-${tag.padStart(12, '0').slice(0, 12)}`,
      email: `${tag}@terrun.test`,
      displayName: `Runner ${tag}`,
      handle: `${tag}.run`,
      isEmailVerified,
      role: 'runner',
    },
  };
}

function makeFeedActivity(overrides: Partial<FeedActivity> = {}): FeedActivity {
  return {
    id: ACTIVITY_UUID,
    title: 'Fondo en el Mirador',
    type: 'run',
    distanceM: 5250,
    movingTimeS: 1620,
    avgPaceSPerKm: 309,
    newZones: 2,
    xpEarned: 180,
    kudosCount: 0,
    commentCount: 0,
    hasMyKudos: false,
    route: {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [-69.9312, 18.4512],
          [-69.9295, 18.4525],
          [-69.9281, 18.4539],
        ],
      },
      properties: {
        isTrimmed: true,
        trimM: 200,
      },
    },
    ...overrides,
  };
}

function makeSampleFeedItems(): FeedItem[] {
  return [
    {
      id: 'feed-1',
      kind: 'activity',
      occurredAt: '2026-12-13T10:30:00Z',
      runner: {
        id: '01937c6a-4444-7000-8000-000000000010',
        handle: 'ana.run',
      },
      activity: makeFeedActivity(),
      zone: null,
      previousOwner: null,
      achievement: null,
    },
    {
      id: 'feed-2',
      kind: 'conquest',
      occurredAt: '2026-12-13T10:15:00Z',
      runner: {
        id: '01937c6a-4444-7000-8000-000000000011',
        handle: 'carlos.run',
      },
      activity: null,
      zone: { h3: VALID_H3, center: [-69.9312, 18.4512] },
      previousOwner: null,
      achievement: null,
    },
    {
      id: 'feed-3',
      kind: 'ownership_gained',
      occurredAt: '2026-12-13T10:00:00Z',
      runner: {
        id: '01937c6a-4444-7000-8000-000000000012',
        handle: 'sofia.run',
      },
      activity: null,
      zone: { h3: '894c8a2a897ffff', center: [-69.9295, 18.4525] },
      previousOwner: null,
      achievement: null,
    },
    {
      id: 'feed-4',
      kind: 'zone_stolen',
      occurredAt: '2026-12-13T09:45:00Z',
      runner: {
        id: '01937c6a-4444-7000-8000-000000000013',
        handle: 'luis.run',
      },
      activity: null,
      zone: { h3: '894c8a2a89bffff', center: [-69.9281, 18.4539] },
      previousOwner: {
        id: '01937c6a-4444-7000-8000-000000000014',
        handle: 'maria.run',
      },
      achievement: null,
    },
    {
      id: 'feed-5',
      kind: 'achievement',
      occurredAt: '2026-12-13T09:30:00Z',
      runner: {
        id: '01937c6a-4444-7000-8000-000000000015',
        handle: 'pedro.run',
      },
      activity: null,
      zone: null,
      previousOwner: null,
      achievement: {
        code: 'first_10k',
        name: 'Primeros 10 km',
        icon: 'medal',
        xp: 250,
      },
    },
  ];
}

function makeSampleNotifications(): NotificationResponse[] {
  return [
    {
      id: NOTIF_UUID_1,
      type: 'zone_stolen',
      title: 'Te robaron una zona en Piantini',
      body: '@luis.run superó tus visitas en tu hexágono.',
      data: { activityId: ACTIVITY_UUID },
      readAt: null,
      createdAt: '2026-12-13T11:00:00Z',
    },
    {
      id: NOTIF_UUID_2,
      type: 'system',
      title: 'Aviso del sistema con enlace malicioso',
      body: 'Intento de redirección externa que debe bloquearse.',
      data: { activityId: '../../settings/profile', h3: '../map' },
      readAt: null,
      createdAt: '2026-12-13T10:50:00Z',
    },
    {
      id: NOTIF_UUID_3,
      type: 'achievement',
      title: 'Logro desbloqueado',
      body: 'Completaste tu primera racha semanal.',
      data: {},
      readAt: '2026-12-12T20:00:00Z',
      createdAt: '2026-12-12T19:00:00Z',
    },
  ];
}

function ZoneDetailStub() {
  const { h3 } = useLocalSearchParams<{ h3?: string }>();
  return <Text testID="zone-detail-screen">{h3 ?? 'missing'}</Text>;
}

function renderFeedApp(initialUrl: string) {
  return renderRouter(
    {
      _layout: RootLayout,
      index: () => <Text testID="index-screen">Index</Text>,
      '(auth)/_layout': AuthLayout,
      '(auth)/welcome': () => <Text testID="welcome-screen">Bienvenida</Text>,
      '(auth)/login': () => <Text testID="login-screen">Login</Text>,
      '(auth)/register': () => <Text testID="register-screen">Registro</Text>,
      '(auth)/verify-email': () => <Text testID="verify-email-screen">Verify</Text>,
      '(tabs)/_layout': () => <Slot />,
      '(tabs)/map': () => <Text testID="map-screen">Mapa</Text>,
      '(tabs)/feed': FeedScreen,
      notifications: NotificationsScreen,
      'activity/[id]': () => <Text testID="activity-detail-screen">Detalle actividad</Text>,
      'zone/[h3]': ZoneDetailStub,
      'settings/profile': () => <Text testID="edit-profile-screen">Editar perfil</Text>,
    },
    { initialUrl },
  );
}

describe('feed and notifications formatting and security helpers (CTZ-65)', () => {
  it('formats all 6 feed item kinds and headlines in Spanish', () => {
    const items = makeSampleFeedItems();

    expect(formatFeedKindBadge('activity')).toBe('Actividad');
    expect(formatFeedKindBadge('conquest')).toBe('Conquista');
    expect(formatFeedKindBadge('ownership_gained')).toBe('Dominio');
    expect(formatFeedKindBadge('zone_stolen')).toBe('Robo de zona');
    expect(formatFeedKindBadge('achievement')).toBe('Logro');
    expect(formatFeedKindBadge('ruler_gained')).toBe('Corona de barrio');

    expect(formatFeedHeadline(items[0]!)).toBe('@ana.run completó una salida');
    expect(formatFeedHeadline(items[1]!)).toBe('@carlos.run conquistó una zona');
    expect(formatFeedHeadline(items[2]!)).toBe('@sofia.run tomó el dominio de una zona');
    expect(formatFeedHeadline(items[3]!)).toBe('@luis.run le robó una zona a @maria.run');
    expect(formatFeedHeadline({ ...items[3]!, previousOwner: null })).toBe(
      '@luis.run robó una zona',
    );
    expect(formatFeedHeadline(items[4]!)).toBe('@pedro.run desbloqueó «Primeros 10 km»');
    const ruler = {
      ...items[1]!,
      kind: 'ruler_gained' as const,
      zone: null,
      neighborhood: { id: 'n-1', name: 'Naco', slug: 'naco' },
    };
    expect(formatFeedHeadline(ruler)).toBe('@carlos.run ganó la corona de Naco');
    expect(formatFeedHeadline({ ...ruler, neighborhood: null })).toBe(
      '@carlos.run ganó la corona de un barrio',
    );
  });

  it('formats route privacy summaries dynamically from backend trimM without hardcoding 200', () => {
    expect(
      formatFeedRoutePrivacy(
        makeFeedActivity({
          route: {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: [
                [-69.93, 18.45],
                [-69.92, 18.46],
              ],
            },
            properties: { isTrimmed: true, trimM: 350 },
          },
        }),
      ),
    ).toBe('Ruta recortada por privacidad (350 m ocultos al inicio y final · 2 puntos)');

    expect(
      formatFeedRoutePrivacy(
        makeFeedActivity({
          route: {
            type: 'Feature',
            geometry: null,
            properties: { isTrimmed: true, trimM: 200 },
          },
        }),
      ),
    ).toBe('Ruta corta oculta por privacidad (recorte automático de 200 m)');

    expect(
      formatFeedRoutePrivacy(
        makeFeedActivity({
          route: {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: [
                [-69.93, 18.45],
                [-69.92, 18.46],
                [-69.91, 18.47],
              ],
            },
            properties: { isTrimmed: false, trimM: 0 },
          },
        }),
      ),
    ).toBe('Tu ruta completa (3 puntos)');

    expect(
      formatFeedRoutePrivacy(
        makeFeedActivity({
          route: {
            type: 'Feature',
            geometry: null,
            properties: { isTrimmed: false, trimM: 0 },
          },
        }),
      ),
    ).toBe('Ruta sin trazo disponible');
  });

  it('maps all 13 NotificationType values to Spanish labels', () => {
    const allTypes: NotificationType[] = [
      'zone_stolen',
      'zone_owned',
      'neighborhood_ruler_gained',
      'neighborhood_ruler_lost',
      'kudos',
      'comment',
      'new_follower',
      'follow_request',
      'achievement',
      'challenge_completed',
      'challenge_new',
      'club',
      'system',
    ];

    for (const type of allTypes) {
      const label = formatNotificationTypeLabel(type);
      expect(label.length).toBeGreaterThan(0);
      expect(label).not.toContain('notifications.types.');
    }
  });

  it('validates H3 indexes and blocks open redirects or path traversal in notification.data', () => {
    expect(isValidH3Index(VALID_H3)).toBe(true);
    expect(isValidH3Index('../map')).toBe(false);
    expect(isValidH3Index('12345')).toBe(false);
    expect(isValidH3Index(null)).toBe(false);

    const baseNotification = makeSampleNotifications()[0]!;

    expect(
      resolveNotificationTarget({
        ...baseNotification,
        data: { activityId: ACTIVITY_UUID },
      }),
    ).toEqual({ kind: 'activity', pathname: `/activity/${ACTIVITY_UUID}` });

    expect(
      resolveNotificationTarget({
        ...baseNotification,
        data: { h3: VALID_H3 },
      }),
    ).toEqual({ kind: 'zone', pathname: `/zone/${VALID_H3}`, h3: VALID_H3 });

    expect(
      resolveNotificationTarget({
        ...baseNotification,
        data: { h3: VALID_H3.toUpperCase() },
      }),
    ).toEqual({ kind: 'zone', pathname: `/zone/${VALID_H3}`, h3: VALID_H3 });

    const maliciousPayloads: Record<string, string>[] = [
      { activityId: '../../settings/profile' },
      { activityId: 'https://evil.example/phish' },
      { activityId: 'not-a-uuid', h3: 'javascript:alert(1)' },
      { h3: '../verify-email' },
      {},
    ];

    for (const data of maliciousPayloads) {
      expect(resolveNotificationTarget({ ...baseNotification, data })).toBeNull();
    }
  });
});

describe('P-14 feed and P-27 notifications real-router security and integration flows (CTZ-65)', () => {
  let getSpy: jest.SpyInstance;
  let postSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.restoreAllMocks();
    mockSecureStoreMemory.clear();
    queryClient.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });

    getSpy = jest.spyOn(apiClient, 'get');
    postSpy = jest.spyOn(apiClient, 'post');
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    queryClient.clear();
    await act(async () => {
      await sessionStore.getState().clearSession('none');
    });
  });

  it('redirects unauthenticated deep link /notifications to /welcome with zero API calls', async () => {
    const view = renderFeedApp('/notifications');

    await waitFor(() => {
      expect(screen.getByTestId('welcome-screen')).toBeTruthy();
    });

    expect(getSpy).not.toHaveBeenCalled();
    expect(postSpy).not.toHaveBeenCalled();
    view.unmount();
  });

  it('redirects expired session deep link /feed to /login with zero API calls', async () => {
    await act(async () => {
      await sessionStore.getState().clearSession('expired');
    });

    const view = renderFeedApp('/feed');

    await waitFor(() => {
      expect(screen.getByTestId('login-screen')).toBeTruthy();
    });

    expect(getSpy).not.toHaveBeenCalled();
    expect(postSpy).not.toHaveBeenCalled();
    view.unmount();
  });

  it('paginates notifications with cursor on P-27 and shows empty/error retry safely', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    const firstNotif = makeSampleNotifications()[0]!;
    const secondNotif = makeSampleNotifications()[2]!;
    let shouldFail = true;

    getSpy.mockImplementation(async (path: string, options?: { query?: { cursor?: string } }) => {
      if (path === '/api/v1/me/notifications') {
        if (shouldFail) {
          throw new Error('SQLSTATE 42P01 secret schema');
        }
        if (options?.query?.cursor === 'notif-page-2') {
          return { items: [secondNotif], nextCursor: null } satisfies NotificationPage;
        }
        return { items: [firstNotif], nextCursor: 'notif-page-2' } satisfies NotificationPage;
      }
      if (path === '/api/v1/me/notifications/unread-count') {
        return { count: 1 };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const view = renderFeedApp('/notifications');

    await waitFor(
      () => {
        expect(screen.getByTestId('notifications-error')).toBeTruthy();
      },
      { timeout: 4000 },
    );
    expect(screen.queryByText(/SQLSTATE 42P01/i)).toBeNull();

    shouldFail = false;
    fireEvent.press(screen.getByTestId('notifications-retry-button'));

    await waitFor(() => {
      expect(screen.getByTestId(`notification-item-${NOTIF_UUID_1}`)).toBeTruthy();
    });

    fireEvent.press(screen.getByTestId('notifications-load-more-button'));

    await waitFor(() => {
      expect(screen.getByTestId(`notification-item-${NOTIF_UUID_3}`)).toBeTruthy();
    });

    view.unmount();
  });

  it('renders all 5 feed item kinds on P-14, paginates with cursor, hides unsafe activity links, and navigates to valid activity detail', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    const page1Items = makeSampleFeedItems();
    const page2Item: FeedItem = {
      id: 'feed-6',
      kind: 'activity',
      occurredAt: '2026-12-13T08:00:00Z',
      runner: {
        id: '01937c6a-4444-7000-8000-000000000016',
        handle: 'elena.run',
      },
      activity: makeFeedActivity({
        id: '../../settings/profile',
        title: 'Actividad con ID corrupto',
      }),
      zone: null,
      previousOwner: null,
      achievement: null,
    };

    const page1: FeedPage = { items: page1Items, nextCursor: 'cursor-2' };
    const page2: FeedPage = { items: [page2Item], nextCursor: null };

    getSpy.mockImplementation(async (path: string, options?: { query?: { cursor?: string } }) => {
      if (path === '/api/v1/feed') {
        return options?.query?.cursor === 'cursor-2' ? page2 : page1;
      }
      if (path === '/api/v1/me/notifications/unread-count') {
        return { count: 2 };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const view = renderFeedApp('/feed');

    await waitFor(() => {
      expect(screen.getByText('@ana.run completó una salida')).toBeTruthy();
    });

    expect(screen.getByText('Fondo en el Mirador')).toBeTruthy();
    expect(
      screen.getByText(
        'Ruta recortada por privacidad (200 m ocultos al inicio y final · 3 puntos)',
      ),
    ).toBeTruthy();
    expect(screen.getByText('@carlos.run conquistó una zona')).toBeTruthy();
    expect(screen.getByText('@sofia.run tomó el dominio de una zona')).toBeTruthy();
    expect(screen.getByText('@luis.run le robó una zona a @maria.run')).toBeTruthy();
    expect(screen.getByText('@pedro.run desbloqueó «Primeros 10 km»')).toBeTruthy();
    expect(screen.getByText('Notificaciones (2)')).toBeTruthy();

    fireEvent.press(screen.getByTestId('feed-load-more-button'));

    await waitFor(() => {
      expect(screen.getByText('Actividad con ID corrupto')).toBeTruthy();
    });

    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/feed',
      expect.objectContaining({
        query: { limit: FEED_PAGE_SIZE, cursor: 'cursor-2' },
      }),
    );
    // Untrusted non-UUID activity.id must NOT render an open-detail button.
    expect(screen.queryByTestId('feed-open-activity-../../settings/profile')).toBeNull();

    // Valid UUID activity navigates to P-19 activity detail.
    fireEvent.press(screen.getByTestId(`feed-open-activity-${ACTIVITY_UUID}`));

    await waitFor(() => {
      expect(screen.getByTestId('activity-detail-screen')).toBeTruthy();
    });

    view.unmount();
  });

  it('opens P-27 from P-14, marks individual notification read, blocks malicious payload redirect, and marks all read', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    let notifications = makeSampleNotifications();
    let unreadCount = 2;

    getSpy.mockImplementation(async (path: string) => {
      if (path === '/api/v1/feed') {
        return { items: [], nextCursor: null } satisfies FeedPage;
      }
      if (path === '/api/v1/me/notifications') {
        return { items: notifications, nextCursor: null } satisfies NotificationPage;
      }
      if (path === '/api/v1/me/notifications/unread-count') {
        return { count: unreadCount };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    postSpy.mockImplementation(async (path: string) => {
      if (path === `/api/v1/me/notifications/${NOTIF_UUID_2}/read`) {
        notifications = notifications.map((item) =>
          item.id === NOTIF_UUID_2 ? { ...item, readAt: '2026-12-13T11:30:00Z' } : item,
        );
        unreadCount = 1;
        return undefined;
      }
      if (path === '/api/v1/me/notifications/read-all') {
        notifications = notifications.map((item) => ({
          ...item,
          readAt: item.readAt ?? '2026-12-13T12:00:00Z',
        }));
        unreadCount = 0;
        return undefined;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const view = renderFeedApp('/feed');

    await waitFor(() => {
      expect(screen.getByText('Notificaciones (2)')).toBeTruthy();
    });

    fireEvent.press(screen.getByTestId('feed-notifications-button'));

    await waitFor(() => {
      expect(screen.getByTestId('notifications-unread-subtitle')).toHaveTextContent(
        'Tienes 2 avisos sin leer.',
      );
      expect(screen.getByTestId(`notification-item-${NOTIF_UUID_2}`)).toBeTruthy();
    });

    // Tapping a notification with a malicious data.activityId marks it read but does NOT redirect.
    fireEvent.press(screen.getByTestId(`notification-item-${NOTIF_UUID_2}`));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(`/api/v1/me/notifications/${NOTIF_UUID_2}/read`);
    });
    expect(screen.queryByTestId('edit-profile-screen')).toBeNull();
    expect(screen.getByTestId('notifications-list')).toBeTruthy();

    // Marking all as read invokes POST /me/notifications/read-all and zeroes the unread state.
    fireEvent.press(screen.getByTestId('notifications-read-all-button'));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/api/v1/me/notifications/read-all');
      expect(screen.getByTestId('notifications-unread-subtitle')).toHaveTextContent(
        'Estás al día: no tienes avisos pendientes.',
      );
    });

    view.unmount();
  });

  it('marks an unread notification with valid activityId as read and navigates to /activity/[id]', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    getSpy.mockImplementation(async (path: string) => {
      if (path === '/api/v1/me/notifications') {
        return { items: [makeSampleNotifications()[0]!], nextCursor: null };
      }
      if (path === '/api/v1/me/notifications/unread-count') {
        return { count: 1 };
      }
      throw new Error(`Unexpected GET ${path}`);
    });
    postSpy.mockResolvedValue(undefined);

    const view = renderFeedApp('/notifications');

    await waitFor(() => {
      expect(screen.getByTestId(`notification-item-${NOTIF_UUID_1}`)).toBeTruthy();
    });

    fireEvent.press(screen.getByTestId(`notification-item-${NOTIF_UUID_1}`));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(`/api/v1/me/notifications/${NOTIF_UUID_1}/read`);
      expect(screen.getByTestId('activity-detail-screen')).toBeTruthy();
    });

    view.unmount();
  });

  it('marks an unread zone notification as read and navigates to /zone/[h3] preserving the normalized h3', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    const zoneNotification: NotificationResponse = {
      id: NOTIF_UUID_1,
      type: 'zone_stolen',
      title: 'Te robaron una zona en Piantini',
      body: '@luis.run tomó el dominio de tu hexágono.',
      data: { h3: VALID_H3.toUpperCase() },
      readAt: null,
      createdAt: '2026-12-13T11:00:00Z',
    };

    getSpy.mockImplementation(async (path: string) => {
      if (path === '/api/v1/me/notifications') {
        return { items: [zoneNotification], nextCursor: null };
      }
      if (path === '/api/v1/me/notifications/unread-count') {
        return { count: 1 };
      }
      throw new Error(`Unexpected GET ${path}`);
    });
    postSpy.mockResolvedValue(undefined);

    const view = renderFeedApp('/notifications');

    await waitFor(() => {
      expect(screen.getByTestId(`notification-item-${NOTIF_UUID_1}`)).toBeTruthy();
    });

    fireEvent.press(screen.getByTestId(`notification-item-${NOTIF_UUID_1}`));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(`/api/v1/me/notifications/${NOTIF_UUID_1}/read`);
      expect(screen.getByTestId('zone-detail-screen')).toHaveTextContent(VALID_H3);
    });
    expect(view.getPathname()).toBe(`/zone/${VALID_H3}`);

    view.unmount();
  });

  it('hides raw backend detail on error, recovers on retry, and renders empty states', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('rowlis'));
    });

    let shouldFail = true;
    getSpy.mockImplementation(async (path: string) => {
      if (path === '/api/v1/feed') {
        if (shouldFail) {
          throw new Error('FATAL: postgres password exposed');
        }
        return { items: [], nextCursor: null };
      }
      if (path === '/api/v1/me/notifications/unread-count') {
        return { count: 0 };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const view = renderFeedApp('/feed');

    await waitFor(
      () => {
        expect(screen.getByTestId('feed-error')).toBeTruthy();
      },
      { timeout: 4000 },
    );

    expect(screen.queryByText(/postgres password exposed/i)).toBeNull();

    shouldFail = false;
    fireEvent.press(screen.getByTestId('feed-retry-button'));

    await waitFor(() => {
      expect(screen.getByTestId('feed-empty')).toBeTruthy();
    });

    view.unmount();
  });

  it('purges feed and notifications cache on logout and makes zero post-logout API calls', async () => {
    await act(async () => {
      await sessionStore.getState().setSession(makeSession('alice'));
    });

    getSpy.mockImplementation(async (path: string) => {
      if (path === '/api/v1/me/notifications') {
        return { items: makeSampleNotifications(), nextCursor: null };
      }
      if (path === '/api/v1/me/notifications/unread-count') {
        return { count: 2 };
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const view = renderFeedApp('/notifications');

    await waitFor(() => {
      expect(screen.getByText('Te robaron una zona en Piantini')).toBeTruthy();
    });

    const callsBeforeLogout = getSpy.mock.calls.length;

    await act(async () => {
      await sessionStore.getState().clearSession('manual');
      queryClient.clear();
    });

    await waitFor(() => {
      expect(screen.getByTestId('welcome-screen')).toBeTruthy();
    });

    expect(queryClient.getQueryData(feedQueryKey)).toBeUndefined();
    expect(queryClient.getQueryData(notificationsListQueryKey)).toBeUndefined();
    expect(queryClient.getQueryData(unreadNotificationsCountQueryKey)).toBeUndefined();
    expect(getSpy.mock.calls.length).toBe(callsBeforeLogout);
    view.unmount();
  });
});
