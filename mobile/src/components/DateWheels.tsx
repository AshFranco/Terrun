import React from 'react';

import { t, type TranslationKey } from '@/i18n';

import { WheelPicker } from './WheelPicker';

const MONTH_NAMES = [
  'dates.monthNames.jan',
  'dates.monthNames.feb',
  'dates.monthNames.mar',
  'dates.monthNames.apr',
  'dates.monthNames.may',
  'dates.monthNames.jun',
  'dates.monthNames.jul',
  'dates.monthNames.aug',
  'dates.monthNames.sep',
  'dates.monthNames.oct',
  'dates.monthNames.nov',
  'dates.monthNames.dec',
] as const satisfies readonly TranslationKey[];

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function toIsoDate(year: number, month: number, day: number): string {
  const safeDay = Math.min(day, daysInMonth(year, month));
  return `${year}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

export type DateWheelsProps = {
  /** `AAAA-MM-DD`. */
  value: string;
  onChange: (isoDate: string) => void;
  firstYear: number;
  lastYear: number;
  /** Prefix for `-day`, `-month` and `-year`. */
  testID: string;
};

/** Day, month and year, without formats to type. It never offers a day that is not real. */
export function DateWheels({
  value,
  onChange,
  firstYear,
  lastYear,
  testID,
}: DateWheelsProps): React.JSX.Element {
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const days = Array.from({ length: daysInMonth(year, month) }, (_, index) => String(index + 1));
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, index) =>
    String(firstYear + index),
  );

  return (
    <WheelPicker
      wheels={[
        {
          label: t('dates.day'),
          items: days,
          index: day - 1,
          onChange: (index) => onChange(toIsoDate(year, month, index + 1)),
          testID: `${testID}-day`,
        },
        {
          label: t('dates.month'),
          items: MONTH_NAMES.map((key) => t(key)),
          index: month - 1,
          onChange: (index) => onChange(toIsoDate(year, index + 1, day)),
          testID: `${testID}-month`,
        },
        {
          label: t('dates.year'),
          items: years,
          index: Math.min(years.length - 1, Math.max(0, year - firstYear)),
          onChange: (index) => onChange(toIsoDate(firstYear + index, month, day)),
          testID: `${testID}-year`,
        },
      ]}
    />
  );
}
