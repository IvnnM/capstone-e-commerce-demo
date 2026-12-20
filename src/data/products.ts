import type {
  CartItem,
  Product,
  ProductDeleteResult,
  ProductInput,
  ProductSaveResult,
  ProductStatus,
  ProductValidationErrors,
} from '../types/entities';
import { slugify } from './cities';
import { getCollection, saveCollection } from './db';
import { INITIAL_PRODUCTS, ensureSeedData } from './seed';

export const DEFAULT_RESTOCK_THRESHOLD = 5;

export interface ProductImagePreset {
  slug: string;
  label: string;
  path: string;
}

const PRESET_DEFINITIONS: ReadonlyArray<[slug: string, label: string]> = [
  ['dry-acid-5kg', 'Dry Acid 5kg'],
  ['fujichlon', 'Fuji Chlon 70%'],
  ['dicalite', 'Dicalite'],
  ['muriatic-acid', 'Muriatic Acid'],
  ['neo-chlor', 'Neo-Chlor'],
  ['algae-off', 'Algae Off'],
  ['dry-acid-25kg', 'Dry Acid 25kg'],
  ['dadi-de-powder', 'Dadi De Powder'],
  ['leaf-scoop', 'Leaf Scoop'],
  ['telescopic-handle', 'Telescopic Handle'],
  ['vacuum-head', 'Vacuum Head'],
  ['filter-parts', 'Filter Parts'],
];

export const PRODUCT_IMAGE_PRESETS: readonly ProductImagePreset[] =
  PRESET_DEFINITIONS.map(([slug, label]) => ({
    slug,
    label,
    path: `/assets/images/products/${slug}.png`,
  }));

const PRESET_PATHS = new Set(PRODUCT_IMAGE_PRESETS.map((preset) => preset.path));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates and normalizes a stored product record. Missing
 * `restockThreshold` normalizes to 5; any other invalid field rejects it.
 */
export function parseProduct(value: unknown): Product | null {
  if (!isRecord(value)) return null;
  const {
    id,
    name,
    description,
    price,
    stock,
    restockThreshold,
    image,
  } = value;

  if (typeof id !== 'string' || id.trim().length === 0) return null;
  if (typeof name !== 'string' || name.trim().length === 0) return null;
  if (typeof description !== 'string') return null;
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    return null;
  }
  if (typeof stock !== 'number' || !Number.isInteger(stock) || stock < 0) {
    return null;
  }
  if (typeof image !== 'string' || !PRESET_PATHS.has(image)) return null;

  let threshold = DEFAULT_RESTOCK_THRESHOLD;
  if (restockThreshold !== undefined) {
    if (
      typeof restockThreshold !== 'number' ||
      !Number.isInteger(restockThreshold) ||
      restockThreshold < 0
    ) {
      return null;
    }
    threshold = restockThreshold;
  }

  return {
    id,
    name: name.trim(),
    description,
    price,
    stock,
    restockThreshold: threshold,
    image,
  };
}

export function getProductStatus(product: Product): ProductStatus {
  if (product.stock === 0) return 'Out of stock';
  if (product.stock <= product.restockThreshold) return 'Low stock';
  return 'In stock';
}

export function getProducts(): Product[] {
  ensureSeedData();
  const stored = getCollection<unknown>('products')
    .map(parseProduct)
    .filter((product): product is Product => product !== null);
  const products =
    stored.length > 0
      ? stored
      : INITIAL_PRODUCTS.map((product) => ({
          ...product,
          restockThreshold: product.restockThreshold ?? DEFAULT_RESTOCK_THRESHOLD,
        }));
  return products.map((product) => ({ ...product }));
}

