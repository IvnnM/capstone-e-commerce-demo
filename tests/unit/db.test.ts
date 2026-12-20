import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearAllData,
  clearSession,
  getCollection,
  getSession,
  saveCollection,
  SESSION_KEY,
  setSession,
  STORAGE_PREFIX,
} from '../../src/data/db';
import {
  clearAllDrafts,
  DRAFT_PREFIX,
  draftKey,
  getDraft,
  removeDraft,
  saveDraft,
} from '../../src/data/drafts';
import { INITIAL_SEED, reseedInitialData } from '../../src/data/seed';
import type { Session } from '../../src/types/entities';
import { installMemoryStorage, installStorage, MemoryStorage } from './helpers';

function validSession(overrides: Partial<Session> = {}): Session {
  return {
    email: 'customer@demo.example',
    name: 'Demo Customer',
    role: 'Customer',
    loggedInAt: '2026-12-18T08:00:00.000Z',
    ...overrides,
  };
}

function keysIn(storage: Storage): string[] {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key !== null) keys.push(key);
  }
  return keys;
}

describe('localStorage persistence layer', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = installMemoryStorage();
  });

  it('uses the cec:v1: namespace and stores the session at cec:v1:session', () => {
    expect(STORAGE_PREFIX).toBe('cec:v1:');
    expect(SESSION_KEY).toBe('cec:v1:session');
    expect(DRAFT_PREFIX).toBe('cec:v1:draft:');

    const session = validSession();
    setSession(session);

    expect(storage.getItem('cec:v1:session')).toBe(JSON.stringify(session));
    expect(getSession()).toEqual(session);
  });

  it('returns null when no session is stored', () => {
    expect(getSession()).toBeNull();
  });

  it.each([
    ['malformed JSON', '{not-json'],
    ['null value', 'null'],
    ['array value', '[]'],
    ['empty object', '{}'],
    ['missing loggedInAt', JSON.stringify({ email: 'customer@demo.example', name: 'Demo Customer', role: 'Customer' })],
    ['unknown role', JSON.stringify(validSession({ role: 'Admin' as Session['role'] }))],
    ['unknown email', JSON.stringify(validSession({ email: 'stranger@example.com' }))],
    ['former personnel email', JSON.stringify(validSession({ email: 'personnel@demo.example' }))],
    ['empty name', JSON.stringify(validSession({ name: '   ' }))],
    ['invalid timestamp', JSON.stringify(validSession({ loggedInAt: 'not-a-date' }))],
    ['non-string email', JSON.stringify({ ...validSession(), email: 42 })],
  ])('discards and removes an invalid session (%s)', (_label, raw) => {
    storage.setItem('cec:v1:session', raw);

    expect(getSession()).toBeNull();
    expect(storage.getItem('cec:v1:session')).toBeNull();
  });

  it('accepts the demo account identity with any known active role and a valid timestamp', () => {
    const switched = validSession({ role: 'Personnel' });
    setSession(switched);

    expect(getSession()).toEqual(switched);
  });

  it('surfaces storage write failures from setSession', () => {
    const broken = new MemoryStorage();
    broken.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    installStorage(broken);

    expect(() => setSession(validSession())).toThrow('QuotaExceededError');
  });

  it('returns null and tolerates exceptions when storage cannot be read', () => {
    const broken = new MemoryStorage();
    broken.getItem = () => {
      throw new Error('SecurityError');
    };
    installStorage(broken);

    expect(getSession()).toBeNull();
    expect(() => clearSession()).not.toThrow();
  });

  it('clears only the session key with clearSession', () => {
    storage.setItem('cec:v1:session', JSON.stringify(validSession()));
    storage.setItem('cec:v1:products', '[]');
    storage.setItem('other-app-key', 'keep-me');

    clearSession();

    expect(keysIn(storage).sort()).toEqual(['cec:v1:products', 'other-app-key']);
  });

  it('clearAllData removes every cec:v1: key and leaves unrelated keys untouched', () => {
    storage.setItem('cec:v1:session', JSON.stringify(validSession()));
    storage.setItem('cec:v1:demo-record', '{"id":1}');
    storage.setItem('cec:v1:draft:product-form', '{"name":"Draft"}');
    storage.setItem('cec:v1:products', '[{"id":1}]');
    storage.setItem('cec:v10:other-namespace', 'keep');
    storage.setItem('pgd:v1:projects', '[]');
    storage.setItem('other-app-key', 'keep-me');

    clearAllData();

    expect(keysIn(storage).sort()).toEqual([
      'cec:v10:other-namespace',
      'other-app-key',
      'pgd:v1:projects',
    ]);
    expect(storage.getItem('other-app-key')).toBe('keep-me');
    expect(storage.getItem('cec:v10:other-namespace')).toBe('keep');
  });

  it('clearAllData is best-effort when storage raises exceptions', () => {
    storage.setItem('cec:v1:first', '1');
    storage.setItem('cec:v1:second', '2');
    storage.setItem('cec:v1:third', '3');
    storage.setItem('other-app-key', 'keep-me');

    const originalRemove = storage.removeItem.bind(storage);
    storage.removeItem = (key: string) => {
      if (key === 'cec:v1:second') throw new Error('remove failed');
      originalRemove(key);
    };

    expect(() => clearAllData()).not.toThrow();
    expect(keysIn(storage).sort()).toEqual(['cec:v1:second', 'other-app-key']);
  });

  it('clearAllData tolerates unavailable storage', () => {
    const broken = new MemoryStorage();
    Object.defineProperty(broken, 'length', {
      get() {
        throw new Error('storage blocked');
      },
    });
    installStorage(broken);

    expect(() => clearAllData()).not.toThrow();
  });

  it('reads and writes namespaced collections', () => {
    expect(getCollection('products')).toEqual([]);
    saveCollection('products', [{ id: 1, name: 'Chlorine' }]);

    expect(storage.getItem('cec:v1:products')).toBe(
      JSON.stringify([{ id: 1, name: 'Chlorine' }]),
    );
    expect(getCollection<{ id: number; name: string }>('products')).toEqual([
      { id: 1, name: 'Chlorine' },
    ]);

    storage.setItem('cec:v1:products', '{broken');
    expect(getCollection('products')).toEqual([]);
    storage.setItem('cec:v1:products', '{"not":"an array"}');
    expect(getCollection('products')).toEqual([]);
  });

  it('manages drafts under cec:v1:draft: with clearAllDrafts limited to drafts', () => {
    expect(draftKey('product-form')).toBe('cec:v1:draft:product-form');
    saveDraft('product-form', '{"name":"Draft"}');
    expect(storage.getItem('cec:v1:draft:product-form')).toBe('{"name":"Draft"}');
    expect(getDraft('product-form')).toBe('{"name":"Draft"}');

    storage.setItem('cec:v1:session', JSON.stringify(validSession()));
    storage.setItem('cec:v1:products', '[]');
    storage.setItem('cec:v1:draft:second', 'draft-2');
    storage.setItem('other-app-key', 'keep-me');

    clearAllDrafts();

    expect(keysIn(storage).sort()).toEqual([
      'cec:v1:products',
      'cec:v1:session',
      'other-app-key',
    ]);
    expect(getDraft('product-form')).toBeNull();
  });

  it('removes a single draft without touching other drafts', () => {
    saveDraft('a', '1');
    saveDraft('b', '2');

    removeDraft('a');

    expect(getDraft('a')).toBeNull();
    expect(getDraft('b')).toBe('2');
  });

  it('reseedInitialData restores seeded collections and leaves unrelated keys alone', () => {
    storage.setItem('other-app-key', 'keep-me');

    expect(INITIAL_SEED.products).toBeDefined();
    expect(() => reseedInitialData()).not.toThrow();
    expect(keysIn(storage).sort()).toEqual([
      'cec:v1:orders',
      'cec:v1:products',
      'other-app-key',
    ]);
    expect(getCollection('products')).toHaveLength(12);
    expect(getCollection('orders')).toHaveLength(12);
  });

  it('reseedInitialData tolerates unavailable storage', () => {
    const broken = new MemoryStorage();
    broken.setItem = () => {
      throw new Error('storage blocked');
    };
    installStorage(broken);

    expect(() => reseedInitialData()).not.toThrow();
  });
});
