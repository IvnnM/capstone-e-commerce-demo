import type {
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  Province,
} from '../types/entities';
import { CITY_BY_ID } from './cities';
import { STORAGE_PREFIX, saveCollection } from './db';

export const DELIVERY_FEE = 50;

export const INITIAL_PRODUCTS: readonly Product[] = [
  {
    id: 'dry-acid-5kg',
    name: 'Dry Acid 5kg',
    description: 'Fast-dissolving pH reducer for balancing pool acidity.',
    price: 350,
    stock: 20,
    restockThreshold: 5,
    image: '/assets/images/products/dry-acid-5kg.png',
  },
  {
    id: 'fujichlon',
    name: 'Fuji Chlon 70%',
    description: 'Granular chlorine shock treatment for clear pool water.',
    price: 1200,
    stock: 15,
    restockThreshold: 5,
    image: '/assets/images/products/fujichlon.png',
  },
  {
    id: 'dicalite',
    name: 'Dicalite',
    description: 'Diatomaceous earth filter aid for crystal-clear filtration.',
    price: 450,
    stock: 18,
    restockThreshold: 5,
    image: '/assets/images/products/dicalite.png',
  },
  {
    id: 'muriatic-acid',
    name: 'Muriatic Acid',
    description: 'Pool-grade acid for lowering pH and cleaning surfaces.',
    price: 180,
    stock: 25,
    restockThreshold: 5,
    image: '/assets/images/products/muriatic-acid.png',
  },
  {
    id: 'neo-chlor',
    name: 'Neo-Chlor',
    description: 'Stabilized chlorine for daily pool sanitizing.',
    price: 480,
    stock: 16,
    restockThreshold: 5,
    image: '/assets/images/products/neo-chlor.png',
  },
  {
    id: 'algae-off',
    name: 'Algae Off',
    description: 'Concentrated algaecide that clears green pool water.',
    price: 320,
    stock: 12,
    restockThreshold: 5,
    image: '/assets/images/products/algae-off.png',
  },
  {
    id: 'dry-acid-25kg',
    name: 'Dry Acid 25kg',
    description: 'Bulk pail of dry acid for larger commercial pools.',
    price: 1150,
    stock: 8,
    restockThreshold: 5,
    image: '/assets/images/products/dry-acid-25kg.png',
  },
  {
    id: 'dadi-de-powder',
    name: 'Dadi De Powder',
    description: 'Diatomaceous earth powder for pool filter grids.',
    price: 380,
    stock: 14,
    restockThreshold: 5,
    image: '/assets/images/products/dadi-de-powder.png',
  },
  {
    id: 'leaf-scoop',
    name: 'Leaf Scoop',
    description: 'Handheld mesh scoop for skimming leaves and debris.',
    price: 350,
    stock: 4,
    restockThreshold: 5,
    image: '/assets/images/products/leaf-scoop.png',
  },
  {
    id: 'telescopic-handle',
    name: 'Telescopic Handle',
    description: 'Adjustable aluminum pole for pool cleaning tools.',
    price: 750,
    stock: 6,
    restockThreshold: 5,
    image: '/assets/images/products/telescopic-handle.png',
  },
  {
    id: 'vacuum-head',
    name: 'Vacuum Head',
    description: 'Weighted vacuum head for cleaning pool floors and walls.',
    price: 550,
    stock: 3,
    restockThreshold: 5,
    image: '/assets/images/products/vacuum-head.png',
  },
  {
    id: 'filter-parts',
    name: 'Filter Parts',
    description: 'Replacement fittings and gaskets for pool filter systems.',
    price: 420,
    stock: 0,
    restockThreshold: 5,
    image: '/assets/images/products/filter-parts.png',
  },
];

interface SeedOrderSpec {
  id: string;
  monthsAgo?: number;
  daysAgo?: number;
  status: OrderStatus;
  customerName: string;
  customerEmail: string;
  phone: string;
  address: string;
  note: string;
  paymentMethod: PaymentMethod;
  cityId: string;
  items: ReadonlyArray<readonly [productId: string, quantity: number]>;
}

