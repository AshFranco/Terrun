import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import React from 'react';
import { StyleSheet } from 'react-native';

import { layout } from '@/theme';

import type { ProbePoint } from './probeAnalysis';
import { GpsProbeScreen, probePhase } from './GpsProbeScreen';
import { isGpsProbeEnabled } from './probeConfig';
import * as storage from './probeStorage';

jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));

jest.mock('expo-location', () => ({
  ...jest.requireActual('expo-location'),
  hasStartedLocationUpdatesAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  startLocationUpdatesAsync: jest.fn(),
  stopLocationUpdatesAsync: jest.fn(),
}));

jest.mock('./probeStorage', () => ({
  ...jest.requireActual('./probeStorage'),
  readSession: jest.fn(),
  readPoints: jest.fn(),
  readTaskErrors: jest.fn(),
  writeSession: jest.fn(),
  clearProbe: jest.fn(),
  saveTaskError: jest.fn(),
  markExported: jest.fn(),
}));

// The first render loads the native module shims; on a cold cache (CI) it can take ~6 s.
jest.setTimeout(20_000);

const START = Date.UTC(2026, 11, 1, 10, 0, 0);
const EXPORT_LABEL = 'Exportar el archivo de puntos para enviarlo';

function session(overrides: Partial<storage.ProbeSession> = {}): storage.ProbeSession {
  return {
    startedAt: START,
    endedAt: START + 60_000,
    batteryStart: 0.9,
    batteryEnd: 0.88,
    batteryOptimizationEnabled: true,
    device: { platform: 'android', osVersion: '14 (API 34)', brand: 'samsung', model: 'SM-A146M' },
    serviceAliveAtStop: true,
    exportedAt: START + 120_000,
    ...overrides,
  };
}

function points(...seconds: number[]): ProbePoint[] {
  return seconds.map((s) => ({
    timestamp: START + s * 1000,
    latitude: 18.47,
    longitude: -69.89,
    altitudeM: 21,
    accuracyM: 5,
    speedMps: 3,
  }));
}

beforeEach(() => {
  jest.mocked(Location.hasStartedLocationUpdatesAsync).mockResolvedValue(false);
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(true);
  jest.mocked(storage.readSession).mockReturnValue(null);
  jest.mocked(storage.readPoints).mockReturnValue({ points: [], unreadable: 0 });
  jest.mocked(storage.readTaskErrors).mockReturnValue([]);
});

describe('isGpsProbeEnabled', () => {
  it('is on only when the preview profile sets the variable to "true"', () => {
    expect(isGpsProbeEnabled('true')).toBe(true);
    expect(isGpsProbeEnabled('false')).toBe(false);
    expect(isGpsProbeEnabled(undefined)).toBe(false);
  });
});

describe('probePhase', () => {
  it('treats an unclosed run without a running service as interrupted by Android', () => {
    expect(probePhase(false, session({ endedAt: null }))).toBe('interrupted');
    expect(probePhase(true, session({ endedAt: null }))).toBe('recording');
    expect(probePhase(false, session())).toBe('stopped');
    expect(probePhase(false, null)).toBe('idle');
  });
});

describe('GpsProbeScreen', () => {
  it('starts idle with a start button and a disabled, labelled export button', async () => {
    render(<GpsProbeScreen />);

    expect(await screen.findByText('Detenida')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Iniciar' })).toBeTruthy();
    const exportButton = screen.getByRole('button', { name: EXPORT_LABEL });
    expect(exportButton.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('gives every button a touch target of at least 44 pt', async () => {
    render(<GpsProbeScreen />);
    await screen.findByText('Detenida');

    for (const button of screen.getAllByRole('button')) {
      const style = StyleSheet.flatten(button.props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(layout.minTouchTargetSize);
    }
  });

  it('explains how to fix a denied location permission', async () => {
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValueOnce({
      status: Location.PermissionStatus.DENIED,
      granted: false,
      canAskAgain: true,
      expires: 'never',
    });
    render(<GpsProbeScreen />);

    fireEvent.press(await screen.findByRole('button', { name: 'Iniciar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sin permiso de ubicación. Actívalo en Ajustes del teléfono para hacer la prueba.',
    );
    expect(Location.startLocationUpdatesAsync).not.toHaveBeenCalled();
  });

  it('shows the summary of a finished run and enables the export', async () => {
    jest.mocked(storage.readSession).mockReturnValue(session());
    jest.mocked(storage.readPoints).mockReturnValue({ points: points(0, 2, 4, 40), unreadable: 0 });
    render(<GpsProbeScreen />);

    expect(await screen.findByText('Puntos recibidos: 4')).toBeTruthy();
    expect(screen.getByText('Hueco máximo: 36,0 s')).toBeTruthy();
    expect(screen.getByText('Huecos de más de 10 s: 2')).toBeTruthy();
    expect(screen.getByText('Batería: 90 % → 88 %')).toBeTruthy();
    expect(screen.getByText('Servicio activo al tocar Detener: sí')).toBeTruthy();
    expect(screen.getByText('Teléfono: samsung SM-A146M · Android 14 (API 34)')).toBeTruthy();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: EXPORT_LABEL }).props.accessibilityState,
      ).toMatchObject({ disabled: false }),
    );
  });

  describe('when Android stopped the service during the run', () => {
    beforeEach(() => {
      jest
        .mocked(storage.readSession)
        .mockReturnValue(session({ endedAt: null, exportedAt: null }));
      jest.mocked(storage.readPoints).mockReturnValue({ points: points(0, 2, 4), unreadable: 0 });
    });

    it('says the run was interrupted and offers Stop instead of Start', async () => {
      render(<GpsProbeScreen />);

      expect(await screen.findByText(/Interrumpida: Android detuvo el servicio/)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Detener' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Iniciar' })).toBeNull();
      expect(screen.queryByRole('button', { name: /Iniciar y borrar/ })).toBeNull();
    });

    it('closes the run on Stop, recording that the service was no longer alive', async () => {
      render(<GpsProbeScreen />);

      fireEvent.press(await screen.findByRole('button', { name: 'Detener' }));

      await waitFor(() =>
        expect(storage.writeSession).toHaveBeenCalledWith(
          expect.objectContaining({ serviceAliveAtStop: false, endedAt: expect.any(Number) }),
        ),
      );
      expect(Location.stopLocationUpdatesAsync).not.toHaveBeenCalled();
      expect(storage.clearProbe).not.toHaveBeenCalled();
    });
  });

  it('warns before a new run deletes a run that was never exported', async () => {
    jest.mocked(storage.readSession).mockReturnValue(session({ exportedAt: null }));
    render(<GpsProbeScreen />);

    expect(
      await screen.findByText('La prueba anterior no se ha exportado. Si inicias otra, se borra.'),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Iniciar y borrar la prueba anterior' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Iniciar' })).toBeNull();
  });

  it('lists a fix delivered twice only once', async () => {
    jest.mocked(storage.readSession).mockReturnValue(session());
    jest.mocked(storage.readPoints).mockReturnValue({ points: points(0, 2, 2), unreadable: 0 });
    render(<GpsProbeScreen />);

    await screen.findByText('Últimos puntos');
    expect(screen.getAllByText(/precisión 5 m/)).toHaveLength(2);
  });
});
