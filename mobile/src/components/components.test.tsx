import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';
import * as ReactNative from 'react-native';

import { colorPalettes, opacity } from '@/theme';

import { Button } from './Button';
import { Card } from './Card';
import { TextField } from './TextField';

function useScheme(scheme: 'dark' | 'light'): void {
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
}

function flatStyle(element: { props: { style?: unknown } }): ReactNative.TextStyle {
  return ReactNative.StyleSheet.flatten(
    element.props.style as ReactNative.StyleProp<ReactNative.TextStyle>,
  );
}

describe('Button', () => {
  it('calls onPress and exposes the label as a button', () => {
    const onPress = jest.fn();
    render(<Button label="Empezar" onPress={onPress} />);

    fireEvent.press(screen.getByRole('button', { name: 'Empezar' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('ignores presses and reports busy while loading', () => {
    const onPress = jest.fn();
    render(<Button label="Guardar" onPress={onPress} loading testID="save" />);

    const button = screen.getByRole('button', { name: 'Guardar' });
    fireEvent.press(button);

    expect(onPress).not.toHaveBeenCalled();
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(screen.getByTestId('save-spinner')).toBeTruthy();
  });

  it('uses a custom accessibility label when the visible text is not enough', () => {
    render(
      <Button
        label="Exportar"
        accessibilityLabel="Exportar el archivo de puntos"
        onPress={jest.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Exportar el archivo de puntos' })).toBeTruthy();
  });

  it('ignores presses when disabled', () => {
    const onPress = jest.fn();
    render(<Button label="Guardar" onPress={onPress} disabled />);

    fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));

    expect(onPress).not.toHaveBeenCalled();
  });

  it('allows multi-line centered wrapping on ghost link buttons so long auth prompts never truncate (D-96)', () => {
    const longPrompt = '¿Aún no tienes cuenta? Crear cuenta';
    render(<Button label={longPrompt} variant="ghost" onPress={jest.fn()} fullWidth />);

    const labelNode = screen.getByText(longPrompt);
    expect(labelNode.props.numberOfLines).toBeUndefined();
    expect(flatStyle(labelNode).textAlign).toBe('center');
  });

  // The system scheme is ignored until the shared layouts follow it (followSystemScheme).
  it.each(['dark', 'light'] as const)(
    'uses the dark accent with onPrimary text when the system is %s',
    (scheme) => {
      useScheme(scheme);
      render(<Button label="Correr" onPress={jest.fn()} testID="run" />);

      expect(flatStyle(screen.getByTestId('run')).backgroundColor).toBe(
        colorPalettes.dark.brand.primary,
      );
      expect(flatStyle(screen.getByText('Correr')).color).toBe(colorPalettes.dark.brand.onPrimary);
    },
  );
});

describe('Card', () => {
  it('renders its content as a plain container', () => {
    render(
      <Card>
        <Text>12,4 km</Text>
      </Card>,
    );

    expect(screen.getByText('12,4 km')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('becomes a labelled button when it has onPress', () => {
    const onPress = jest.fn();
    render(
      <Card onPress={onPress} accessibilityLabel="Ver actividad">
        <Text>Carrera de la mañana</Text>
      </Card>,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Ver actividad' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not compile as a button without an accessibility label', () => {
    // @ts-expect-error onPress requires accessibilityLabel (checked by `npm run typecheck`).
    const unlabelled = <Card onPress={jest.fn()}>{null}</Card>;
    expect(unlabelled).toBeTruthy();
  });
});

describe('TextField', () => {
  it('shows the label, forwards typing and uses the label for screen readers', () => {
    const onChangeText = jest.fn();
    render(<TextField label="Correo" onChangeText={onChangeText} testID="email" />);

    expect(screen.getByText('Correo')).toBeTruthy();
    const input = screen.getByLabelText('Correo');
    fireEvent.changeText(input, 'ana@example.com');

    expect(onChangeText).toHaveBeenCalledWith('ana@example.com');
  });

  it('shows the error as text with an alert role instead of the helper', () => {
    render(
      <TextField
        label="Contraseña"
        helperText="Mínimo 8 caracteres"
        errorText="La contraseña es muy corta"
        testID="password"
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('La contraseña es muy corta');
    expect(screen.queryByText('Mínimo 8 caracteres')).toBeNull();
    expect(flatStyle(screen.getByTestId('password-box')).borderWidth).toBe(2);
    expect(screen.getByTestId('icon-alert-circle', { includeHiddenElements: true })).toBeTruthy();
  });

  it('marks the focused field with a thicker accent border', () => {
    useScheme('dark');
    render(<TextField label="Nombre" testID="name" />);

    fireEvent(screen.getByTestId('name'), 'focus');

    const style = flatStyle(screen.getByTestId('name-box'));
    expect(style.borderWidth).toBe(2);
    expect(style.borderColor).toBe(colorPalettes.dark.brand.primary);
  });

  it('dims a disabled field with the disabled opacity and secondary text', () => {
    render(<TextField label="Correo" editable={false} testID="locked" />);

    const input = screen.getByTestId('locked');
    expect(flatStyle(screen.getByTestId('locked-box')).opacity).toBe(opacity.disabled);
    expect(flatStyle(input).color).toBe(colorPalettes.dark.text.secondary);
    expect(input.props.accessibilityState).toMatchObject({ disabled: true });
  });
});
