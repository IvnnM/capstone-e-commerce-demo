import { beforeEach, describe, expect, it } from 'vitest';
import { getCollection, saveCollection } from '../../src/data/db';
import {
  INITIAL_PRODUCTS,
  INITIAL_SEED,
  buildSeedOrders,
  ensureSeedData,
  reseedInitialData,
} from '../../src/data/seed';
import { getOrders, hasMapPin } from '../../src/data/shop';
import type { Order, Product } from '../../src/types/entities';
import { MemoryStorage, installMemoryStorage, installStorage } from './helpers';

let storage: MemoryStorage;

beforeEach(() => {
  storage = installMemoryStorage();
});

const FIXED_NOW = new Date(2026, 11, 19, 12, 0, 0);

describe('seeded demo data', () => {
  it('seeds 12 real products with thresholds and bundled images', () => {
    expect(INITIAL_PRODUCTS).toHaveLength(12);
    expect(INITIAL_SEED.products).toBe(INITIAL_PRODUCTS);
    expect(INITIAL_PRODUCTS.map((product) => product.id)).toEqual([
      'dry-acid-5kg',
      'fujichlon',
      'dicalite',
      'muriatic-acid',
      'neo-chlor',
      'algae-off',
      'dry-acid-25kg',
      'dadi-de-powder',
      'leaf-scoop',
      'telescopic-handle',
      'vacuum-head',
      'filter-parts',
    ]);
    for (const product of INITIAL_PRODUCTS) {
      expect(product.restockThreshold).toBe(5);
      expect(product.image).toMatch(/^\/assets\/images\/products\/[a-z0-9-]+\.png$/);
      expect(product.price).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(product.stock)).toBe(true);
    }
    expect(INITIAL_PRODUCTS.find((product) => product.id === 'filter-parts')?.stock).toBe(0);
    expect(INITIAL_PRODUCTS.find((product) => product.id === 'vacuum-head')?.stock).toBe(3);
    expect(INITIAL_PRODUCTS.find((product) => product.id === 'leaf-scoop')?.stock).toBe(4);
  });

  it('builds 12 historical orders with expected statuses, totals, items, and locations', () => {
    const orders = buildSeedOrders(FIXED_NOW);

    expect(orders).toHaveLength(12);
    expect(orders.map((order) => order.id)).toEqual([
      'ORD-0001',
      'ORD-0002',
      'ORD-0003',
      'ORD-0004',
      'ORD-0005',
      'ORD-0006',
      'ORD-0007',
      'ORD-0008',
      'ORD-0009',
      'ORD-0010',
      'ORD-0011',
      'ORD-0012',
    ]);
    expect(
      orders.reduce<Record<string, number>>((counts, order) => {
        counts[order.status] = (counts[order.status] ?? 0) + 1;
        return counts;
      }, {}),
    ).toEqual({ Delivered: 3, Declined: 2, 'To Ship': 4, Pending: 3 });
    expect(new Set(orders.map((order) => order.province))).toEqual(
      new Set(['Batangas', 'Cavite', 'Laguna', 'Quezon', 'Rizal']),
    );
    expect(new Set(orders.map((order) => order.customerEmail))).not.toContain(
      'customer@demo.example',
    );

    for (const order of orders) {
      expect(order.deliveryFee).toBe(50);
      expect(order.total).toBe(order.subtotal + 50);
      expect(order.subtotal).toBe(
        order.items.reduce((sum, item) => sum + item.lineTotal, 0),
      );
      expect(order.items.every((item) => item.quantity > 0)).toBe(true);
      expect(hasMapPin(order)).toBe(true);
      expect(order.phone.length).toBeGreaterThan(0);
      expect(order.address.length).toBeGreaterThan(0);
    }

    expect(
      orders.reduce((sum, order) => sum + order.total, 0),
    ).toBe(14210 + 1070 + 950);
    expect(orders.find((order) => order.id === 'ORD-0006')).toMatchObject({
      status: 'To Ship',
      customerName: 'Mark Bautista',
      customerEmail: 'mark.bautista@example.com',
      city: 'Calamba City',
      province: 'Laguna',
      subtotal: 1410,
      total: 1460,
    });
    expect(orders.find((order) => order.id === 'ORD-0011')).toMatchObject({
      status: 'Pending',
      city: 'Imus City',
      province: 'Cavite',
      total: 890,
    });
  });

  it('dates non-declined seeded orders across the trailing 12 months relative to now', () => {
    const orders = buildSeedOrders(FIXED_NOW);
    const months = [11, 10, 9, 8, 6, 5, 4, 3, 2, 1];

    for (const [index, monthsAgo] of months.entries()) {
      const createdAt = new Date(orders[index]!.createdAt);
      expect(createdAt.getFullYear()).toBe(2026);
      expect(createdAt.getMonth()).toBe(FIXED_NOW.getMonth() - monthsAgo);
      expect(createdAt.getDate()).toBe(10);
      expect(createdAt.getHours()).toBe(10);
    }

    const currentA = new Date(orders[10]!.createdAt);
    const currentB = new Date(orders[11]!.createdAt);
    expect(FIXED_NOW.getTime() - currentA.getTime()).toBe(12 * 24 * 60 * 60 * 1000);
    expect(FIXED_NOW.getTime() - currentB.getTime()).toBe(2 * 24 * 60 * 60 * 1000);
  });

  it('ensureSeedData seeds products and orders once and keeps later edits', () => {
    ensureSeedData();

    expect(getCollection<Product>('products')).toHaveLength(12);
    expect(getCollection<Order>('orders')).toHaveLength(12);
    expect(getOrders()).toHaveLength(12);

    const customProducts = [{ ...INITIAL_PRODUCTS[0]!, stock: 2 }];
    saveCollection('products', customProducts);
    ensureSeedData();

    expect(getCollection<Product>('products')).toHaveLength(1);
    expect(getCollection<Product>('products')[0]?.stock).toBe(2);
    expect(getCollection<Order>('orders')).toHaveLength(12);
  });

  it('seeds only missing collections', () => {
    saveCollection('products', [{ ...INITIAL_PRODUCTS[0]!, stock: 1 }]);

    ensureSeedData();

    expect(getCollection<Product>('products')).toHaveLength(1);
    expect(getCollection<Order>('orders')).toHaveLength(12);
  });

  it('reseedInitialData restores 12 products and 12 fresh orders', () => {
    saveCollection('products', []);
    saveCollection('orders', []);
    saveCollection('cart', [{ productId: 'dry-acid-5kg', quantity: 2 }]);
    storage.setItem('other-app-key', 'keep-me');

    const before = Date.now();
    reseedInitialData();
    const after = Date.now();

    expect(getCollection<Product>('products')).toEqual(INITIAL_PRODUCTS);
    const orders = getCollection<Order>('orders');
    expect(orders).toHaveLength(12);
    expect(orders.map((order) => order.id)).toEqual(
      buildSeedOrders(new Date(before)).map((order) => order.id),
    );
    expect(new Set(orders.map((order) => order.status))).toEqual(
      new Set(['Pending', 'To Ship', 'Delivered', 'Declined']),
    );
    const latestCurrent = new Date(orders[11]!.createdAt).getTime();
    expect(latestCurrent).toBeGreaterThanOrEqual(before - 2 * 24 * 60 * 60 * 1000 - 1000);
    expect(latestCurrent).toBeLessThanOrEqual(after - 2 * 24 * 60 * 60 * 1000 + 1000);
    expect(storage.getItem('other-app-key')).toBe('keep-me');

    orders.forEach((order) => {
      const parsed = new Date(order.createdAt);
      expect(parsed.getTime()).not.toBeNaN();
    });
  });

  it('tolerates unavailable storage while seeding', () => {
    const broken = new MemoryStorage();
    broken.setItem = () => {
      throw new Error('storage blocked');
    };
    installStorage(broken);

    expect(() => ensureSeedData()).not.toThrow();
    expect(() => reseedInitialData()).not.toThrow();
  });
});
