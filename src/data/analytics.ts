import type {
  CityRevenueMap,
  CityRevenueStats,
  DashboardStats,
  Order,
  Product,
  ProvinceRevenue,
  Province,
  SalesTrendPoint,
  TopProduct,
} from '../types/entities';
import { PROVINCES } from './cities';

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export interface DashboardData {
  stats: DashboardStats;
  salesTrend: SalesTrendPoint[];
  provinceRevenue: ProvinceRevenue[];
  topProducts: TopProduct[];
  lowStock: Product[];
  cityRevenue: CityRevenueMap;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function cityStatsKey(province: string, cityName: string): string {
  return `${province.trim()}|${cityName.trim().toLowerCase()}`;
}

export function getDashboardStats(orders: readonly Order[]): DashboardStats {
  let totalRevenue = 0;
  let pending = 0;
  let toShip = 0;
  let delivered = 0;
  let declined = 0;

  for (const order of orders) {
    if (order.status !== 'Declined') totalRevenue += order.total;
    if (order.status === 'Pending') pending += 1;
    else if (order.status === 'To Ship') toShip += 1;
    else if (order.status === 'Delivered') delivered += 1;
    else if (order.status === 'Declined') declined += 1;
  }

  return {
    totalTransactions: orders.length,
    totalRevenue,
    pending,
    toShip,
    delivered,
    declined,
  };
}

export function getSalesTrend(
  orders: readonly Order[],
  now: Date = new Date(),
): SalesTrendPoint[] {
  const buckets: SalesTrendPoint[] = [];
  const indexByKey = new Map<string, number>();

  for (let offset = 11; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    indexByKey.set(monthKey, buckets.length);
    buckets.push({
      monthKey,
      label: MONTH_LABELS[date.getMonth()] ?? '',
      revenue: 0,
    });
  }

  for (const order of orders) {
    if (order.status === 'Declined') continue;
    const createdAt = new Date(order.createdAt);
    if (Number.isNaN(createdAt.getTime())) continue;
    const monthKey = `${createdAt.getFullYear()}-${String(createdAt.getMonth() + 1).padStart(2, '0')}`;
    const index = indexByKey.get(monthKey);
    if (index === undefined) continue;
    const bucket = buckets[index];
    if (bucket) bucket.revenue += order.total;
  }

  return buckets;
}

export function getProvinceRevenue(orders: readonly Order[]): ProvinceRevenue[] {
  const totals = new Map<Province, number>(
    PROVINCES.map((province) => [province, 0]),
  );
  let totalRevenue = 0;

  for (const order of orders) {
    if (order.status === 'Declined') continue;
    totalRevenue += order.total;
    if (order.province && totals.has(order.province)) {
      totals.set(order.province, (totals.get(order.province) ?? 0) + order.total);
    }
  }

  return PROVINCES.map((province) => {
    const revenue = totals.get(province) ?? 0;
    return {
      province,
      revenue,
      share: totalRevenue > 0 ? (revenue / totalRevenue) * 100 : 0,
    };
  });
}

export function getTopProducts(
  orders: readonly Order[],
  limit = 5,
): TopProduct[] {
  const products = new Map<string, TopProduct>();

  for (const order of orders) {
    if (order.status === 'Declined') continue;
    for (const item of order.items) {
      const entry = products.get(item.productId);
      if (entry) {
        entry.units += item.quantity;
        entry.revenue += item.lineTotal;
      } else {
        products.set(item.productId, {
          productId: item.productId,
          name: item.name,
          units: item.quantity,
          revenue: item.lineTotal,
        });
      }
    }
  }

  return Array.from(products.values())
    .sort(
      (a, b) =>
        b.units - a.units ||
        b.revenue - a.revenue ||
        a.name.localeCompare(b.name),
    )
    .slice(0, limit);
}

export function getLowStockProducts(products: readonly Product[]): Product[] {
  return products
    .filter((product) => product.stock <= product.restockThreshold)
    .map((product) => ({ ...product }))
    .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name));
}

interface CityAccumulator {
  orders: number;
  revenue: number;
  productUnits: Map<string, TopProduct>;
}

export function getCityRevenueMap(orders: readonly Order[]): CityRevenueMap {
  const accumulators = new Map<string, CityAccumulator>();

  for (const order of orders) {
    if (order.status === 'Declined') continue;
    if (!order.province || !order.city) continue;
    const key = cityStatsKey(order.province, order.city);
    let accumulator = accumulators.get(key);
    if (!accumulator) {
      accumulator = { orders: 0, revenue: 0, productUnits: new Map() };
      accumulators.set(key, accumulator);
    }
    accumulator.orders += 1;
    accumulator.revenue += order.total;

    for (const item of order.items) {
      const product = accumulator.productUnits.get(item.productId);
      if (product) {
        product.units += item.quantity;
        product.revenue += item.lineTotal;
      } else {
        accumulator.productUnits.set(item.productId, {
          productId: item.productId,
          name: item.name,
          units: item.quantity,
          revenue: item.lineTotal,
        });
      }
    }
  }

  const result: CityRevenueMap = {};
  for (const [key, accumulator] of accumulators) {
    const topProduct =
      Array.from(accumulator.productUnits.values()).sort(
        (a, b) =>
          b.units - a.units ||
          b.revenue - a.revenue ||
          a.name.localeCompare(b.name),
      )[0]?.name ?? null;
    result[key] = {
      orders: accumulator.orders,
      revenue: accumulator.revenue,
      topProduct,
    };
  }
  return result;
}

const EMPTY_CITY_STATS: CityRevenueStats = {
  orders: 0,
  revenue: 0,
  topProduct: null,
};

export function getCityRevenueStats(
  map: CityRevenueMap,
  province: string,
  cityName: string,
): CityRevenueStats {
  const stats = map[cityStatsKey(province, cityName)];
  return stats ? { ...stats } : { ...EMPTY_CITY_STATS };
}

export function getDashboardData(
  orders: readonly Order[],
  products: readonly Product[],
  now: Date = new Date(),
): DashboardData {
  return {
    stats: getDashboardStats(orders),
    salesTrend: getSalesTrend(orders, now),
    provinceRevenue: getProvinceRevenue(orders),
    topProducts: getTopProducts(orders),
    lowStock: getLowStockProducts(products),
    cityRevenue: getCityRevenueMap(orders),
  };
}

export { round1 };
