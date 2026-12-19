import type {
  CartItem,
  CartLine,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  Province,
  RoutableOrder,
} from '../types/entities';
import { PROVINCES } from './cities';
import { getCollection, saveCollection } from './db';
import { getProducts, parseProduct } from './products';
import { DELIVERY_FEE, ensureSeedData } from './seed';

export { DELIVERY_FEE };
export { getProducts };

export const ORDER_STATUSES: readonly OrderStatus[] = [
  'Pending',
  'To Ship',
  'Delivered',
  'Declined',
];

const ALLOWED_STATUS_TRANSITIONS: Readonly<
  Record<OrderStatus, readonly OrderStatus[]>
> = {
  Pending: ['To Ship', 'Declined'],
  'To Ship': ['Delivered'],
  Delivered: [],
  Declined: [],
};

export type PlaceOrderInput = {
  customerName: string;
  customerEmail: string;
  phone: string;
  address: string;
  note: string;
  paymentMethod: PaymentMethod;
  cart: readonly CartItem[];
  products: readonly Product[];
  city: string;
  province: Province;
  latitude: number;
  longitude: number;
  now?: Date;
};

export type PlaceOrderResult =
  | { ok: true; order: Order; products: Product[] }
  | {
      ok: false;
      reason:
        | 'empty-cart'
        | 'invalid-item'
        | 'invalid-location'
        | 'storage-error';
    };

export type UpdateOrderStatusResult =
  | { ok: true; order: Order; orders: Order[]; products: Product[] }
  | { ok: false; reason: 'not-found' | 'invalid-transition' | 'storage-error' };

export function formatPeso(amount: number): string {
  return `₱${amount.toLocaleString('en-US')}`;
}

export function formatPaymentMethod(method: PaymentMethod): string {
  return method === 'GCash' ? 'GCash (demo only)' : method;
}

