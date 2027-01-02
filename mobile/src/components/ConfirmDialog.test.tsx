import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

import { overlay } from '@/theme';

import { ConfirmDialog } from './ConfirmDialog';

function renderDialog(overrides: Partial<React.ComponentProps<typeof ConfirmDialog>> = {}) {
  const props = {
    visible: true,
    title: '¿Terminar la carrera?',
    body: 'Se guarda lo que llevas: 3.4 km en 24:18.',
    confirmLabel: 'Terminar y guardar',
    cancelLabel: 'Seguir grabando',
    onConfirm: jest.fn(),
    onCancel: jest.fn(),
    testID: 'dialog',
    ...overrides,
  };
  render(<ConfirmDialog {...props} />);
  return props;
}

describe('ConfirmDialog', () => {
  it('confirms or cancels with its two buttons', () => {
    const props = renderDialog();

    expect(screen.getByRole('header', { name: '¿Terminar la carrera?' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Seguir grabando' }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole('button', { name: 'Terminar y guardar' }));
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('dims the screen with the black scrim token', () => {
    renderDialog();

    const scrim = StyleSheet.flatten(
      screen.getByTestId('dialog-scrim', { includeHiddenElements: true }).props.style,
    );
    expect(scrim).toMatchObject({ backgroundColor: overlay.scrim, opacity: overlay.scrimOpacity });
  });

  it('ignores both buttons while confirming', () => {
    const props = renderDialog({ confirming: true });

    fireEvent.press(screen.getByTestId('dialog-confirm'));
    fireEvent.press(screen.getByTestId('dialog-cancel'));

    expect(props.onConfirm).not.toHaveBeenCalled();
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it('renders nothing while hidden', () => {
    renderDialog({ visible: false });

    expect(screen.queryByText('¿Terminar la carrera?')).toBeNull();
  });
});
