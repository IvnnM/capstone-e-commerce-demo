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
  getRoutableToShipOrders,
  hasMapPin,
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
    city: 'Calamba City',
    province: 'Laguna' as const,
    latitude: 14.18404,
    longitude: 121.12312,
    now: new Date('2026-12-19T08:00:00.000Z'),
  };
}

function futureDate(offsetMs: number): Date {
  return new Date(Date.now() + 600_000 + offsetMs);
}

describe('shop catalog and cart helpers', () => {
  it('seeds the twelve starter products once and returns copies', () => {
    const products = getProducts();

    expect(products).toHaveLength(12);
    expect(products[0]).toEqual(INITIAL_PRODUCTS[0]);
    expect(products).not.toBe(INITIAL_PRODUCTS);
    expect(products[0]).not.toBe(INITIAL_PRODUCTS[0]);
    expect(JSON.parse(storage.getItem('cec:v1:products') ?? '[]')).toHaveLength(12);
  });

  it('keeps saved stock changes and drops malformed stored products', () => {
    saveCollection('products', [{ ...INITIAL_PRODUCTS[0]!, stock: 3 }, { id: 'broken' }]);

    const products = getProducts();

    expect(products).toHaveLength(1);
    expect(requireProduct(products, 'dry-acid-5kg').stock).toBe(3);

    storage.setItem('cec:v1:products', '{not-json');
    expect(getProducts()).toHaveLength(12);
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
    expect(addToCart([], 'filter-parts', 1, products)).toBeNull();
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
    expect(updateCartQuantity(cart, 'filter-parts', 1, products)).toBeNull();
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
  it('creates a pending order with location, decrements stock once, and clears the cart', () => {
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
      id: 'ORD-0013',
      customerName: 'Demo Customer',
      customerEmail: 'customer@demo.example',
      phone: '0917 555 0100',
      address: '123 Pool Lane, Makati',
      note: 'Leave at the gate',
      paymentMethod: 'GCash',
      city: 'Calamba City',
      province: 'Laguna',
      latitude: 14.18404,
      longitude: 121.12312,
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
    const storedOrders = getOrders();
    expect(storedOrders).toHaveLength(13);
    expect(storedOrders[12]).toEqual(result.order);
    expect(hasMapPin(storedOrders[12]!)).toBe(true);
    expect(getCart()).toEqual([]);
    expect(getCollection('cart')).toEqual([]);
  });

  it('increments order ids using the max stored ORD numeric suffix', () => {
    const products = getProducts();
    const first = placeOrder(
      baseOrderInput(products, [{ productId: 'muriatic-acid', quantity: 1 }]),
    );
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.order.id).toBe('ORD-0013');

    const second = placeOrder({
      ...baseOrderInput(getProducts(), [{ productId: 'algae-off', quantity: 2 }]),
      now: new Date('2026-12-19T09:00:00.000Z'),
    });

    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.order.id).toBe('ORD-0014');
    expect(second.order.total).toBe(320 * 2 + DELIVERY_FEE);
    expect(getOrders().slice(-2).map((order) => order.id)).toEqual([
      'ORD-0013',
      'ORD-0014',
    ]);
    expect(getProducts().find((product) => product.id === 'muriatic-acid')?.stock).toBe(
      24,
    );
    expect(getProducts().find((product) => product.id === 'algae-off')?.stock).toBe(10);
  });

  it('uses the max numeric suffix even when stored order IDs have gaps', () => {
    const products = getProducts();
    const seeded = getOrders();
    saveCollection('orders', [seeded[2], seeded[6]]);

    const result = placeOrder(
      baseOrderInput(products, [{ productId: 'dicalite', quantity: 1 }]),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.order.id).toBe('ORD-0008');
  });

  it('rejects missing or invalid delivery locations without writing', () => {
    const products = getProducts();
    const cart = [{ productId: 'dry-acid-5kg', quantity: 1 }];
    const base = baseOrderInput(products, cart);

    expect(
      placeOrder({
        ...base,
        city: '',
      }),
    ).toEqual({ ok: false, reason: 'invalid-location' });
    expect(
      placeOrder({
        ...base,
        province: 'Metro Manila' as never,
      }),
    ).toEqual({ ok: false, reason: 'invalid-location' });
    expect(
      placeOrder({
        ...base,
        latitude: Number.NaN,
      }),
    ).toEqual({ ok: false, reason: 'invalid-location' });
    expect(
      placeOrder({
        ...base,
        longitude: 200,
      }),
    ).toEqual({ ok: false, reason: 'invalid-location' });

    expect(getOrders()).toHaveLength(12);
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(20);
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
    expect(
      placeOrder(baseOrderInput(products, [{ productId: 'filter-parts', quantity: 1 }])),
    ).toEqual({ ok: false, reason: 'invalid-item' });

    expect(getOrders()).toHaveLength(12);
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
    expect(getOrders()).toHaveLength(12);
    expect(getCart()).toEqual([{ productId: 'dry-acid-5kg', quantity: 2 }]);
  });

  it('filters malformed stored order records', () => {
    saveCollection('orders', [{ id: 'bad' }, 'nope']);

    expect(getOrders()).toEqual([]);
  });

  it('keeps legacy orders without locations as No map pin and strips partial invalid locations', () => {
    const placed = placeOrder(
      baseOrderInput(getProducts(), [{ productId: 'dry-acid-5kg', quantity: 1 }]),
    );
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;

    const { city, province, latitude, longitude, ...legacy } = placed.order;
    void city;
    void province;
    void latitude;
    void longitude;
    saveCollection('orders', [
      legacy,
      { ...placed.order, id: 'ORD-0002', latitude: Number.NaN },
      { ...placed.order, id: 'ORD-0003', province: 'Metro Manila' },
    ]);

    const orders = getOrders();
    expect(orders).toHaveLength(3);
    for (const order of orders) {
      expect(order.city).toBeUndefined();
      expect(order.province).toBeUndefined();
      expect(order.latitude).toBeUndefined();
      expect(order.longitude).toBeUndefined();
      expect(hasMapPin(order)).toBe(false);
    }
    expect(getRoutableToShipOrders()).toEqual([]);
  });

  it('lists only To Ship orders with complete map pins as routable stops', () => {
    expect(getRoutableToShipOrders().map((order) => order.id)).toEqual([
      'ORD-0006',
      'ORD-0007',
      'ORD-0008',
      'ORD-0009',
    ]);
    expect(getRoutableToShipOrders().every(hasMapPin)).toBe(true);

    const seeded = getOrders();
    const toShip = seeded.find((order) => order.id === 'ORD-0006')!;
    const { city, province, latitude, longitude, ...legacy } = toShip;
    void city;
    void province;
    void latitude;
    void longitude;
    saveCollection('orders', [
      { ...toShip, id: 'ORD-0100' },
      { ...legacy, id: 'ORD-0101' },
      { ...toShip, id: 'ORD-0102', status: 'Pending' },
      { ...toShip, id: 'ORD-0103', latitude: 'x' as unknown as number },
      { ...toShip, id: 'ORD-0104', status: 'Delivered' },
    ]);

    expect(getRoutableToShipOrders().map((order) => order.id)).toEqual(['ORD-0100']);
  });
});

