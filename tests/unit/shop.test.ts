import { beforeEach, describe, expect, it } from 'vitest';
import { getCollection, saveCollection } from '../../src/data/db';
import { INITIAL_PRODUCTS } from '../../src/data/seed';
import {
  DELIVERY_FEE,
  ORDER_STATUSES,
  addToCart,
  formatOrderDate,
  formatPaymentMethod,
  getCart,
  getCartCount,
  getCartLines,
  getCartSubtotal,
  getCustomerOrders,
  getOrderQueue,
  getOrders,
  getProducts,
  placeOrder,
  removeFromCart,
  saveCart,
  updateCartQuantity,
  updateOrderStatus,
} from '../../src/data/shop';
import { MemoryStorage, installMemoryStorage, installStorage } from './helpers';
import type { CartItem, Product } from '../../src/types/entities';

let storage: MemoryStorage;

beforeEach(() => {
  storage = installMemoryStorage();
});

function requireProduct(products: readonly Product[], id: string): Product {
  const product = products.find((candidate) => candidate.id === id);
  if (!product) throw new Error(`Missing product ${id}`);
  return product;
}

function baseOrderInput(products: readonly Product[], cart: readonly CartItem[]) {
  return {
    customerName: 'Demo Customer',
    customerEmail: 'customer@demo.example',
    phone: '0917 555 0100',
    address: '123 Pool Lane, Makati',
    note: 'Leave at the gate',
    paymentMethod: 'GCash' as const,
    cart,
    products,
    now: new Date('2026-12-19T08:00:00.000Z'),
  };
}

describe('shop catalog and cart helpers', () => {
  it('seeds the six starter products once and returns copies', () => {
    const products = getProducts();

    expect(products).toHaveLength(6);
    expect(products[0]).toEqual(INITIAL_PRODUCTS[0]);
    expect(products).not.toBe(INITIAL_PRODUCTS);
    expect(products[0]).not.toBe(INITIAL_PRODUCTS[0]);
    expect(JSON.parse(storage.getItem('cec:v1:products') ?? '[]')).toHaveLength(6);
  });

  it('keeps saved stock changes and drops malformed stored products', () => {
    saveCollection('products', [{ ...INITIAL_PRODUCTS[0], stock: 3 }, { id: 'broken' }]);

    const products = getProducts();

    expect(products).toHaveLength(1);
    expect(requireProduct(products, 'dry-acid-5kg').stock).toBe(3);

    storage.setItem('cec:v1:products', '{not-json');
    expect(getProducts()).toHaveLength(6);
  });

  it('filters malformed stored cart entries', () => {
    saveCollection('cart', [
      { productId: 'dry-acid-5kg', quantity: 2 },
      { productId: '', quantity: 1 },
      { productId: 'fujichlon', quantity: 0 },
      { productId: 'dicalite', quantity: 1.5 },
      'nope',
    ]);

    expect(getCart()).toEqual([{ productId: 'dry-acid-5kg', quantity: 2 }]);
  });

  it('adds and accumulates cart quantities while enforcing stock', () => {
    const products = getProducts();
    const dry = requireProduct(products, 'dry-acid-5kg');

    let cart = addToCart([], dry.id, 2, products);
    expect(cart).toEqual([{ productId: dry.id, quantity: 2 }]);

    cart = addToCart(cart ?? [], dry.id, 3, products);
    expect(cart).toEqual([{ productId: dry.id, quantity: 5 }]);

    expect(addToCart(cart ?? [], dry.id, 16, products)).toBeNull();
    expect(addToCart([], 'missing-product', 1, products)).toBeNull();
    expect(addToCart([], dry.id, 0, products)).toBeNull();
    expect(addToCart([], dry.id, 1.5, products)).toBeNull();
  });

  it('updates and removes cart lines with stock checks', () => {
    const products = getProducts();
    const cart: CartItem[] = [
      { productId: 'dry-acid-5kg', quantity: 2 },
      { productId: 'fujichlon', quantity: 1 },
    ];

    expect(updateCartQuantity(cart, 'dry-acid-5kg', 10, products)).toEqual([
      { productId: 'dry-acid-5kg', quantity: 10 },
      { productId: 'fujichlon', quantity: 1 },
    ]);
    expect(updateCartQuantity(cart, 'dry-acid-5kg', 21, products)).toBeNull();
    expect(updateCartQuantity(cart, 'dry-acid-5kg', 0, products)).toBeNull();
    expect(updateCartQuantity(cart, 'missing-product', 1, products)).toBeNull();
    expect(removeFromCart(cart, 'dry-acid-5kg')).toEqual([
      { productId: 'fujichlon', quantity: 1 },
    ]);
  });

  it('computes cart count, lines, and subtotal while skipping missing products', () => {
    const products = getProducts();
    const cart: CartItem[] = [
      { productId: 'dry-acid-5kg', quantity: 2 },
      { productId: 'missing-product', quantity: 1 },
      { productId: 'fujichlon', quantity: 1 },
    ];

    const lines = getCartLines(cart, products);

    expect(getCartCount(cart)).toBe(4);
    expect(lines).toHaveLength(2);
    expect(lines.map((line) => line.lineTotal)).toEqual([700, 1200]);
    expect(getCartSubtotal(lines)).toBe(1900);
  });

  it('persists cart writes and reports storage failures', () => {
    expect(saveCart([{ productId: 'dry-acid-5kg', quantity: 2 }])).toBe(true);
    expect(getCart()).toEqual([{ productId: 'dry-acid-5kg', quantity: 2 }]);

    const broken = new MemoryStorage();
    broken.setItem = () => {
      throw new Error('storage blocked');
    };
    installStorage(broken);
    expect(saveCart([{ productId: 'dry-acid-5kg', quantity: 1 }])).toBe(false);
  });
});

