import { STORAGE_PREFIX } from './db';

export const DRAFT_PREFIX = `${STORAGE_PREFIX}draft:`;

function getStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function draftKey(key: string): string {
  return `${DRAFT_PREFIX}${key}`;
}

export function getDraft(key: string): string | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    return storage.getItem(draftKey(key));
  } catch {
    return null;
  }
}

export function saveDraft(key: string, value: string): void {
  const storage = getStorage();
  if (!storage) {
    throw new Error('Local storage is unavailable.');
  }
  storage.setItem(draftKey(key), value);
}

export function removeDraft(key: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(draftKey(key));
  } catch {
    // Draft cleanup is best-effort when storage is unavailable.
  }
}

/** Removes every unsaved form draft owned by the demo (`cec:v1:draft:`). */
export function clearAllDrafts(): void {
  const storage = getStorage();
  if (!storage) return;

  const draftKeys: string[] = [];
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const storageKey = storage.key(index);
      if (storageKey?.startsWith(DRAFT_PREFIX)) draftKeys.push(storageKey);
    }
  } catch {
    return;
  }

  for (const storageKey of draftKeys) {
    try {
      storage.removeItem(storageKey);
    } catch {
      // Best-effort cleanup; continue removing the remaining drafts.
    }
  }
}
