import React from 'react';

import { DateWheels } from '@/components';

import { MIN_ADULT_AGE_YEARS } from './validation';

const FIRST_YEAR = 1900;
/** Where the wheels start for a runner without a birth date. */
const DEFAULT_DATE = '2000-01-01';

export type BirthDateWheelsProps = {
  /** `AAAA-MM-DD`, or empty. */
  value: string;
  onChange: (isoDate: string) => void;
};

/** The date shown by the wheels: the one of the profile or the one they start with. */
export function birthDateOrDefault(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : DEFAULT_DATE;
}

/** Birth date, up to the last year in which a runner can be an adult. */
export function BirthDateWheels({ value, onChange }: BirthDateWheelsProps): React.JSX.Element {
  return (
    <DateWheels
      value={birthDateOrDefault(value)}
      onChange={onChange}
      firstYear={FIRST_YEAR}
      lastYear={new Date().getFullYear() - MIN_ADULT_AGE_YEARS}
      testID="birth-date"
    />
  );
}
