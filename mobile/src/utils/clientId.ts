import { uuid } from 'expo-modules-core';

/** Lowercase UUID version 4, the format `POST /activities` expects for `clientId` (rule 6). */
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isClientId(value: string): boolean {
  return UUID_V4.test(value);
}

/**
 * New `clientId` for a run, generated on the phone (rule 6: resending never duplicates). It uses
 * the native UUID v4 generator of `expo-modules-core`, which every Expo app already ships, so no
 * extra library is needed. Throws if the generator is missing or returns something else, rather
 * than storing a run the server would reject.
 */
export function newClientId(): string {
  const value = uuid.v4().toLowerCase();
  if (!isClientId(value)) {
    throw new Error(`The native UUID generator returned an invalid clientId: ${value}`);
  }
  return value;
}