export function validateProductInput(
  input: ProductInput,
): ProductValidationErrors {
  const errors: ProductValidationErrors = {};

  if (typeof input.name !== 'string' || input.name.trim().length === 0) {
    errors.name = 'Product name is required.';
  }
  if (
    typeof input.price !== 'number' ||
    !Number.isFinite(input.price) ||
    input.price < 0
  ) {
    errors.price = 'Enter a price of 0 or more.';
  }
  if (
    typeof input.stock !== 'number' ||
    !Number.isInteger(input.stock) ||
    input.stock < 0
  ) {
    errors.stock = 'Stock must be a whole number of 0 or more.';
  }
  if (
    typeof input.restockThreshold !== 'number' ||
    !Number.isInteger(input.restockThreshold) ||
    input.restockThreshold < 0
  ) {
    errors.restockThreshold =
      'Restock threshold must be a whole number of 0 or more.';
  }
  if (typeof input.image !== 'string' || !PRESET_PATHS.has(input.image)) {
    errors.image = 'Choose a product image.';
  }

  return errors;
}

function hasErrors(errors: ProductValidationErrors): boolean {
  return Object.keys(errors).length > 0;
}

function normalizeInput(input: ProductInput): ProductInput {
  return {
    name: typeof input.name === 'string' ? input.name.trim() : '',
    description:
      typeof input.description === 'string' ? input.description.trim() : '',
    price: input.price,
    stock: input.stock,
    restockThreshold: input.restockThreshold,
    image: input.image,
  };
}

function generateProductId(
  name: string,
  existing: readonly Product[],
): string {
  const base = slugify(name) || 'product';
  const ids = new Set(existing.map((product) => product.id));
  if (!ids.has(base)) return base;
  let suffix = 2;
  while (ids.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

function validationError(errors: ProductValidationErrors): ProductSaveResult {
  return { ok: false, reason: 'validation', errors };
}

export function createProduct(input: ProductInput): ProductSaveResult {
  const errors = validateProductInput(input);
  if (hasErrors(errors)) return validationError(errors);

  const products = getProducts();
  const normalized = normalizeInput(input);
  const product: Product = {
    id: generateProductId(normalized.name, products),
    name: normalized.name,
    description: normalized.description,
    price: normalized.price,
    stock: normalized.stock,
    restockThreshold: normalized.restockThreshold,
    image: normalized.image,
  };
  const nextProducts = [...products, product];

  try {
    saveCollection('products', nextProducts);
  } catch {
    return { ok: false, reason: 'storage-error' };
  }
  return { ok: true, product: { ...product }, products: nextProducts.map((p) => ({ ...p })) };
}

export function updateProduct(
  id: string,
  input: ProductInput,
): ProductSaveResult {
  const products = getProducts();
  const existing = products.find((product) => product.id === id);
  if (!existing) return { ok: false, reason: 'not-found' };

  const errors = validateProductInput(input);
  if (hasErrors(errors)) return validationError(errors);

  const normalized = normalizeInput(input);
  const updated: Product = {
    id: existing.id,
    name: normalized.name,
    description: normalized.description,
    price: normalized.price,
    stock: normalized.stock,
    restockThreshold: normalized.restockThreshold,
    image: normalized.image,
  };
  const nextProducts = products.map((product) =>
    product.id === id ? updated : product,
  );

  try {
    saveCollection('products', nextProducts);
  } catch {
    return { ok: false, reason: 'storage-error' };
  }
  return { ok: true, product: { ...updated }, products: nextProducts.map((p) => ({ ...p })) };
}

export function deleteProduct(id: string): ProductDeleteResult {
  const products = getProducts();
  if (!products.some((product) => product.id === id)) {
    return { ok: false, reason: 'not-found' };
  }

  const nextProducts = products.filter((product) => product.id !== id);
  const previousCart = getCollection<unknown>('cart');
  const nextCart = previousCart.filter(
    (entry) =>
      !(isRecord(entry) && (entry as Partial<CartItem>).productId === id),
  );

  try {
    saveCollection('products', nextProducts);
    saveCollection('cart', nextCart);
  } catch {
    try {
      saveCollection('products', products);
    } catch {
      // Best-effort rollback when storage is unavailable.
    }
    try {
      saveCollection('cart', previousCart);
    } catch {
      // Best-effort rollback when storage is unavailable.
    }
    return { ok: false, reason: 'storage-error' };
  }

  return { ok: true, products: nextProducts.map((product) => ({ ...product })) };
}
