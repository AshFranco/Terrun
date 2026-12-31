import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';

import { exportMyData } from '@/account';
import {
  ApiError,
  getUserErrorMessage,
  useChangePasswordMutation,
  useDeleteMyAccountMutation,
  useMeQuery,
} from '@/api';
import {
  AuthBanner,
  PASSWORD_MAX_LENGTH,
  PasswordField,
  signOutNativeGoogleSession,
  validateNewPassword,
} from '@/auth';
import { Button, Card, SubScreen, TextField } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

const NO_PASSWORDS = { currentPassword: '', newPassword: '', confirmPassword: '' };

type PasswordErrors = Partial<Record<keyof typeof NO_PASSWORDS, string>>;

function isBusinessRule(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'BUSINESS_RULE_VIOLATION';
}

// P-32 (CTZ-79): password, a copy of the data and deleting the account
export default function AccountScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const meQuery = useMeQuery();
  const changePassword = useChangePasswordMutation();
  const deleteAccount = useDeleteMyAccountMutation();

  const [passwords, setPasswords] = useState(NO_PASSWORDS);
  const [passwordErrors, setPasswordErrors] = useState<PasswordErrors>({});
  const [passwordNotice, setPasswordNotice] = useState<{
    message: string;
    tone: 'error' | 'success';
  } | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [handle, setHandle] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteErrors, setDeleteErrors] = useState<{ handle?: string; password?: string }>({});
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const myHandle = meQuery.data?.profile.handle ?? '';

  const editPassword = (field: keyof typeof NO_PASSWORDS) => (text: string) => {
    setPasswords((current) => ({ ...current, [field]: text }));
    setPasswordErrors((current) => ({ ...current, [field]: undefined }));
    setPasswordNotice(null);
  };

  const savePassword = async () => {
    const errors: PasswordErrors = validateNewPassword(passwords);
    if (passwords.currentPassword.length === 0) {
      errors.currentPassword = t('account.password.currentRequired');
    }

    setPasswordErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setPasswordNotice(null);
    try {
      await changePassword.mutateAsync({
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      setPasswords(NO_PASSWORDS);
      setPasswordNotice({ message: t('account.password.saved'), tone: 'success' });
    } catch (error) {
      const fields = error instanceof ApiError ? error.fieldErrors : {};
      if (fields.currentPassword) {
        setPasswordErrors({ currentPassword: t('account.password.currentWrong') });
      } else if (fields.newPassword) {
        setPasswordErrors({ newPassword: t('auth.validation.passwordRejected') });
      } else {
        setPasswordNotice({
          message: isBusinessRule(error)
            ? t('account.password.noPassword')
            : getUserErrorMessage(error),
          tone: 'error',
        });
      }
    }
  };

  const exportData = async () => {
    setExportError(null);
    setIsExporting(true);
    try {
      await exportMyData();
    } catch {
      setExportError(t('account.export.failed'));
    } finally {
      setIsExporting(false);
    }
  };

  const eraseAccount = async () => {
    setDeleteError(null);
    try {
      await deleteAccount.mutateAsync({ handle: myHandle, password: deletePassword || null });
      await signOutNativeGoogleSession();
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors.password) {
        setDeleteErrors({ password: t('account.delete.passwordWrong') });
      } else {
        setDeleteError(getUserErrorMessage(error));
      }
    }
  };

  const confirmDelete = () => {
    if (handle.trim().replace(/^@/, '').toLowerCase() !== myHandle) {
      setDeleteErrors({ handle: t('account.delete.handleWrong', { handle: myHandle }) });
      return;
    }

    setDeleteErrors({});
    Alert.alert(
      t('account.delete.confirmTitle'),
      t('account.delete.confirmMessage'),
      [
        { text: t('account.delete.cancel'), style: 'cancel' },
        {
          text: t('account.delete.action'),
          style: 'destructive',
          onPress: () => void eraseAccount(),
        },
      ],
      { cancelable: true },
    );
  };

  return (
    <SubScreen
      title={t('account.title')}
      subtitle={meQuery.data?.user.email}
      fallback="/(tabs)/profile"
      isLoading={meQuery.isPending}
      errorMessage={meQuery.isError ? getUserErrorMessage(meQuery.error) : null}
      onRetry={() => void meQuery.refetch()}
      testID="account"
    >
      <Card style={styles.card}>
        <Text style={styles.heading}>{t('account.password.title')}</Text>
        <Text style={styles.body}>{t('account.password.hint')}</Text>
        {passwordNotice ? <AuthBanner {...passwordNotice} /> : null}
        <PasswordField
          label={t('account.password.current')}
          value={passwords.currentPassword}
          onChangeText={editPassword('currentPassword')}
          maxLength={PASSWORD_MAX_LENGTH}
          autoComplete="current-password"
          errorText={passwordErrors.currentPassword}
          testID="account-current-password"
        />
        <PasswordField
          label={t('auth.forgotPassword.newPasswordLabel')}
          helperText={t('auth.forgotPassword.newPasswordHelper')}
          value={passwords.newPassword}
          onChangeText={editPassword('newPassword')}
          maxLength={PASSWORD_MAX_LENGTH}
          autoComplete="new-password"
          errorText={passwordErrors.newPassword}
          testID="account-new-password"
        />
        <PasswordField
          label={t('auth.forgotPassword.confirmPasswordLabel')}
          value={passwords.confirmPassword}
          onChangeText={editPassword('confirmPassword')}
          maxLength={PASSWORD_MAX_LENGTH}
          autoComplete="new-password"
          errorText={passwordErrors.confirmPassword}
          testID="account-confirm-password"
        />
        <Button
          label={t('account.password.action')}
          onPress={() => void savePassword()}
          loading={changePassword.isPending}
          fullWidth
          testID="account-change-password"
        />
      </Card>
      <Card style={styles.card}>
        <Text style={styles.heading}>{t('account.export.title')}</Text>
        <Text style={styles.body}>{t('account.export.hint')}</Text>
        {exportError ? <AuthBanner message={exportError} tone="error" /> : null}
        <Button
          label={t('account.export.action')}
          variant="secondary"
          onPress={() => void exportData()}
          loading={isExporting}
          fullWidth
          testID="account-export"
        />
      </Card>
      <Card style={styles.card}>
        <Text style={styles.heading}>{t('account.delete.title')}</Text>
        <Text style={styles.body}>{t('account.delete.hint')}</Text>
        {deleteError ? <AuthBanner message={deleteError} tone="error" /> : null}
        <TextField
          label={t('account.delete.handleLabel', { handle: myHandle })}
          value={handle}
          onChangeText={(text) => {
            setHandle(text);
            setDeleteErrors({});
          }}
          autoCapitalize="none"
          autoCorrect={false}
          errorText={deleteErrors.handle}
          testID="account-delete-handle"
        />
        <PasswordField
          label={t('account.delete.passwordLabel')}
          helperText={t('account.delete.passwordHint')}
          value={deletePassword}
          onChangeText={(text) => {
            setDeletePassword(text);
            setDeleteErrors({});
          }}
          maxLength={PASSWORD_MAX_LENGTH}
          errorText={deleteErrors.password}
          testID="account-delete-password"
        />
        <Button
          label={t('account.delete.action')}
          variant="secondary"
          onPress={confirmDelete}
          loading={deleteAccount.isPending}
          fullWidth
          testID="account-delete"
        />
      </Card>
    </SubScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: { padding: spacing.lg, gap: spacing.md },
    heading: { ...typography.scale.titleMd, color: colors.text.primary },
    body: { ...typography.scale.body, color: colors.text.secondary },
  });
}
