import { es } from '@/i18n';

export type CountryOption = { code: string; name: string };

/** ISO 3166-1 alpha-2 codes with their name in Spanish, in alphabetical order. */
const COUNTRIES: readonly CountryOption[] = Object.entries(es.countries).map(([code, name]) => ({
  code,
  name,
}));

/** Without accents or capitals, so that «mexico» finds «México». */
function toSearchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Name of a country, or its code when the server sends one that the app does not know. */
export function countryName(code: string | null): string | null {
  return code ? (COUNTRIES.find((country) => country.code === code)?.name ?? code) : null;
}

/** Countries whose name has the text. The chosen one goes first while there is no search. */
export function searchCountries(text: string, chosen: string | null): readonly CountryOption[] {
  const query = toSearchable(text);
  if (query.length > 0) {
    return COUNTRIES.filter((country) => toSearchable(country.name).includes(query));
  }
  const first = COUNTRIES.find((country) => country.code === chosen);
  return first ? [first, ...COUNTRIES.filter((country) => country !== first)] : COUNTRIES;
}