describe('placeOrder', () => {
  it('creates a pending order, decrements stock once, and clears the cart', () => {
    const products = getProducts();
    saveCart([
      { productId: 'dry-acid-5kg', quantity: 2 },
      { productId: 'fujichlon', quantity: 1 },
    ]);

    const result = placeOrder(
      baseOrderInput(products, [
        { productId: 'dry-acid-5kg', quantity: 2 },
        { productId: 'fujichlon', quantity: 1 },
      ]),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.order).toMatchObject({
      id: 'ORD-0001',
      customerName: 'Demo Customer',
      customerEmail: 'customer@demo.example',
      phone: '0917 555 0100',
      address: '123 Pool Lane, Makati',
      note: 'Leave at the gate',
      paymentMethod: 'GCash',
      subtotal: 1900,
      deliveryFee: DELIVERY_FEE,
      total: 1950,
      status: 'Pending',
      createdAt: '2026-12-19T08:00:00.000Z',
    });
    expect(result.order.items).toEqual([
      {
        productId: 'dry-acid-5kg',
        name: 'Dry Acid 5kg',
        image: '/assets/images/products/dry-acid-5kg.png',
        unitPrice: 350,
        quantity: 2,
        lineTotal: 700,
      },
      {
        productId: 'fujichlon',
        name: 'Fuji Chlon 70%',
        image: '/assets/images/products/fujichlon.png',
        unitPrice: 1200,
        quantity: 1,
        lineTotal: 1200,
      },
    ]);

    expect(requireProduct(result.products, 'dry-acid-5kg').stock).toBe(18);
    expect(requireProduct(result.products, 'fujichlon').stock).toBe(14);
    expect(requireProduct(result.products, 'dicalite').stock).toBe(18);
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(18);
    expect(getOrders()).toEqual([result.order]);
    expect(getCart()).toEqual([]);
    expect(getCollection('cart')).toEqual([]);
  });

  it('increments order ids across saved orders', () => {
    const products = getProducts();
    const first = placeOrder(
      baseOrderInput(products, [{ productId: 'muriatic-acid', quantity: 1 }]),
    );
    expect(first.ok).toBe(true);

    const second = placeOrder({
      ...baseOrderInput(getProducts(), [{ productId: 'algae-off', quantity: 2 }]),
      now: new Date('2026-12-19T09:00:00.000Z'),
    });

    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.order.id).toBe('ORD-0002');
    expect(second.order.total).toBe(320 * 2 + DELIVERY_FEE);
    expect(getOrders().map((order) => order.id)).toEqual(['ORD-0001', 'ORD-0002']);
    expect(getProducts().find((product) => product.id === 'muriatic-acid')?.stock).toBe(
      24,
    );
    expect(getProducts().find((product) => product.id === 'algae-off')?.stock).toBe(10);
  });

  it('rejects empty carts, unknown items, invalid quantities, and over-stock lines', () => {
    const products = getProducts();

    expect(placeOrder(baseOrderInput(products, []))).toEqual({
      ok: false,
      reason: 'empty-cart',
    });
    expect(
      placeOrder(baseOrderInput(products, [{ productId: 'missing', quantity: 1 }])),
    ).toEqual({ ok: false, reason: 'invalid-item' });
    expect(
      placeOrder(baseOrderInput(products, [{ productId: 'dry-acid-5kg', quantity: 0 }])),
    ).toEqual({ ok: false, reason: 'invalid-item' });
    expect(
      placeOrder(baseOrderInput(products, [{ productId: 'dry-acid-5kg', quantity: 21 }])),
    ).toEqual({ ok: false, reason: 'invalid-item' });

    expect(getOrders()).toEqual([]);
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(20);
  });

  it('rolls back partial writes when saving the order fails', () => {
    const products = getProducts();
    saveCart([{ productId: 'dry-acid-5kg', quantity: 2 }]);
    const originalSetItem = storage.setItem.bind(storage);
    storage.setItem = (key: string, value: string) => {
      if (key === 'cec:v1:orders') throw new Error('quota exceeded');
      originalSetItem(key, value);
    };

    const result = placeOrder(
      baseOrderInput(products, [{ productId: 'dry-acid-5kg', quantity: 2 }]),
    );

    expect(result).toEqual({ ok: false, reason: 'storage-error' });
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(20);
    expect(getOrders()).toEqual([]);
    expect(getCart()).toEqual([{ productId: 'dry-acid-5kg', quantity: 2 }]);
  });

  it('filters malformed stored order records', () => {
    saveCollection('orders', [{ id: 'bad' }, 'nope']);

    expect(getOrders()).toEqual([]);
  });
});

