import React, { useState } from 'react';
import { FlatList, StyleSheet, Text } from 'react-native';

import { BottomSheet, Button, ListGroup, ListRow, Notice, TextField } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme } from '@/theme';

import { searchCountries } from './countries';

export type CountrySheetProps = {
  isOpen: boolean;
  value: string | null;
  /** Why the last choice was not saved, already translated. */
  errorMessage?: string | null;
  /** Receives `null` to leave the profile without a country. */
  onSelect: (code: string | null) => void;
  onClose: () => void;
};

/** Chooses a country by its name. */
export function CountrySheet({
  isOpen,
  value,
  errorMessage,
  onSelect,
  onClose,
}: CountrySheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const [search, setSearch] = useState('');
  const countries = searchCountries(search, value);

  const finish = (action: () => void) => {
    setSearch('');
    action();
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      title={t('profileEdit.countryLabel')}
      onClose={() => finish(onClose)}
      hasOwnList
      testID="profile-country-sheet"
    >
      {errorMessage ? (
        <Notice
          icon="alert-circle"
          tone="error"
          message={errorMessage}
          isAlert
          testID="profile-country-error"
        />
      ) : null}
      <TextField
        label={t('profileEdit.countrySearch')}
        isLabelHidden
        placeholder={t('profileEdit.countrySearch')}
        icon="search"
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        testID="profile-country-search"
      />
      <FlatList
        style={styles.list}
        data={countries}
        keyExtractor={(country) => country.code}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item, index }) => (
          <ListGroup variant="plain" startsWithLine={index > 0}>
            <ListRow
              label={item.name}
              selected={item.code === value}
              onPress={() => finish(() => onSelect(item.code))}
              testID={`profile-country-${item.code}`}
            />
          </ListGroup>
        )}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: colors.text.secondary }]}>
            {t('profileEdit.countryNotFound')}
          </Text>
        }
      />
      {value ? (
        <Button
          label={t('profileEdit.countryRemove')}
          variant="ghost"
          tone="neutral"
          onPress={() => finish(() => onSelect(null))}
          fullWidth
          testID="profile-country-remove"
        />
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // The rows of the list go out of the sheet padding, like in any other sheet.
  list: { flexShrink: 1, marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg },
  empty: { ...typography.scale.body, textAlign: 'center', paddingVertical: spacing.xl },
});