const SEED_ORDER_SPECS: readonly SeedOrderSpec[] = [
  {
    id: 'ORD-0001',
    monthsAgo: 11,
    status: 'Delivered',
    customerName: 'Maria Santos',
    customerEmail: 'maria.santos@example.com',
    phone: '0917 555 0101',
    address: '24 Poblacion Rd, Batangas City',
    note: 'Leave at the front gate.',
    paymentMethod: 'Cash on Delivery',
    cityId: 'batangas-city',
    items: [
      ['dry-acid-5kg', 2],
      ['algae-off', 1],
    ],
  },
  {
    id: 'ORD-0002',
    monthsAgo: 10,
    status: 'Declined',
    customerName: 'Jose Ramirez',
    customerEmail: 'jose.ramirez@example.com',
    phone: '0918 555 0102',
    address: '88 Bayview St, Nasugbu',
    note: 'Call upon arrival.',
    paymentMethod: 'GCash',
    cityId: 'nasugbu',
    items: [
      ['muriatic-acid', 3],
      ['neo-chlor', 1],
    ],
  },
  {
    id: 'ORD-0003',
    monthsAgo: 9,
    status: 'Delivered',
    customerName: 'Andrea Cruz',
    customerEmail: 'andrea.cruz@example.com',
    phone: '0919 555 0103',
    address: '12 Ridge View, Tagaytay City',
    note: '',
    paymentMethod: 'Cash on Delivery',
    cityId: 'tagaytay-city',
    items: [
      ['fujichlon', 1],
      ['dicalite', 1],
    ],
  },
  {
    id: 'ORD-0004',
    monthsAgo: 8,
    status: 'Delivered',
    customerName: 'Ramon Dela Peña',
    customerEmail: 'ramon.delapena@example.com',
    phone: '0920 555 0104',
    address: '45 Quezon Ave, Lucena City',
    note: 'Deliver during office hours.',
    paymentMethod: 'GCash',
    cityId: 'lucena-city',
    items: [
      ['dry-acid-25kg', 1],
      ['dadi-de-powder', 2],
    ],
  },
  {
    id: 'ORD-0005',
    monthsAgo: 6,
    status: 'Declined',
    customerName: 'Grace Lim',
    customerEmail: 'grace.lim@example.com',
    phone: '0921 555 0105',
    address: '7 Market Rd, Taytay',
    note: '',
    paymentMethod: 'Cash on Delivery',
    cityId: 'taytay',
    items: [
      ['leaf-scoop', 1],
      ['vacuum-head', 1],
    ],
  },
  {
    id: 'ORD-0006',
    monthsAgo: 5,
    status: 'To Ship',
    customerName: 'Mark Bautista',
    customerEmail: 'mark.bautista@example.com',
    phone: '0922 555 0106',
    address: '19 Rizal St, Calamba City',
    note: 'Leave with the guard.',
    paymentMethod: 'GCash',
    cityId: 'calamba-city',
    items: [
      ['neo-chlor', 2],
      ['dicalite', 1],
    ],
  },
  {
    id: 'ORD-0007',
    monthsAgo: 4,
    status: 'To Ship',
    customerName: 'Liza Mendoza',
    customerEmail: 'liza.mendoza@example.com',
    phone: '0923 555 0107',
    address: '36 Ayala Hwy, Lipa City',
    note: '',
    paymentMethod: 'Cash on Delivery',
    cityId: 'lipa-city',
    items: [
      ['fujichlon', 1],
      ['algae-off', 2],
    ],
  },
  {
    id: 'ORD-0008',
    monthsAgo: 3,
    status: 'To Ship',
    customerName: 'Paolo Reyes',
    customerEmail: 'paolo.reyes@example.com',
    phone: '0924 555 0108',
    address: '102 Aguinaldo Hwy, Dasmariñas City',
    note: 'Ring the doorbell twice.',
    paymentMethod: 'GCash',
    cityId: 'dasmarinas-city',
    items: [
      ['telescopic-handle', 1],
      ['leaf-scoop', 1],
      ['muriatic-acid', 1],
    ],
  },
  {
    id: 'ORD-0009',
    monthsAgo: 2,
    status: 'To Ship',
    customerName: 'Sofia Villanueva',
    customerEmail: 'sofia.villanueva@example.com',
    phone: '0925 555 0109',
    address: '8 Circumferential Rd, Antipolo City',
    note: '',
    paymentMethod: 'Cash on Delivery',
    cityId: 'antipolo-city',
    items: [
      ['dry-acid-5kg', 1],
      ['dadi-de-powder', 1],
      ['vacuum-head', 1],
    ],
  },
  {
    id: 'ORD-0010',
    monthsAgo: 1,
    status: 'Pending',
    customerName: 'Daniel Ocampo',
    customerEmail: 'daniel.ocampo@example.com',
    phone: '0926 555 0110',
    address: '21 Lucban Town Center, Lucban',
    note: 'Deliver before noon.',
    paymentMethod: 'GCash',
    cityId: 'lucban',
    items: [['dicalite', 2]],
  },
  {
    id: 'ORD-0011',
    daysAgo: 12,
    status: 'Pending',
    customerName: 'Nicole Ramos',
    customerEmail: 'nicole.ramos@example.com',
    phone: '0927 555 0111',
    address: '55 Gen. Yengco St, Imus City',
    note: '',
    paymentMethod: 'Cash on Delivery',
    cityId: 'imus-city',
    items: [
      ['neo-chlor', 1],
      ['muriatic-acid', 2],
    ],
  },
  {
    id: 'ORD-0012',
    daysAgo: 2,
    status: 'Pending',
    customerName: 'Kevin Aquino',
    customerEmail: 'kevin.aquino@example.com',
    phone: '0928 555 0112',
    address: '14 Balibago Rd, Santa Rosa City',
    note: 'Leave at the lobby.',
    paymentMethod: 'GCash',
    cityId: 'santa-rosa-city',
    items: [
      ['fujichlon', 1],
      ['dadi-de-powder', 1],
    ],
  },
];

