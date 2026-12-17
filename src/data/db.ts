import type { Session } from '../types/entities';
import { DEMO_ACCOUNTS, isRole } from '../auth/roles';

export const STORAGE_PREFIX = 'cec:v1:';
export const SESSION_KEY = `${STORAGE_PREFIX}session`;

function getStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function readRaw(storageKey: string): string | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    return storage.getItem(storageKey);
  } catch {
    return null;
  }
}

function writeRaw(storageKey: string, value: string): void {
  const storage = getStorage();
  if (!storage) {
    throw new Error('Local storage is unavailable.');
  }
  storage.setItem(storageKey, value);
}

function removeRaw(storageKey: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(storageKey);
  } catch {
    // Cleanup is best-effort when storage is unavailable.
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSessionValue(value: unknown): Session | null {
  if (!isRecord(value)) return null;

  const { email, name, role, loggedInAt } = value;
  if (typeof email !== 'string' || typeof name !== 'string') return null;
  if (typeof loggedInAt !== 'string' || !isRole(role)) return null;
  if (name.trim().length === 0) return null;

  const normalizedEmail = email.trim().toLowerCase();
  const knownAccount = DEMO_ACCOUNTS.some(
    (account) => account.email === normalizedEmail,
  );
  if (!knownAccount) return null;

  const timestamp = Date.parse(loggedInAt);
  if (Number.isNaN(timestamp)) return null;

  return { email: normalizedEmail, name, role, loggedInAt };
}

export function getSession(): Session | null {
  const raw = readRaw(SESSION_KEY);
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    const session = parseSessionValue(parsed);
    if (!session) {
      removeRaw(SESSION_KEY);
      return null;
    }
    return session;
  } catch {
    removeRaw(SESSION_KEY);
    return null;
  }
}

/** Persists the session. Storage failures are surfaced to the caller. */
export function setSession(session: Session): void {
  writeRaw(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  removeRaw(SESSION_KEY);
}

/**
 * Removes every key owned by the demo (`cec:v1:` prefix), including the
 * session and drafts. Unrelated keys on the same origin are left untouched.
 */
export function clearAllData(): void {
  const storage = getStorage();
  if (!storage) return;

  const ownedKeys: string[] = [];
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const storageKey = storage.key(index);
      if (storageKey?.startsWith(STORAGE_PREFIX)) ownedKeys.push(storageKey);
    }
  } catch {
    return;
  }

  for (const storageKey of ownedKeys) {
    try {
      storage.removeItem(storageKey);
    } catch {
      // Best-effort cleanup; continue removing the remaining demo keys.
    }
  }
}

export function getCollection<T>(name: string): T[] {
  const raw = readRaw(`${STORAGE_PREFIX}${name}`);
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function saveCollection<T>(name: string, items: T[]): void {
  writeRaw(`${STORAGE_PREFIX}${name}`, JSON.stringify(items));
}
