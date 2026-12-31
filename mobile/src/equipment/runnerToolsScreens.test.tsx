import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';

import * as apiModule from '@/api';
import { ApiError, createAppQueryClient, type PersonalRecord, type Shoe } from '@/api';
import { es } from '@/i18n';
import { formatClock } from '@/utils';

import RecordsScreen from '../../app/profile/records';
import ShoesScreen from '../../app/settings/shoes';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
  }),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const SHOE_ID = '01937c6a-4444-7000-8000-0000000000a1';
const ACTIVITY_ID = '01937c6a-4444-7000-8000-0000000000b1';

function makeShoe(overrides: Partial<Shoe> = {}): Shoe {
  return {
    id: SHOE_ID,
    brand: 'Asics',
    model: 'Novablast 5',
    nickname: null,
    initialDistanceM: 12_400,
    totalDistanceM: 350_000,
    retirementKm: 700,
    needsReplacement: false,
    isDefault: true,
    retiredAt: null,
    createdAt: '2026-12-01T12:00:00Z',
    ...overrides,
  };
}

function renderWithClient(element: React.JSX.Element) {
  const qc = createAppQueryClient();
  qc.setDefaultOptions({
    queries: { retry: false, gcTime: 0 },
    mutations: { retry: false, gcTime: 0 },
  });
  return render(<QueryClientProvider client={qc}>{element}</QueryClientProvider>);
}

function mockShoes(shoes: Shoe[]) {
  return jest.spyOn(apiModule.apiClient, 'get').mockResolvedValue(shoes);
}

beforeEach(() => {
  mockPush.mockClear();
  jest.restoreAllMocks();
});

describe('CTZ-79 ShoesScreen (P-28)', () => {
  it('adds the first shoe as the one in use, after checking the form', async () => {
    mockShoes([]);
    const post = jest.spyOn(apiModule.apiClient, 'post').mockResolvedValue(makeShoe());
    renderWithClient(<ShoesScreen />);
    expect(await screen.findByTestId('shoes-empty')).toBeTruthy();

    fireEvent.press(screen.getByTestId('shoes-add'));
    fireEvent.changeText(screen.getByTestId('shoe-form-retirement-km'), '50');
    fireEvent.press(screen.getByTestId('shoe-form-save'));
    expect(screen.getByText(es.shoes.form.brandError)).toBeTruthy();
    expect(screen.getByText(es.shoes.form.modelError)).toBeTruthy();
    expect(screen.getByText('Escribe un número entero entre 100 y 5000.')).toBeTruthy();
    expect(post).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId('shoe-form-brand'), ' Asics ');
    fireEvent.changeText(screen.getByTestId('shoe-form-model'), 'Novablast 5');
    fireEvent.changeText(screen.getByTestId('shoe-form-initial-km'), '12');
    fireEvent.changeText(screen.getByTestId('shoe-form-retirement-km'), '600');
    fireEvent.press(screen.getByTestId('shoe-form-save'));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/v1/me/shoes', {
        brand: 'Asics',
        model: 'Novablast 5',
        nickname: null,
        initialDistanceM: 12_000,
        retirementKm: 600,
        isDefault: true,
      }),
    );
    await waitFor(() => expect(screen.queryByTestId('shoe-form')).toBeNull());
  });

  it('keeps the exact initial meters when only the nickname changes', async () => {
    mockShoes([makeShoe()]);
    const patch = jest.spyOn(apiModule.apiClient, 'patch').mockResolvedValue(makeShoe());
    renderWithClient(<ShoesScreen />);

    fireEvent.press(await screen.findByTestId(`shoe-${SHOE_ID}-edit`));
    fireEvent.changeText(screen.getByTestId('shoe-form-nickname'), 'Las azules');
    fireEvent.press(screen.getByTestId('shoe-form-save'));

    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith(
        `/api/v1/me/shoes/${SHOE_ID}`,
        expect.objectContaining({ nickname: 'Las azules', initialDistanceM: 12_400 }),
      ),
    );
  });

  it('shows the wear, warns about a worn shoe and separates the retired ones', async () => {
    const worn = makeShoe({ totalDistanceM: 712_300, needsReplacement: true });
    const retired = makeShoe({ id: 'old', isDefault: false, retiredAt: '2026-12-10T12:00:00Z' });
    mockShoes([worn, retired]);
    renderWithClient(<ShoesScreen />);

    expect(await screen.findByText('712.3 km de 700 km')).toBeTruthy();
    expect(screen.getByTestId(`shoe-${SHOE_ID}-worn`)).toBeTruthy();
    expect(screen.getByText(es.shoes.retiredTitle)).toBeTruthy();
    expect(screen.queryByTestId('shoe-old-default')).toBeNull();
    expect(screen.getByText(es.shoes.reactivate)).toBeTruthy();
  });

  it('explains why a shoe with activities cannot be deleted', async () => {
    mockShoes([makeShoe()]);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    jest.spyOn(apiModule.apiClient, 'delete').mockRejectedValue(
      new ApiError({
        status: 422,
        code: 'BUSINESS_RULE_VIOLATION',
      }),
    );
    renderWithClient(<ShoesScreen />);

    fireEvent.press(await screen.findByTestId(`shoe-${SHOE_ID}-delete`));
    expect(apiModule.apiClient.delete).not.toHaveBeenCalled();
    act(() =>
      alert.mock.calls[0]![2]!.find((button) => button.style === 'destructive')!.onPress!(),
    );

    expect(await screen.findByText(es.shoes.deleteWithActivities)).toBeTruthy();
  });

  it('offers a retry when the list fails', async () => {
    const get = jest
      .spyOn(apiModule.apiClient, 'get')
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue([makeShoe()]);
    renderWithClient(<ShoesScreen />);

    fireEvent.press(await screen.findByTestId('shoes-retry'));

    expect(await screen.findByText('Asics Novablast 5')).toBeTruthy();
    expect(get).toHaveBeenCalledTimes(2);
  });
});

