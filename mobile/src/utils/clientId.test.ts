import { randomUUID } from 'node:crypto';

import { isClientId, newClientId } from './clientId';

type ExpoGlobal = { expo?: { uuidv4?: () => string } };

describe('newClientId', () => {
  const globals = globalThis as ExpoGlobal;
  const original = globals.expo;

  afterEach(() => {
    globals.expo = original;
  });

  it('returns a lowercase UUID v4 from the native generator, different every time', () => {
    globals.expo = { ...original, uuidv4: () => randomUUID().toUpperCase() };

    const ids = Array.from({ length: 50 }, () => newClientId());

    for (const id of ids) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('throws instead of storing a run with an id the server would reject', () => {
    globals.expo = { ...original, uuidv4: () => 'not-a-uuid' };

    expect(() => newClientId()).toThrow('invalid clientId');
  });
});

describe('isClientId', () => {
  it('accepts only UUID version 4', () => {
    expect(isClientId('3b241101-e2bb-4255-8caf-4136c566a962')).toBe(true);
    expect(isClientId('3b241101-e2bb-1255-8caf-4136c566a962')).toBe(false);
    expect(isClientId('')).toBe(false);
  });
});
