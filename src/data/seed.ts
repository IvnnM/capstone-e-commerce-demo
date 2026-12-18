import type { Product } from '../types/entities';
import { STORAGE_PREFIX, saveCollection } from './db';

export const INITIAL_PRODUCTS: readonly Product[] = [
  {
    id: 'dry-acid-5kg',
    name: 'Dry Acid 5kg',
    description: 'Fast-dissolving pH reducer for balancing pool acidity.',
    price: 350,
    stock: 20,
    image: '/assets/images/products/dry-acid-5kg.png',
  },
  {
    id: 'fujichlon',
    name: 'Fuji Chlon 70%',
    description: 'Granular chlorine shock treatment for clear pool water.',
    price: 1200,
    stock: 15,
    image: '/assets/images/products/fujichlon.png',
  },
  {
    id: 'dicalite',
    name: 'Dicalite',
    description: 'Diatomaceous earth filter aid for crystal-clear filtration.',
    price: 450,
    stock: 18,
    image: '/assets/images/products/dicalite.png',
  },
  {
    id: 'muriatic-acid',
    name: 'Muriatic Acid',
    description: 'Pool-grade acid for lowering pH and cleaning surfaces.',
    price: 180,
    stock: 25,
    image: '/assets/images/products/muriatic-acid.png',
  },
  {
    id: 'neo-chlor',
    name: 'Neo-Chlor',
    description: 'Stabilized chlorine for daily pool sanitizing.',
    price: 480,
    stock: 16,
    image: '/assets/images/products/neo-chlor.png',
  },
  {
    id: 'algae-off',
    name: 'Algae Off',
    description: 'Concentrated algaecide that clears green pool water.',
    price: 320,
    stock: 12,
    image: '/assets/images/products/algae-off.png',
  },
];

/**
 * Initial seeded collections restored on every confirmed logout.
 * Later specs add entries here (for example `products: [...]`).
 */
export const INITIAL_SEED: Readonly<Record<string, readonly unknown[]>> = {
  products: INITIAL_PRODUCTS,
};

/** Seeds missing demo collections once so reloads keep stock changes. */
export function ensureSeedData(): void {
  if (typeof localStorage === 'undefined') return;

  for (const [collection, records] of Object.entries(INITIAL_SEED)) {
    try {
      if (localStorage.getItem(`${STORAGE_PREFIX}${collection}`) === null) {
        saveCollection(collection, [...records]);
      }
    } catch {
      // Seeding is best-effort when storage is unavailable.
    }
  }
}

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