export function formatOrderDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProvince(value: unknown): value is Province {
  return (
    typeof value === 'string' &&
    (PROVINCES as readonly string[]).includes(value)
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidLatitude(value: unknown): value is number {
  return isFiniteNumber(value) && value >= -90 && value <= 90;
}

function isValidLongitude(value: unknown): value is number {
  return isFiniteNumber(value) && value >= -180 && value <= 180;
}

export interface OrderLocation {
  city: string;
  province: Province;
  latitude: number;
  longitude: number;
}

export function parseOrderLocation(value: unknown): OrderLocation | null {
  if (!isRecord(value)) return null;
  const { city, province, latitude, longitude } = value;
  if (typeof city !== 'string' || city.trim().length === 0) return null;
  if (!isProvince(province)) return null;
  if (!isValidLatitude(latitude) || !isValidLongitude(longitude)) return null;
  return {
    city: city.trim(),
    province,
    latitude,
    longitude,
  };
}

function isOrderItem(value: unknown): value is OrderItem {
  if (!isRecord(value)) return false;
  return (
    typeof value.productId === 'string' &&
    typeof value.name === 'string' &&
    typeof value.image === 'string' &&
    isFiniteNumber(value.unitPrice) &&
    typeof value.quantity === 'number' &&
    Number.isInteger(value.quantity) &&
    value.quantity > 0 &&
    isFiniteNumber(value.lineTotal)
  );
}

function isOrderStatus(value: unknown): value is OrderStatus {
  return (
    typeof value === 'string' &&
    (ORDER_STATUSES as readonly string[]).includes(value)
  );
}

function parseOrderBase(value: unknown): Order | null {
  if (!isRecord(value)) return null;
  const {
    id,
    customerName,
    customerEmail,
    phone,
    address,
    note,
    paymentMethod,
    items,
    subtotal,
    deliveryFee,
    total,
    status,
    createdAt,
  } = value;

  if (
    typeof id !== 'string' ||
    typeof customerName !== 'string' ||
    typeof customerEmail !== 'string' ||
    typeof phone !== 'string' ||
    typeof address !== 'string' ||
    typeof note !== 'string' ||
    (paymentMethod !== 'Cash on Delivery' && paymentMethod !== 'GCash') ||
    !Array.isArray(items) ||
    !items.every(isOrderItem) ||
    !isFiniteNumber(subtotal) ||
    !isFiniteNumber(deliveryFee) ||
    !isFiniteNumber(total) ||
    !isOrderStatus(status) ||
    typeof createdAt !== 'string'
  ) {
    return null;
  }

  return {
    id,
    customerName,
    customerEmail,
    phone,
    address,
    note,
    paymentMethod,
    items: items.map((item) => ({ ...item })),
    subtotal,
    deliveryFee,
    total,
    status,
    createdAt,
  };
}

/**
 * Validates an order, tolerating legacy records without a map pin. Partial
 * or invalid location fields are stripped rather than rejecting the order.
 */
export function parseOrder(value: unknown): Order | null {
  const base = parseOrderBase(value);
  if (!base) return null;
  const location = parseOrderLocation(value);
  return location ? { ...base, ...location } : base;
}

export function hasMapPin(order: Order): order is RoutableOrder {
  return (
    typeof order.city === 'string' &&
    order.city.trim().length > 0 &&
    isProvince(order.province) &&
    isValidLatitude(order.latitude) &&
    isValidLongitude(order.longitude)
  );
}

export function getCart(): CartItem[] {
  const quantities = new Map<string, number>();
  for (const entry of getCollection<unknown>('cart')) {
    if (!isRecord(entry)) continue;
    const { productId, quantity } = entry;
    if (typeof productId !== 'string' || productId.length === 0) continue;
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1) {
      continue;
    }
    quantities.set(productId, quantity);
  }
  return Array.from(quantities, ([productId, quantity]) => ({ productId, quantity }));
}

export function saveCart(cart: readonly CartItem[]): boolean {
  try {
    saveCollection('cart', [...cart]);
    return true;
  } catch {
    return false;
  }
}

export function getCartCount(cart: readonly CartItem[]): number {
  return cart.reduce((total, item) => total + item.quantity, 0);
}

export function getCartLines(
  cart: readonly CartItem[],
  products: readonly Product[],
): CartLine[] {
  const byId = new Map(products.map((product) => [product.id, product]));
  const lines: CartLine[] = [];
  for (const item of cart) {
    const product = byId.get(item.productId);
    if (!product) continue;
    lines.push({
      product,
      quantity: item.quantity,
      lineTotal: product.price * item.quantity,
    });
  }
  return lines;
}

export function getCartSubtotal(lines: readonly CartLine[]): number {
  return lines.reduce((total, line) => total + line.lineTotal, 0);
}

export function addToCart(
  cart: readonly CartItem[],
  productId: string,
  quantity: number,
  products: readonly Product[],
): CartItem[] | null {
  const product = products.find((candidate) => candidate.id === productId);
  if (!product || !Number.isInteger(quantity) || quantity < 1) return null;
  if (product.stock === 0) return null;

  const existing = cart.find((item) => item.productId === productId);
  const nextQuantity = (existing?.quantity ?? 0) + quantity;
  if (nextQuantity > product.stock) return null;

  if (existing) {
    return cart.map((item) =>
      item.productId === productId ? { ...item, quantity: nextQuantity } : item,
    );
  }
  return [...cart, { productId, quantity }];
}

export function updateCartQuantity(
  cart: readonly CartItem[],
  productId: string,
  quantity: number,
  products: readonly Product[],
): CartItem[] | null {
  const product = products.find((candidate) => candidate.id === productId);
  if (!product || !Number.isInteger(quantity) || quantity < 1) return null;
  if (quantity > product.stock) return null;
  if (!cart.some((item) => item.productId === productId)) return null;

  return cart.map((item) =>
    item.productId === productId ? { ...item, quantity } : item,
  );
}

export function removeFromCart(
  cart: readonly CartItem[],
  productId: string,
): CartItem[] {
  return cart.filter((item) => item.productId !== productId);
}

export function getOrders(): Order[] {
  ensureSeedData();
  const orders: Order[] = [];
  for (const entry of getCollection<unknown>('orders')) {
    const order = parseOrder(entry);
    if (order) orders.push(order);
  }
  return orders;
}

function compareOrdersNewestFirst(a: Order, b: Order): number {
  const byDate = b.createdAt.localeCompare(a.createdAt);
  return byDate !== 0 ? byDate : b.id.localeCompare(a.id);
}

/** All orders newest first for the Personnel workspace. */
export function getOrderQueue(): Order[] {
  return getOrders().sort(compareOrdersNewestFirst);
}

/** Orders belonging to one customer email, newest first. */
export function getCustomerOrders(customerEmail: string): Order[] {
  const normalized = customerEmail.trim().toLowerCase();
  return getOrders()
    .filter((order) => order.customerEmail.trim().toLowerCase() === normalized)
    .sort(compareOrdersNewestFirst);
}

/** To Ship orders with complete map pins, ordered by ID for route planning. */
export function getRoutableToShipOrders(): RoutableOrder[] {
  return getOrders()
    .filter(
      (order): order is RoutableOrder =>
        order.status === 'To Ship' && hasMapPin(order),
    )
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function nextOrderId(orders: readonly Pick<Order, 'id'>[]): string {
  let max = 0;
  for (const order of orders) {
    const match = /^ORD-(\d+)$/.exec(order.id);
    if (!match) continue;
    const value = Number.parseInt(match[1] ?? '', 10);
    if (Number.isFinite(value) && value > max) max = value;
  }
  return `ORD-${String(max + 1).padStart(4, '0')}`;
}

/**
 * Moves an order through Pending -> To Ship -> Delivered, or declines a
 * Pending order and restores its stock once. Persists with rollback.
 */
export function updateOrderStatus(
  orderId: string,
  nextStatus: OrderStatus,
): UpdateOrderStatusResult {
  const orders = getOrders();
  const current = orders.find((order) => order.id === orderId);
  if (!current) return { ok: false, reason: 'not-found' };

  if (!ALLOWED_STATUS_TRANSITIONS[current.status].includes(nextStatus)) {
    return { ok: false, reason: 'invalid-transition' };
  }

  const nextOrder: Order = { ...current, status: nextStatus };
  const nextOrders = orders.map((order) =>
    order.id === orderId ? nextOrder : order,
  );
  const previousProducts = getProducts();
  const declined = nextStatus === 'Declined';
  const orderedQuantities = new Map(
    current.items.map((item) => [item.productId, item.quantity]),
  );
  const nextProducts = declined
    ? previousProducts.map((product) => {
        const restored = orderedQuantities.get(product.id) ?? 0;
        return restored > 0
          ? { ...product, stock: product.stock + restored }
          : { ...product };
      })
    : previousProducts.map((product) => ({ ...product }));

  const restore = (collection: string, records: readonly unknown[]) => {
    try {
      saveCollection(collection, [...records]);
    } catch {
      // Best-effort rollback when a multi-key write fails partway.
    }
  };

  try {
    saveCollection('orders', nextOrders);
    if (declined) saveCollection('products', nextProducts);
  } catch {
    restore('orders', orders);
    if (declined) restore('products', previousProducts);
    return { ok: false, reason: 'storage-error' };
  }

  return { ok: true, order: nextOrder, orders: nextOrders, products: nextProducts };
}

export function isValidOrderLocation(location: unknown): location is OrderLocation {
  return parseOrderLocation(location) !== null;
}

export function placeOrder(input: PlaceOrderInput): PlaceOrderResult {
  const items: OrderItem[] = [];
  const orderedQuantities = new Map<string, number>();

  for (const cartItem of input.cart) {
    const product = input.products.find(
      (candidate) => candidate.id === cartItem.productId,
    );
    if (
      !product ||
      !Number.isInteger(cartItem.quantity) ||
      cartItem.quantity < 1 ||
      cartItem.quantity > product.stock
    ) {
      return { ok: false, reason: 'invalid-item' };
    }
    items.push({
      productId: product.id,
      name: product.name,
      image: product.image,
      unitPrice: product.price,
      quantity: cartItem.quantity,
      lineTotal: product.price * cartItem.quantity,
    });
    orderedQuantities.set(product.id, cartItem.quantity);
  }

  if (items.length === 0) return { ok: false, reason: 'empty-cart' };

  const location = parseOrderLocation({
    city: input.city,
    province: input.province,
    latitude: input.latitude,
    longitude: input.longitude,
  });
  if (!location) return { ok: false, reason: 'invalid-location' };

  const subtotal = items.reduce((total, item) => total + item.lineTotal, 0);
  const orders = getOrders();
  const order: Order = {
    id: nextOrderId(orders),
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    phone: input.phone,
    address: input.address,
    note: input.note,
    paymentMethod: input.paymentMethod,
    items,
    subtotal,
    deliveryFee: DELIVERY_FEE,
    total: subtotal + DELIVERY_FEE,
    status: 'Pending',
    createdAt: (input.now ?? new Date()).toISOString(),
    ...location,
  };

  const nextProducts = input.products.map((product) => {
    const ordered = orderedQuantities.get(product.id);
    return ordered ? { ...product, stock: product.stock - ordered } : { ...product };
  });

  const restore = (collection: string, records: readonly unknown[]) => {
    try {
      saveCollection(collection, [...records]);
    } catch {
      // Best-effort rollback when a multi-key write fails partway.
    }
  };

  try {
    saveCollection('products', nextProducts);
    saveCollection('orders', [...orders, order]);
    saveCollection('cart', []);
  } catch {
    restore('products', input.products);
    restore('orders', orders);
    restore('cart', input.cart);
    return { ok: false, reason: 'storage-error' };
  }

  return { ok: true, order, products: nextProducts };
}

export { parseProduct };