const SEED_PRODUCT_BY_ID = new Map(
  INITIAL_PRODUCTS.map((product) => [product.id, product]),
);

function buildOrderDate(now: Date, spec: SeedOrderSpec): string {
  if (spec.monthsAgo !== undefined) {
    return new Date(
      now.getFullYear(),
      now.getMonth() - spec.monthsAgo,
      10,
      10,
      0,
      0,
      0,
    ).toISOString();
  }
  const daysAgo = spec.daysAgo ?? 0;
  return new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

/** Builds the 12 historical demo orders dated relative to `now`. */
export function buildSeedOrders(now: Date = new Date()): Order[] {
  return SEED_ORDER_SPECS.map((spec) => {
    const city = CITY_BY_ID.get(spec.cityId);
    if (!city) throw new Error(`Unknown seed city: ${spec.cityId}`);
    const items: OrderItem[] = spec.items.map(([productId, quantity]) => {
      const product = SEED_PRODUCT_BY_ID.get(productId);
      if (!product) throw new Error(`Unknown seed product: ${productId}`);
      return {
        productId: product.id,
        name: product.name,
        image: product.image,
        unitPrice: product.price,
        quantity,
        lineTotal: product.price * quantity,
      };
    });
    const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
    return {
      id: spec.id,
      customerName: spec.customerName,
      customerEmail: spec.customerEmail,
      phone: spec.phone,
      address: spec.address,
      note: spec.note,
      paymentMethod: spec.paymentMethod,
      items,
      subtotal,
      deliveryFee: DELIVERY_FEE,
      total: subtotal + DELIVERY_FEE,
      status: spec.status,
      createdAt: buildOrderDate(now, spec),
      city: city.name,
      province: city.province as Province,
      latitude: city.latitude,
      longitude: city.longitude,
    };
  });
}

/**
 * Initial seeded collections restored on every confirmed logout.
 * Orders are rebuilt relative to the reset time by `reseedInitialData`.
 */
export const INITIAL_SEED: Readonly<Record<string, readonly unknown[]>> = {
  products: INITIAL_PRODUCTS,
};

/** Seeds missing demo collections once so reloads keep edits. */
export function ensureSeedData(): void {
  if (typeof localStorage === 'undefined') return;

  try {
    if (localStorage.getItem(`${STORAGE_PREFIX}products`) === null) {
      saveCollection(
        'products',
        INITIAL_PRODUCTS.map((product) => ({ ...product })),
      );
    }
  } catch {
    // Seeding is best-effort when storage is unavailable.
  }

  try {
    if (localStorage.getItem(`${STORAGE_PREFIX}orders`) === null) {
      saveCollection('orders', buildSeedOrders(new Date()));
    }
  } catch {
    // Seeding is best-effort when storage is unavailable.
  }
}

/** Restores the initial demo collections after stored data has been wiped. */
export function reseedInitialData(): void {
  try {
    saveCollection(
      'products',
      INITIAL_PRODUCTS.map((product) => ({ ...product })),
    );
  } catch {
    // The user still ends signed out even if storage is unavailable.
  }
  try {
    saveCollection('orders', buildSeedOrders(new Date()));
  } catch {
    // The user still ends signed out even if storage is unavailable.
  }
}
