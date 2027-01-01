import React from 'react';

import { WheelPicker } from '@/components';
import { t, type TranslationKey } from '@/i18n';

import { MIN_ADULT_AGE_YEARS } from './validation';

const FIRST_YEAR = 1900;
/** Where the wheels start for a runner without a birth date. */
const DEFAULT_DATE = '2000-01-01';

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

export type BirthDateWheelsProps = {
  /** `AAAA-MM-DD`, or empty. */
  value: string;
  onChange: (isoDate: string) => void;
};

/** The date shown by the wheels: the one of the profile or the one they start with. */
export function birthDateOrDefault(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : DEFAULT_DATE;
}

/** Day, month and year of birth, without formats to type. It never offers a day that is not real. */
export function BirthDateWheels({ value, onChange }: BirthDateWheelsProps): React.JSX.Element {
  const [year, month, day] = birthDateOrDefault(value).split('-').map(Number) as [
    number,
    number,
    number,
  ];
  const lastYear = new Date().getFullYear() - MIN_ADULT_AGE_YEARS;
  const days = Array.from({ length: daysInMonth(year, month) }, (_, index) => String(index + 1));
  const years = Array.from({ length: lastYear - FIRST_YEAR + 1 }, (_, index) =>
    String(FIRST_YEAR + index),
  );

  return (
    <WheelPicker
      wheels={[
        {
          label: t('dates.day'),
          items: days,
          index: day - 1,
          onChange: (index) => onChange(toIsoDate(year, month, index + 1)),
          testID: 'birth-date-day',
        },
        {
          label: t('dates.month'),
          items: MONTH_NAMES.map((key) => t(key)),
          index: month - 1,
          onChange: (index) => onChange(toIsoDate(year, index + 1, day)),
          testID: 'birth-date-month',
        },
        {
          label: t('dates.year'),
          items: years,
          index: Math.min(years.length - 1, Math.max(0, year - FIRST_YEAR)),
          onChange: (index) => onChange(toIsoDate(FIRST_YEAR + index, month, day)),
          testID: 'birth-date-year',
        },
      ]}
    />
  );
}
