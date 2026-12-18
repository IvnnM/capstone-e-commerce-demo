import type {
  CartItem,
  CartLine,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
} from '../types/entities';
import { getCollection, saveCollection } from './db';
import { INITIAL_PRODUCTS, ensureSeedData } from './seed';

export const DELIVERY_FEE = 50;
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
  now?: Date;
};

export type PlaceOrderResult =
  | { ok: true; order: Order; products: Product[] }
  | { ok: false; reason: 'empty-cart' | 'invalid-item' | 'storage-error' };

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

function isProduct(value: unknown): value is Product {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    typeof value.description === 'string' &&
    typeof value.image === 'string' &&
    typeof value.price === 'number' &&
    Number.isFinite(value.price) &&
    value.price >= 0 &&
    typeof value.stock === 'number' &&
    Number.isInteger(value.stock) &&
    value.stock >= 0
  );
}

function isOrderItem(value: unknown): value is OrderItem {
  if (!isRecord(value)) return false;
  return (
    typeof value.productId === 'string' &&
    typeof value.name === 'string' &&
    typeof value.image === 'string' &&
    typeof value.unitPrice === 'number' &&
    typeof value.quantity === 'number' &&
    Number.isInteger(value.quantity) &&
    value.quantity > 0 &&
    typeof value.lineTotal === 'number'
  );
}

function isOrderStatus(value: unknown): value is OrderStatus {
  return (
    typeof value === 'string' &&
    (ORDER_STATUSES as readonly string[]).includes(value)
  );
}

function isOrder(value: unknown): value is Order {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.customerName === 'string' &&
    typeof value.customerEmail === 'string' &&
    typeof value.phone === 'string' &&
    typeof value.address === 'string' &&
    typeof value.note === 'string' &&
    (value.paymentMethod === 'Cash on Delivery' || value.paymentMethod === 'GCash') &&
    Array.isArray(value.items) &&
    value.items.every(isOrderItem) &&
    typeof value.subtotal === 'number' &&
    typeof value.deliveryFee === 'number' &&
    typeof value.total === 'number' &&
    isOrderStatus(value.status) &&
    typeof value.createdAt === 'string'
  );
}

export function getProducts(): Product[] {
  ensureSeedData();
  const stored = getCollection<unknown>('products').filter(isProduct);
  const products =
    stored.length > 0 ? stored : INITIAL_PRODUCTS.map((product) => ({ ...product }));
  return products.map((product) => ({ ...product }));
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
  return getCollection<unknown>('orders').filter(isOrder);
}

function compareOrdersNewestFirst(a: Order, b: Order): number {
  const byDate = b.createdAt.localeCompare(a.createdAt);
  return byDate !== 0 ? byDate : b.id.localeCompare(a.id);
}

/** All orders newest first for the Personnel queue. */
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

  const subtotal = items.reduce((total, item) => total + item.lineTotal, 0);
  const orders = getOrders();
  const order: Order = {
    id: `ORD-${String(orders.length + 1).padStart(4, '0')}`,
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
