import { describe, expect, it } from 'vitest';
import {
  cityStatsKey,
  getCityRevenueMap,
  getCityRevenueStats,
  getDashboardData,
  getDashboardStats,
  getLowStockProducts,
  getProvinceRevenue,
  getSalesTrend,
  getTopProducts,
} from '../../src/data/analytics';
import { INITIAL_PRODUCTS, buildSeedOrders } from '../../src/data/seed';
import type { Order, Product } from '../../src/types/entities';

const FIXED_NOW = new Date(2026, 11, 19, 12, 0, 0);
const ORDERS = buildSeedOrders(FIXED_NOW);

describe('dashboard analytics', () => {
  it('computes seeded dashboard cards excluding Declined revenue', () => {
    expect(getDashboardStats(ORDERS)).toEqual({
      totalTransactions: 12,
      totalRevenue: 14210,
      pending: 3,
      toShip: 4,
      delivered: 3,
      declined: 2,
    });
  });

  it('builds 12 trailing monthly revenue buckets excluding Declined orders', () => {
    const trend = getSalesTrend(ORDERS, FIXED_NOW);

    expect(trend).toHaveLength(12);
    expect(trend.map((point) => point.monthKey)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(trend.map((point) => point.label)).toEqual([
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
    ]);
    expect(trend.map((point) => point.revenue)).toEqual([
      1070, 0, 1700, 1960, 0, 0, 1460, 1890, 1330, 1330, 950, 2520,
    ]);
    expect(trend.reduce((sum, point) => sum + point.revenue, 0)).toBe(14210);
  });

  it('handles cross-year trailing windows and ignores orders older than 12 months', () => {
    const now = new Date(2026, 1, 15, 12, 0, 0);
    const base = ORDERS[0]!;
    const orders: Order[] = [
      { ...base, id: 'ORD-OLD', createdAt: new Date(2025, 0, 10, 10).toISOString(), status: 'Delivered', total: 999 },
      { ...base, id: 'ORD-Y', createdAt: new Date(2025, 2, 10, 10).toISOString(), status: 'Delivered', total: 100 },
      { ...base, id: 'ORD-T', createdAt: new Date(2026, 0, 10, 10).toISOString(), status: 'To Ship', total: 200 },
      { ...base, id: 'ORD-D', createdAt: new Date(2026, 1, 10, 10).toISOString(), status: 'Declined', total: 500 },
    ];

    const trend = getSalesTrend(orders, now);
    expect(trend.map((point) => point.monthKey)).toEqual([
      '2025-03',
      '2025-04',
      '2025-05',
      '2025-06',
      '2025-07',
      '2025-08',
      '2025-09',
      '2025-10',
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
    ]);
    expect(trend[0]?.revenue).toBe(100);
    expect(trend[10]?.revenue).toBe(200);
    expect(trend[11]?.revenue).toBe(0);
    expect(getDashboardStats(orders).totalRevenue).toBe(1299);
  });

  it('computes revenue by province for all five provinces with shares', () => {
    const provinceRevenue = getProvinceRevenue(ORDERS);
    expect(provinceRevenue.map(({ province, revenue }) => [province, revenue])).toEqual([
      ['Batangas', 2960],
      ['Cavite', 3920],
      ['Laguna', 3090],
      ['Quezon', 2910],
      ['Rizal', 1330],
    ]);
    for (const entry of provinceRevenue) {
      expect(entry.share).toBeCloseTo((entry.revenue / 14210) * 100, 6);
    }
    expect(provinceRevenue.reduce((sum, entry) => sum + entry.share, 0)).toBeCloseTo(100, 6);
  });

  it('ranks the top five products by units, revenue, then name and excludes Declined', () => {
    expect(getTopProducts(ORDERS)).toEqual([
      { productId: 'dicalite', name: 'Dicalite', units: 4, revenue: 1800 },
      { productId: 'dadi-de-powder', name: 'Dadi De Powder', units: 4, revenue: 1520 },
      { productId: 'fujichlon', name: 'Fuji Chlon 70%', units: 3, revenue: 3600 },
      { productId: 'neo-chlor', name: 'Neo-Chlor', units: 3, revenue: 1440 },
      { productId: 'dry-acid-5kg', name: 'Dry Acid 5kg', units: 3, revenue: 1050 },
    ]);
  });

  it('lists products at or below threshold sorted by stock then name', () => {
    const products: Product[] = INITIAL_PRODUCTS.map((product) => ({ ...product }));
    expect(getLowStockProducts(products).map((product) => [product.id, product.stock])).toEqual([
      ['filter-parts', 0],
      ['vacuum-head', 3],
      ['leaf-scoop', 4],
    ]);
    products[1] = { ...products[1]!, stock: 5 };
    expect(getLowStockProducts(products).map((product) => product.id)).toEqual([
      'filter-parts',
      'vacuum-head',
      'leaf-scoop',
      'fujichlon',
    ]);
    expect(
      getLowStockProducts(products.map((product) => ({ ...product, stock: 10 }))),
    ).toEqual([]);
  });

  it('aggregates city revenue, order counts, and top product from non-Declined orders', () => {
    const cityRevenue = getCityRevenueMap(ORDERS);

    expect(cityRevenue[cityStatsKey('Laguna', 'Calamba City')]).toEqual({
      orders: 1,
      revenue: 1460,
      topProduct: 'Neo-Chlor',
    });
    expect(cityRevenue[cityStatsKey('Batangas', 'Batangas City')]).toEqual({
      orders: 1,
      revenue: 1070,
      topProduct: 'Dry Acid 5kg',
    });
    expect(cityRevenue[cityStatsKey('Batangas', 'Lipa City')]).toEqual({
      orders: 1,
      revenue: 1890,
      topProduct: 'Algae Off',
    });
    expect(cityRevenue[cityStatsKey('Rizal', 'Taytay')]).toBeUndefined();
    expect(getCityRevenueStats(cityRevenue, 'Rizal', 'Taytay')).toEqual({
      orders: 0,
      revenue: 0,
      topProduct: null,
    });

    const tieOrders: Order[] = [
      {
        ...ORDERS[0]!,
        status: 'Delivered',
        city: 'Tanay',
        province: 'Rizal',
        items: [
          { productId: 'b', name: 'Beta', image: '/b.png', unitPrice: 100, quantity: 1, lineTotal: 100 },
        ],
        total: 150,
      },
      {
        ...ORDERS[0]!,
        status: 'To Ship',
        city: 'Tanay',
        province: 'Rizal',
        items: [
          { productId: 'a', name: 'Alpha', image: '/a.png', unitPrice: 100, quantity: 1, lineTotal: 100 },
        ],
        total: 180,
      },
    ];
    expect(getCityRevenueMap(tieOrders)[cityStatsKey('Rizal', 'Tanay')]).toEqual({
      orders: 2,
      revenue: 330,
      topProduct: 'Alpha',
    });
  });

  it('returns complete zeroed dashboard data for zero orders', () => {
    const data = getDashboardData([], INITIAL_PRODUCTS, FIXED_NOW);

    expect(data.stats).toEqual({
      totalTransactions: 0,
      totalRevenue: 0,
      pending: 0,
      toShip: 0,
      delivered: 0,
      declined: 0,
    });
    expect(data.salesTrend).toHaveLength(12);
    expect(data.salesTrend.every((point) => point.revenue === 0)).toBe(true);
    expect(data.provinceRevenue).toEqual([
      { province: 'Batangas', revenue: 0, share: 0 },
      { province: 'Cavite', revenue: 0, share: 0 },
      { province: 'Laguna', revenue: 0, share: 0 },
      { province: 'Quezon', revenue: 0, share: 0 },
      { province: 'Rizal', revenue: 0, share: 0 },
    ]);
    expect(data.topProducts).toEqual([]);
    expect(data.lowStock.map((product) => product.id)).toEqual([
      'filter-parts',
      'vacuum-head',
      'leaf-scoop',
    ]);
    expect(data.cityRevenue).toEqual({});
  });

  it('builds complete dashboard data for seeded orders', () => {
    const data = getDashboardData(ORDERS, INITIAL_PRODUCTS, FIXED_NOW);
    expect(data.stats.totalRevenue).toBe(14210);
    expect(data.lowStock).toHaveLength(3);
    expect(data.cityRevenue[cityStatsKey('Quezon', 'Lucban')]).toEqual({
      orders: 1,
      revenue: 950,
      topProduct: 'Dicalite',
    });
  });
});
