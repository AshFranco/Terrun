import { useRouter, type Href } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useLogoutMutation } from '@/api';
import { signOutNativeGoogleSession } from '@/auth';
import { ListGroup, ListRow, PageScreen, SectionTitle } from '@/components';
import { t } from '@/i18n';
import { spacing } from '@/theme';

/** Everything that is set once: the account, how runs behave and the way out. */
export default function SettingsScreen(): React.JSX.Element {
  const router = useRouter();
  const logoutMutation = useLogoutMutation();

  const signOut = () => {
    void logoutMutation.mutateAsync().finally(() => {
      void signOutNativeGoogleSession();
    });
  };

  return (
    <PageScreen
      title={t('settings.title')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
      backTestID="settings-back-button"
    >
      <SectionTitle>{t('settings.accountTitle')}</SectionTitle>
      <ListGroup>
        <ListRow
          icon="user"
          label={t('myProfile.editProfileAction')}
          onPress={() => router.push('/settings/profile')}
          testID="settings-profile-button"
        />
        <ListRow
          icon="map-pin"
          label={t('myProfile.permissionsAction')}
          onPress={() => router.push('/onboarding/permissions?from=profile' as Href)}
          testID="settings-permissions-button"
        />
      </ListGroup>

      <SectionTitle>{t('settings.runsTitle')}</SectionTitle>
      <ListGroup>
        <ListRow
          icon="adjustments"
          label={t('myProfile.preferencesAction')}
          onPress={() => router.push('/settings/preferences')}
          testID="settings-preferences-button"
        />
      </ListGroup>

      <View style={styles.signOut}>
        <ListGroup>
          <ListRow
            icon="logout"
            label={t('myProfile.logoutAction')}
            // No arrow: it does not open another screen.
            trailing={null}
            onPress={signOut}
            disabled={logoutMutation.isPending}
            testID="settings-logout-button"
          />
        </ListGroup>
      </View>
    </PageScreen>
  );
}

const styles = StyleSheet.create({ signOut: { marginTop: spacing.lg } });
