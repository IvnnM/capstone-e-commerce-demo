import { saveCollection } from './db';

/**
 * Initial seeded collections restored on every confirmed logout.
 * In this slice the only demo data is the static account list in
 * `src/auth/roles.ts`, so there are no stored collections to re-seed yet.
 * Later specs add entries here (for example `products: [...]`).
 */
export const INITIAL_SEED: Readonly<Record<string, readonly unknown[]>> = {};

/** Restores the initial demo collections after stored data has been wiped. */
export function reseedInitialData(): void {
  for (const [collection, records] of Object.entries(INITIAL_SEED)) {
    try {
      saveCollection(collection, [...records]);
    } catch {
      // The user still ends signed out even if storage is unavailable.
    }
  }
}
