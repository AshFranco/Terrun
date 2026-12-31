import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';

import {
  getUserErrorMessage,
  RUNNER_SEARCH_MAX_LENGTH,
  RUNNER_SEARCH_MIN_LENGTH,
  useRunnerSearchQuery,
} from '@/api';
import { AuthBanner } from '@/auth';
import { Card, SubScreen, TextField } from '@/components';
import { t } from '@/i18n';
import { RunnerRow } from '@/social';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';

/** Waits for the runner to stop typing: one request per word and not per letter. */
const SEARCH_DELAY_MS = 350;

// P-19 (CTZ-79): find runners by name or @handle
export default function SearchScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const results = useRunnerSearchQuery(search);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(text), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <SubScreen title={t('search.title')} fallback="/(tabs)/feed" testID="search">
      <TextField
        label={t('search.label')}
        placeholder={t('search.placeholder')}
        value={text}
        onChangeText={setText}
        maxLength={RUNNER_SEARCH_MAX_LENGTH}
        autoCapitalize="none"
        autoCorrect={false}
        testID="search-text"
      />
      {results.isError ? (
        <AuthBanner message={getUserErrorMessage(results.error)} tone="error" />
      ) : results.isFetching && !results.data ? (
        <ActivityIndicator size="small" color={colors.brand.primary} />
      ) : !results.data ? (
        <Text style={styles.body}>{t('search.hint', { min: RUNNER_SEARCH_MIN_LENGTH })}</Text>
      ) : results.data.length === 0 ? (
        <Text style={styles.body} testID="search-empty">
          {t('search.empty')}
        </Text>
      ) : (
        <Card style={styles.card}>
          {results.data.map((runner) => (
            <RunnerRow key={runner.id} runner={runner} />
          ))}
        </Card>
      )}
    </SubScreen>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    card: { padding: spacing.lg, gap: spacing.md },
    body: { ...typography.scale.body, color: colors.text.secondary },
  });
}
