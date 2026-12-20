import { beforeEach, describe, expect, it } from 'vitest';
import { getCollection, saveCollection } from '../../src/data/db';
import {
  DEFAULT_RESTOCK_THRESHOLD,
  PRODUCT_IMAGE_PRESETS,
  createProduct,
  deleteProduct,
  getProductStatus,
  getProducts,
  parseProduct,
  updateProduct,
} from '../../src/data/products';
import { INITIAL_PRODUCTS } from '../../src/data/seed';
import type { CartItem, Product, ProductInput } from '../../src/types/entities';
import { MemoryStorage, installMemoryStorage } from './helpers';

let storage: MemoryStorage;

beforeEach(() => {
  storage = installMemoryStorage();
});

function productInput(overrides: Partial<ProductInput> = {}): ProductInput {
  return {
    name: 'Test Chlorine',
    description: 'Granular test chlorine.',
    price: 500,
    stock: 10,
    restockThreshold: 5,
    image: '/assets/images/products/neo-chlor.png',
    ...overrides,
  };
}

function requireProduct(products: readonly Product[], id: string): Product {
  const product = products.find((candidate) => candidate.id === id);
  if (!product) throw new Error(`Missing product ${id}`);
  return product;
}

describe('product catalog helpers', () => {
  it('exposes 12 bundled image presets', () => {
    expect(PRODUCT_IMAGE_PRESETS).toHaveLength(12);
    expect(new Set(PRODUCT_IMAGE_PRESETS.map((preset) => preset.path)).size).toBe(12);
    for (const preset of PRODUCT_IMAGE_PRESETS) {
      expect(preset.path).toBe(`/assets/images/products/${preset.slug}.png`);
    }
    expect(PRODUCT_IMAGE_PRESETS.map((preset) => preset.slug)).toEqual(
      expect.arrayContaining([
        'dry-acid-5kg',
        'filter-parts',
        'leaf-scoop',
        'vacuum-head',
      ]),
    );
  });

  it('seeds the 12 starter products with normalized thresholds', () => {
    const products = getProducts();

    expect(products).toHaveLength(12);
    expect(products).toEqual(INITIAL_PRODUCTS);
    expect(products.every((product) => product.restockThreshold === 5)).toBe(true);
    expect(products[0]).toEqual(INITIAL_PRODUCTS[0]);
    expect(products[0]).not.toBe(INITIAL_PRODUCTS[0]);
    expect(JSON.parse(storage.getItem('cec:v1:products') ?? '[]')).toHaveLength(12);
  });

  it('normalizes legacy products missing restockThreshold to 5 and drops malformed records', () => {
    const legacy = { ...INITIAL_PRODUCTS[0] } as Record<string, unknown>;
    delete legacy.restockThreshold;
    saveCollection('products', [
      legacy,
      { ...INITIAL_PRODUCTS[1], restockThreshold: 'five' },
      { ...INITIAL_PRODUCTS[2], restockThreshold: -1 },
      { ...INITIAL_PRODUCTS[3], restockThreshold: 1.5 },
      { id: 'broken' },
    ]);

    const products = getProducts();

    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({
      id: 'dry-acid-5kg',
      restockThreshold: DEFAULT_RESTOCK_THRESHOLD,
    });
    expect(parseProduct({ ...INITIAL_PRODUCTS[0], image: '/elsewhere.png' })).toBeNull();
  });

  it('derives stock status from stock and threshold', () => {
    const base: Product = { ...INITIAL_PRODUCTS[0]!, restockThreshold: 5 };
    expect(getProductStatus({ ...base, stock: 0 })).toBe('Out of stock');
    expect(getProductStatus({ ...base, stock: 1 })).toBe('Low stock');
    expect(getProductStatus({ ...base, stock: 5 })).toBe('Low stock');
    expect(getProductStatus({ ...base, stock: 6 })).toBe('In stock');
    expect(getProductStatus({ ...base, stock: 3, restockThreshold: 2 })).toBe('In stock');
  });

  it('creates products with unique kebab-case IDs and persists them', () => {
    const first = createProduct(productInput());
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.product).toMatchObject({
      id: 'test-chlorine',
      name: 'Test Chlorine',
      description: 'Granular test chlorine.',
      price: 500,
      stock: 10,
      restockThreshold: 5,
      image: '/assets/images/products/neo-chlor.png',
    });
    expect(first.products).toHaveLength(13);

    const duplicate = createProduct(productInput());
    expect(duplicate.ok).toBe(true);
    if (!duplicate.ok) return;
    expect(duplicate.product.id).toBe('test-chlorine-2');

    const accented = createProduct(productInput({ name: 'Biñan Pool Cleaner' }));
    expect(accented.ok).toBe(true);
    if (!accented.ok) return;
    expect(accented.product.id).toBe('binan-pool-cleaner');
    expect(getProducts()).toHaveLength(15);
    expect(JSON.parse(storage.getItem('cec:v1:products') ?? '[]')).toHaveLength(15);
  });

  it('rejects invalid create input with field-associated messages and saves nothing', () => {
    const result = createProduct({
      name: '   ',
      description: '',
      price: -1,
      stock: 1.5,
      restockThreshold: -2,
      image: '/assets/images/products/unknown.png',
    });

    expect(result).toEqual({
      ok: false,
      reason: 'validation',
      errors: {
        name: 'Product name is required.',
        price: 'Enter a price of 0 or more.',
        stock: 'Stock must be a whole number of 0 or more.',
        restockThreshold: 'Restock threshold must be a whole number of 0 or more.',
        image: 'Choose a product image.',
      },
    });

    const nonNumeric = createProduct(
      productInput({
        price: Number.NaN,
        stock: Number.POSITIVE_INFINITY,
        restockThreshold: 2.5,
      }),
    );
    expect(nonNumeric.ok).toBe(false);
    if (!nonNumeric.ok) {
      expect(nonNumeric.reason).toBe('validation');
    }
    expect(getProducts()).toHaveLength(12);
  });

  it('updates every editable field while preserving the existing ID', () => {
    const result = updateProduct('leaf-scoop', {
      name: 'Leaf Scoop Pro',
      description: 'Upgraded leaf scoop.',
      price: 400,
      stock: 8,
      restockThreshold: 2,
      image: '/assets/images/products/telescopic-handle.png',
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.product).toEqual({
      id: 'leaf-scoop',
      name: 'Leaf Scoop Pro',
      description: 'Upgraded leaf scoop.',
      price: 400,
      stock: 8,
      restockThreshold: 2,
      image: '/assets/images/products/telescopic-handle.png',
    });
    expect(requireProduct(getProducts(), 'leaf-scoop')).toEqual(result.product);

    expect(updateProduct('missing-product', productInput())).toEqual({
      ok: false,
      reason: 'not-found',
    });
    const invalid = updateProduct('leaf-scoop', productInput({ name: '' }));
    expect(invalid).toEqual({
      ok: false,
      reason: 'validation',
      errors: { name: 'Product name is required.' },
    });
    expect(requireProduct(getProducts(), 'leaf-scoop').name).toBe('Leaf Scoop Pro');
  });

  it('deletes a product and prunes it from the cart while keeping order snapshots', () => {
    saveCollection('cart', [
      { productId: 'dry-acid-5kg', quantity: 2 },
      { productId: 'leaf-scoop', quantity: 1 },
    ]);
    saveCollection('orders', [
      {
        id: 'ORD-0001',
        customerName: 'Maria Santos',
        customerEmail: 'maria.santos@example.com',
        phone: '0917 555 0101',
        address: '12 Poblacion Rd',
        note: '',
        paymentMethod: 'Cash on Delivery',
        items: [
          {
            productId: 'leaf-scoop',
            name: 'Leaf Scoop',
            image: '/assets/images/products/leaf-scoop.png',
            unitPrice: 350,
            quantity: 1,
            lineTotal: 350,
          },
        ],
        subtotal: 350,
        deliveryFee: 50,
        total: 400,
        status: 'Delivered',
        createdAt: '2026-12-01T02:00:00.000Z',
      },
    ]);

    const result = deleteProduct('leaf-scoop');

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.products).toHaveLength(11);
    expect(result.products.some((product) => product.id === 'leaf-scoop')).toBe(false);
    expect(getProducts()).toHaveLength(11);
    expect(getCollection<CartItem>('cart')).toEqual([
      { productId: 'dry-acid-5kg', quantity: 2 },
    ]);
    expect(getCollection<{ id: string; items: { productId: string }[] }>('orders')[0]?.items[0]?.productId).toBe(
      'leaf-scoop',
    );
    expect(deleteProduct('leaf-scoop')).toEqual({ ok: false, reason: 'not-found' });
  });

  it('rolls back product and cart writes when storage fails', () => {
    const originalSetItem = storage.setItem.bind(storage);
    storage.setItem = (key: string, value: string) => {
      if (key === 'cec:v1:products') throw new Error('quota exceeded');
      originalSetItem(key, value);
    };

    expect(createProduct(productInput())).toEqual({
      ok: false,
      reason: 'storage-error',
    });
    expect(updateProduct('leaf-scoop', productInput({ name: 'Changed' }))).toEqual({
      ok: false,
      reason: 'storage-error',
    });
    expect(deleteProduct('leaf-scoop')).toEqual({
      ok: false,
      reason: 'storage-error',
    });
    expect(requireProduct(getProducts(), 'leaf-scoop').name).toBe('Leaf Scoop');

    saveCollection('cart', [{ productId: 'leaf-scoop', quantity: 1 }]);
    storage.setItem = (key: string, value: string) => {
      if (key === 'cec:v1:cart') throw new Error('quota exceeded');
      originalSetItem(key, value);
    };
    expect(deleteProduct('leaf-scoop')).toEqual({
      ok: false,
      reason: 'storage-error',
    });
    expect(getProducts()).toHaveLength(12);
    expect(getCollection<CartItem>('cart')).toEqual([
      { productId: 'leaf-scoop', quantity: 1 },
    ]);
  });
});
