import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import type { CreateShoeRequest, Shoe } from '@/api';
import { Button, Card, TextField } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme } from '@/theme';

import {
  formToShoeRequest,
  SHOE_BRAND_MAX_LENGTH,
  SHOE_MODEL_MAX_LENGTH,
  SHOE_NICKNAME_MAX_LENGTH,
  shoeToFormValues,
  validateShoeForm,
  type ShoeFormErrors,
  type ShoeFormValues,
} from './shoeFormValues';

export type ShoeFormProps = {
  /** Edits this shoe; without it, the form adds a new one. */
  shoe?: Shoe;
  isSaving: boolean;
  onSave: (request: Omit<CreateShoeRequest, 'isDefault'>) => void;
  onCancel: () => void;
};

export function ShoeForm({ shoe, isSaving, onSave, onCancel }: ShoeFormProps): React.JSX.Element {
  const { colors } = useTheme();
  const [values, setValues] = useState<ShoeFormValues>(() => shoeToFormValues(shoe));
  const [errors, setErrors] = useState<ShoeFormErrors>({});

  const change = (field: keyof ShoeFormValues) => (text: string) => {
    setValues((current) => ({ ...current, [field]: text }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const save = () => {
    const found = validateShoeForm(values);
    setErrors(found);
    if (Object.keys(found).length === 0) {
      onSave(formToShoeRequest(values, shoe));
    }
  };

  return (
    <Card style={styles.card} testID="shoe-form">
      <Text style={[styles.title, { color: colors.text.primary }]}>
        {t(shoe ? 'shoes.form.editTitle' : 'shoes.form.addTitle')}
      </Text>
      <TextField
        label={t('shoes.form.brand')}
        value={values.brand}
        onChangeText={change('brand')}
        maxLength={SHOE_BRAND_MAX_LENGTH}
        errorText={errors.brand}
        testID="shoe-form-brand"
      />
      <TextField
        label={t('shoes.form.model')}
        value={values.model}
        onChangeText={change('model')}
        maxLength={SHOE_MODEL_MAX_LENGTH}
        errorText={errors.model}
        testID="shoe-form-model"
      />
      <TextField
        label={t('shoes.form.nickname')}
        value={values.nickname}
        onChangeText={change('nickname')}
        maxLength={SHOE_NICKNAME_MAX_LENGTH}
        testID="shoe-form-nickname"
      />
      <TextField
        label={t('shoes.form.initialKm')}
        helperText={t('shoes.form.initialKmHint')}
        value={values.initialKm}
        onChangeText={change('initialKm')}
        keyboardType="number-pad"
        errorText={errors.initialKm}
        testID="shoe-form-initial-km"
      />
      <TextField
        label={t('shoes.form.retirementKm')}
        helperText={t('shoes.form.retirementKmHint')}
        value={values.retirementKm}
        onChangeText={change('retirementKm')}
        keyboardType="number-pad"
        errorText={errors.retirementKm}
        testID="shoe-form-retirement-km"
      />
      <Button
        label={t('shoes.form.save')}
        onPress={save}
        loading={isSaving}
        fullWidth
        testID="shoe-form-save"
      />
      <Button
        label={t('shoes.form.cancel')}
        variant="ghost"
        onPress={onCancel}
        disabled={isSaving}
        fullWidth
        testID="shoe-form-cancel"
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.lg, gap: spacing.md },
  title: { ...typography.scale.titleMd },
});
