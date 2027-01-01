import React, { useState } from 'react';

import { TextField, type TextFieldProps } from '@/components';
import { t } from '@/i18n';

export type PasswordFieldProps = Omit<TextFieldProps, 'secureTextEntry' | 'icon' | 'action'>;

export function PasswordField({ testID, ...props }: PasswordFieldProps): React.JSX.Element {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <TextField
      {...props}
      testID={testID}
      icon="lock"
      action={{
        icon: isVisible ? 'eye-off' : 'eye',
        label: isVisible
          ? t('auth.passwordVisibility.hideAccessibility')
          : t('auth.passwordVisibility.showAccessibility'),
        onPress: () => setIsVisible((current) => !current),
        testID: testID ? `${testID}-toggle` : undefined,
      }}
      secureTextEntry={!isVisible}
      autoCapitalize="none"
      autoCorrect={false}
    />
  );
}