describe('CTZ-79 RecordsScreen (P-29)', () => {
  function mockRecords(records: PersonalRecord[]) {
    jest
      .spyOn(apiModule.apiClient, 'get')
      .mockImplementation(async (path) =>
        path === '/api/v1/me/personal-records' ? records : Promise.reject(new Error('no summary')),
      );
  }

  it('shows times with seconds, the longest run in km and opens the run of a record', async () => {
    const base = { activityId: ACTIVITY_ID, achievedAt: '2026-12-20T10:00:00Z' };
    mockRecords([
      { ...base, type: 'km5', durationS: 1475.4, distanceM: null },
      { ...base, type: 'km10', durationS: 3735, distanceM: null },
      { ...base, type: 'longest', durationS: null, distanceM: 12_340 },
    ]);
    renderWithClient(<RecordsScreen />);

    expect(await screen.findByText('24:35')).toBeTruthy();
    expect(screen.getByText('1:02:15')).toBeTruthy();
    expect(screen.getByText('12.3 km')).toBeTruthy();
    expect(screen.getAllByText(es.records.none)).toHaveLength(3);

    fireEvent.press(screen.getByTestId('record-km5'));
    expect(mockPush).toHaveBeenCalledWith(`/activity/${ACTIVITY_ID}`);
  });

  it('explains where the records come from when there are none', async () => {
    mockRecords([]);
    renderWithClient(<RecordsScreen />);

    expect(await screen.findByTestId('records-empty')).toBeTruthy();
    expect(screen.getAllByText(es.records.none)).toHaveLength(6);
  });
});

it('formats a race clock', () => {
  expect([0, 59.6, 265, 3735, Number.NaN].map(formatClock)).toEqual([
    '0:00',
    '1:00',
    '4:25',
    '1:02:15',
    '0:00',
  ]);
});
