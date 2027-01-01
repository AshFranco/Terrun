import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ActivityType } from '@/api';
import { BottomSheet, Button, DateWheels, SelectField } from '@/components';
import { t } from '@/i18n';
import { spacing, typography, useTheme, type ColorPalette } from '@/theme';
import { formatCalendarDate } from '@/utils';

import { ChoiceChips, type ChoiceOption } from './ChoiceChips';
import { buildHistoryFilters, gameToday, type HistoryFilterInput } from './filters';

const TYPE_ALL = 'all';
type TypeValue = ActivityType | typeof TYPE_ALL;
const ACTIVITY_TYPES: readonly ActivityType[] = ['run', 'jog', 'walk'];
const TYPE_OPTIONS: readonly ChoiceOption<TypeValue>[] = [
  { value: TYPE_ALL, label: t('activities.filters.typeAll') },
  ...ACTIVITY_TYPES.map((type) => ({ value: type, label: t(`activities.types.${type}`) })),
];
/** The app did not exist before. */
const FIRST_YEAR = 2026;

type DateField = 'fromText' | 'toText';
const DATE_LABELS = {
  fromText: 'activities.filters.dateFromLabel',
  toText: 'activities.filters.dateToLabel',
} as const;

export const NO_HISTORY_FILTERS: HistoryFilterInput = { type: null, fromText: '', toText: '' };

/** What is being filtered, in one line: `Carrera · desde 1 dic 2026`. Empty without filters. */
export function describeHistoryFilters({ type, fromText, toText }: HistoryFilterInput): string {
  return [
    type ? t(`activities.types.${type}`) : null,
    fromText ? t('activities.filters.fromSummary', { date: formatCalendarDate(fromText) }) : null,
    toText ? t('activities.filters.toSummary', { date: formatCalendarDate(toText) }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export type HistoryFiltersSheetProps = {
  isOpen: boolean;
  /** Filters in use, which the sheet starts with. */
  value: HistoryFilterInput;
  onApply: (filters: HistoryFilterInput) => void;
  onClose: () => void;
};

/** Filters of P-10. A date opens the wheels in the same sheet, so there are never two. */
export function HistoryFiltersSheet(props: HistoryFiltersSheetProps): React.JSX.Element {
  // Mounted again each time it opens, so what was not applied is forgotten.
  return <FiltersSheet key={String(props.isOpen)} {...props} />;
}

function FiltersSheet({
  isOpen,
  value,
  onApply,
  onClose,
}: HistoryFiltersSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [draft, setDraft] = useState(value);
  const [openDate, setOpenDate] = useState<DateField | null>(null);
  const [dateDraft, setDateDraft] = useState(gameToday);
  const errors = buildHistoryFilters(draft).errors;

  const closeDate = (isoDate?: string) => {
    if (openDate && isoDate !== undefined) {
      setDraft({ ...draft, [openDate]: isoDate });
    }
    setOpenDate(null);
  };

  if (openDate) {
    return (
      <BottomSheet
        isOpen={isOpen}
        title={t(DATE_LABELS[openDate])}
        onClose={() => closeDate()}
        testID="history-date-sheet"
      >
        <DateWheels
          value={dateDraft}
          onChange={setDateDraft}
          firstYear={FIRST_YEAR}
          lastYear={Number(gameToday().slice(0, 4))}
          testID="history-date"
        />
        <Button
          label={t('activities.filters.dateDone')}
          onPress={() => closeDate(dateDraft)}
          fullWidth
          testID="history-date-done"
        />
        {draft[openDate] ? (
          <Button
            label={t('activities.filters.dateRemove')}
            variant="ghost"
            tone="neutral"
            onPress={() => closeDate('')}
            fullWidth
            testID="history-date-remove"
          />
        ) : null}
      </BottomSheet>
    );
  }

  const dateField = (field: DateField, testID: string) => (
    <View style={styles.date}>
      <SelectField
        label={t(DATE_LABELS[field])}
        icon="calendar"
        placeholder={t('activities.filters.datePlaceholder')}
        value={draft[field] ? formatCalendarDate(draft[field]) : null}
        hasArrow={false}
        onPress={() => {
          setDateDraft(draft[field] || gameToday());
          setOpenDate(field);
        }}
        testID={testID}
      />
    </View>
  );

  return (
    <BottomSheet
      isOpen={isOpen}
      title={t('activities.filters.title')}
      onClose={onClose}
      headerAction={{
        label: t('activities.filters.clearButton'),
        onPress: () => onApply(NO_HISTORY_FILTERS),
        testID: 'history-clear-button',
      }}
      testID="history-filters-sheet"
    >
      <ChoiceChips
        label={t('activities.filters.typeLabel')}
        options={TYPE_OPTIONS}
        value={draft.type ?? TYPE_ALL}
        onChange={(type) => setDraft({ ...draft, type: type === TYPE_ALL ? null : type })}
        testIDPrefix="history-type"
      />
      <View>
        <View style={styles.dates}>
          {dateField('fromText', 'history-from-field')}
          {dateField('toText', 'history-to-field')}
        </View>
        {errors.to ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {errors.to}
          </Text>
        ) : null}
      </View>
      <Button
        label={t('activities.filters.applyButton')}
        onPress={() => onApply(draft)}
        disabled={Boolean(errors.to)}
        fullWidth
        testID="history-apply-button"
      />
    </BottomSheet>
  );
}

function createStyles(colors: ColorPalette) {
  return StyleSheet.create({
    dates: { flexDirection: 'row', gap: spacing.sm + 2 },
    date: { flex: 1 },
    error: { ...typography.scale.bodySm, color: colors.danger, marginTop: spacing.sm },
  });
}