describe('order history and delivery status', () => {
  function placeTestOrder(
    overrides: {
      productId?: string;
      quantity?: number;
      now?: Date;
      email?: string;
    } = {},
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
      now: futureDate(1000),
    });
    placeTestOrder({
      productId: 'fujichlon',
      now: futureDate(3000),
    });
    placeTestOrder({
      email: 'other@demo.example',
      now: futureDate(2000),
    });

    const queue = getOrderQueue();
    expect(queue).toHaveLength(15);
    expect(queue.slice(0, 3).map((order) => order.id)).toEqual([
      'ORD-0014',
      'ORD-0015',
      'ORD-0013',
    ]);
    expect(queue.slice(3).every((order) => /^ORD-00(0[1-9]|1[0-2])$/.test(order.id))).toBe(
      true,
    );
    const customerOrders = getCustomerOrders('  CUSTOMER@DEMO.EXAMPLE ');
    expect(customerOrders.map((order) => order.id)).toEqual(['ORD-0014', 'ORD-0013']);
    expect(getCustomerOrders('missing@demo.example')).toEqual([]);
  });

  it('moves Pending -> To Ship -> Delivered without changing stock', () => {
    placeTestOrder({ quantity: 2 });
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(18);

    const toShip = updateOrderStatus('ORD-0013', 'To Ship');
    expect(toShip.ok).toBe(true);
    if (!toShip.ok) return;
    expect(toShip.order.status).toBe('To Ship');
    expect(requireProduct(toShip.products, 'dry-acid-5kg').stock).toBe(18);
    expect(getOrders().find((order) => order.id === 'ORD-0013')?.status).toBe(
      'To Ship',
    );

    const delivered = updateOrderStatus('ORD-0013', 'Delivered');
    expect(delivered.ok).toBe(true);
    if (!delivered.ok) return;
    expect(delivered.order.status).toBe('Delivered');
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(18);
    expect(getOrders().find((order) => order.id === 'ORD-0013')?.status).toBe(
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

    const declined = updateOrderStatus('ORD-0013', 'Declined');
    expect(declined.ok).toBe(true);
    if (!declined.ok) return;
    expect(declined.order.status).toBe('Declined');
    expect(requireProduct(declined.products, 'dry-acid-5kg').stock).toBe(20);
    expect(requireProduct(declined.products, 'fujichlon').stock).toBe(15);
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(20);
    expect(requireProduct(getProducts(), 'fujichlon').stock).toBe(15);
    expect(getOrders().find((order) => order.id === 'ORD-0013')?.status).toBe(
      'Declined',
    );

    expect(updateOrderStatus('ORD-0013', 'Declined')).toEqual({
      ok: false,
      reason: 'invalid-transition',
    });
    expect(updateOrderStatus('ORD-0013', 'To Ship')).toEqual({
      ok: false,
      reason: 'invalid-transition',
    });
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(20);
  });

  it('restores stock for a decline of a seeded Pending order without changing other products', () => {
    const before = getProducts();
    const result = updateOrderStatus('ORD-0010', 'Declined');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.order.status).toBe('Declined');
    const dicalite = (products: readonly Product[]) =>
      requireProduct(products, 'dicalite').stock;
    expect(dicalite(before)).toBe(18);
    expect(dicalite(getProducts())).toBe(20);
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(20);
  });

  it('rejects unknown orders and invalid status jumps', () => {
    placeTestOrder();

    expect(updateOrderStatus('ORD-9999', 'To Ship')).toEqual({
      ok: false,
      reason: 'not-found',
    });
    expect(updateOrderStatus('ORD-0013', 'Delivered')).toEqual({
      ok: false,
      reason: 'invalid-transition',
    });
    expect(updateOrderStatus('ORD-0013', 'Pending')).toEqual({
      ok: false,
      reason: 'invalid-transition',
    });

    expect(updateOrderStatus('ORD-0013', 'To Ship').ok).toBe(true);
    expect(updateOrderStatus('ORD-0013', 'Declined')).toEqual({
      ok: false,
      reason: 'invalid-transition',
    });
    expect(updateOrderStatus('ORD-0013', 'Pending')).toEqual({
      ok: false,
      reason: 'invalid-transition',
    });
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(19);
  });

  it('rejects a transition from a stale status already changed in storage', () => {
    expect(updateOrderStatus('ORD-0010', 'To Ship').ok).toBe(true);
    expect(updateOrderStatus('ORD-0010', 'Declined')).toEqual({
      ok: false,
      reason: 'invalid-transition',
    });
    expect(getOrders().find((order) => order.id === 'ORD-0010')?.status).toBe(
      'To Ship',
    );
  });

  it('rolls back status and stock writes when storage fails', () => {
    placeTestOrder({ quantity: 2 });
    const originalSetItem = storage.setItem.bind(storage);
    storage.setItem = (key: string, value: string) => {
      if (key === 'cec:v1:products') throw new Error('quota exceeded');
      originalSetItem(key, value);
    };

    expect(updateOrderStatus('ORD-0013', 'Declined')).toEqual({
      ok: false,
      reason: 'storage-error',
    });
    expect(getOrders().find((order) => order.id === 'ORD-0013')?.status).toBe(
      'Pending',
    );
    expect(requireProduct(getProducts(), 'dry-acid-5kg').stock).toBe(18);

    storage.setItem = (key: string, value: string) => {
      if (key === 'cec:v1:orders') throw new Error('quota exceeded');
      originalSetItem(key, value);
    };
    expect(updateOrderStatus('ORD-0013', 'To Ship')).toEqual({
      ok: false,
      reason: 'storage-error',
    });
    expect(getOrders().find((order) => order.id === 'ORD-0013')?.status).toBe(
      'Pending',
    );
  });

  it('accepts all order statuses, rejects unknown ones, and formats helpers', () => {
    placeTestOrder();
    const order = getOrders().find((candidate) => candidate.id === 'ORD-0013');
    if (!order) throw new Error('Missing placed order');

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

  it('keeps stored order location data when status changes', () => {
    const toShip = updateOrderStatus('ORD-0006', 'Delivered');
    expect(toShip.ok).toBe(true);
    if (!toShip.ok) return;
    expect(toShip.order).toMatchObject({
      id: 'ORD-0006',
      status: 'Delivered',
      city: 'Calamba City',
      province: 'Laguna',
      latitude: 14.18404,
      longitude: 121.12312,
    });
  });
});