describe('order history and delivery status', () => {
  function placeTestOrder(
    overrides: { productId?: string; quantity?: number; now?: Date; email?: string } = {},
  ) {
    const products = getProducts();
    const result = placeOrder({
      ...baseOrderInput(products, [
        {
          productId: overrides.productId ?? 'dry-acid-5kg',
          quantity: overrides.quantity ?? 1,
        },
      ]),
      ...(overrides.email ? { customerEmail: overrides.email } : {}),
      ...(overrides.now ? { now: overrides.now } : {}),
    });
    if (!result.ok) throw new Error(`Order failed: ${result.reason}`);
    return result.order;
  }

  it('lists queue and customer orders newest first and filters by email', () => {
    placeTestOrder({
      productId: 'dry-acid-5kg',
      now: new Date('2026-12-19T08:00:00.000Z'),
    });
    placeTestOrder({
      productId: 'fujichlon',
      now: new Date('2026-12-19T10:00:00.000Z'),
    });
    placeTestOrder({
      email: 'other@demo.example',
      now: new Date('2026-12-19T09:00:00.000Z'),
    });

    expect(getOrderQueue().map((order) => order.id)).toEqual([
      'ORD-0002',
      'ORD-0003',
      'ORD-0001',
    ]);
    expect(
      getCustomerOrders('  CUSTOMER@DEMO.EXAMPLE ').map((order) => order.id),
    ).toEqual(['ORD-0002', 'ORD-0001']);
    expect(getCustomerOrders('missing@demo.example')).toEqual([]);
  });

  it('moves Pending -> To Ship -> Delivered without changing stock', () => {
    placeTestOrder({ quantity: 2 });
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(18);

    const toShip = updateOrderStatus('ORD-0001', 'To Ship');
    expect(toShip.ok).toBe(true);
    if (!toShip.ok) return;
    expect(toShip.order.status).toBe('To Ship');
    expect(requireProduct(toShip.products, 'dry-acid-5kg').stock).toBe(18);
    expect(getOrders().find((order) => order.id === 'ORD-0001')?.status).toBe(
      'To Ship',
    );

    const delivered = updateOrderStatus('ORD-0001', 'Delivered');
    expect(delivered.ok).toBe(true);
    if (!delivered.ok) return;
    expect(delivered.order.status).toBe('Delivered');
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(18);
    expect(getOrders().find((order) => order.id === 'ORD-0001')?.status).toBe(
      'Delivered',
    );
  });

  it('declines a Pending order once and restores its stock', () => {
    const products = getProducts();
    const placed = placeOrder(
      baseOrderInput(products, [
        { productId: 'dry-acid-5kg', quantity: 2 },
        { productId: 'fujichlon', quantity: 1 },
      ]),
    );
    expect(placed.ok).toBe(true);
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(18);
    expect(requireProduct(getProducts(), 'fujichlon').stock).toBe(14);

    const declined = updateOrderStatus('ORD-0001', 'Declined');
    expect(declined.ok).toBe(true);
    if (!declined.ok) return;
    expect(declined.order.status).toBe('Declined');
    expect(requireProduct(declined.products, 'dry-acid-5kg').stock).toBe(20);
    expect(requireProduct(declined.products, 'fujichlon').stock).toBe(15);
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(20);
    expect(requireProduct(getProducts(), 'fujichlon').stock).toBe(15);
    expect(getOrders().find((order) => order.id === 'ORD-0001')?.status).toBe(
      'Declined',
    );

    expect(updateOrderStatus('ORD-0001', 'Declined')).toEqual({
      ok: false,
      reason: 'invalid-transition',
    });
    expect(updateOrderStatus('ORD-0001', 'To Ship')).toEqual({
      ok: false,
      reason: 'invalid-transition',
    });
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(20);
  });

  it('rejects unknown orders and invalid status jumps', () => {
    placeTestOrder();

    expect(updateOrderStatus('ORD-9999', 'To Ship')).toEqual({
      ok: false,
      reason: 'not-found',
    });
    expect(updateOrderStatus('ORD-0001', 'Delivered')).toEqual({
      ok: false,
      reason: 'invalid-transition',
    });
    expect(updateOrderStatus('ORD-0001', 'Pending')).toEqual({
      ok: false,
      reason: 'invalid-transition',
    });

    expect(updateOrderStatus('ORD-0001', 'To Ship').ok).toBe(true);
    expect(updateOrderStatus('ORD-0001', 'Declined')).toEqual({
      ok: false,
      reason: 'invalid-transition',
    });
    expect(updateOrderStatus('ORD-0001', 'Pending')).toEqual({
      ok: false,
      reason: 'invalid-transition',
    });
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(19);
  });

  it('rolls back status and stock writes when storage fails', () => {
    placeTestOrder({ quantity: 2 });
    const originalSetItem = storage.setItem.bind(storage);
    storage.setItem = (key: string, value: string) => {
      if (key === 'cec:v1:products') throw new Error('quota exceeded');
      originalSetItem(key, value);
    };

    expect(updateOrderStatus('ORD-0001', 'Declined')).toEqual({
      ok: false,
      reason: 'storage-error',
    });
    expect(getOrders().find((order) => order.id === 'ORD-0001')?.status).toBe(
      'Pending',
    );
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(18);

    storage.setItem = (key: string, value: string) => {
      if (key === 'cec:v1:orders') throw new Error('quota exceeded');
      originalSetItem(key, value);
    };
    expect(updateOrderStatus('ORD-0001', 'To Ship')).toEqual({
      ok: false,
      reason: 'storage-error',
    });
    expect(getOrders().find((order) => order.id === 'ORD-0001')?.status).toBe(
      'Pending',
    );
  });

  it('accepts all order statuses, rejects unknown ones, and formats helpers', () => {
    placeTestOrder();
    const order = getOrders().find((candidate) => candidate.id === 'ORD-0001');
    if (!order) throw new Error('Missing seeded order');

    for (const status of ORDER_STATUSES) {
      saveCollection('orders', [{ ...order, status }]);
      expect(getOrders()).toHaveLength(1);
    }
    saveCollection('orders', [{ ...order, status: 'On Hold' }]);
    expect(getOrders()).toEqual([]);

    expect(formatPaymentMethod('GCash')).toBe('GCash (demo only)');
    expect(formatPaymentMethod('Cash on Delivery')).toBe('Cash on Delivery');
    expect(formatOrderDate('not-a-date')).toBe('not-a-date');
    expect(formatOrderDate('2026-12-19T08:00:00.000Z')).toContain('2026');
  });
});
