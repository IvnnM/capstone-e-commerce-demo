import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearAllData } from '../../src/data/db';
import {
  ROUTE_CACHE_KEY,
  ROUTE_CACHE_MAX_ENTRIES,
  ROUTE_GEOMETRY_MAX_POINTS,
  getCachedRoadRoute,
  routeCacheKey,
  saveCachedRoadRoute,
  simplifyRouteGeometry,
} from '../../src/data/routeCache';
import type { GeoPoint, RoutePlan, RouteStop } from '../../src/types/entities';
import { installMemoryStorage, type MemoryStorage } from './helpers';

function stop(
  orderId: string,
  latitude: number,
  longitude: number,
): RouteStop {
  return {
    orderId,
    customerName: `Customer ${orderId}`,
    address: `${orderId} Street`,
    city: 'Lipa City',
    province: 'Batangas',
    latitude,
    longitude,
    total: 500,
  };
}

const stops: RouteStop[] = [
  stop('ORD-0006', 14.18404, 121.12312),
  stop('ORD-0007', 13.94173, 121.17477),
];

function samplePlan(overrides: Partial<RoutePlan> = {}): RoutePlan {
  const geometry: GeoPoint[] = [
    { latitude: 13.9, longitude: 121.0 },
    { latitude: 13.91, longitude: 121.02 },
    { latitude: 13.92, longitude: 121.04 },
    { latitude: 13.93, longitude: 121.06 },
  ];
  return {
    stops,
    visitOrder: [stops[1]!, stops[0]!],
    legs: [
      {
        from: 'store',
        to: 'ORD-0007',
        distanceKm: 16.7,
        durationMinutes: 30.6,
      },
      {
        from: 'ORD-0007',
        to: 'ORD-0006',
        distanceKm: 36.2,
        durationMinutes: 37,
      },
      {
        from: 'ORD-0006',
        to: 'store',
        distanceKm: 46.4,
        durationMinutes: 51.5,
      },
    ],
    totalDistanceKm: 99.3,
    optimalMinutes: 119.1,
    randomMinutes: 130.4,
    minutesSaved: 11.3,
    geometry,
    snapDistances: { store: 4184, 'ORD-0007': 3.5, 'ORD-0006': 3.3 },
    source: 'osrm',
    ...overrides,
  };
}

describe('route cache key and geometry simplification', () => {
  it('keys on the canonical ordered stop IDs and coordinates', () => {
    const key = routeCacheKey(stops);
    expect(routeCacheKey([...stops].reverse())).toBe(key);
    expect(
      routeCacheKey([stops[0]!, { ...stops[1]!, latitude: 13.95 }]),
    ).not.toBe(key);
    expect(routeCacheKey([stops[0]!])).not.toBe(key);
    expect(routeCacheKey([stops[0]!, stops[1]!, stop('ORD-0010', 14.2, 121.2)])).not.toBe(
      key,
    );
  });

  it('simplifies a real OSRM geometry to the point cap while preserving endpoints', () => {
    const fixture = JSON.parse(
      readFileSync(
        resolve(process.cwd(), 'tests', 'fixtures', 'osrm', 'route-seeded.json'),
        'utf8',
      ),
    ) as {
      routes: Array<{ geometry: { coordinates: Array<[number, number]> } }>;
    };
    const geometry = fixture.routes[0]!.geometry.coordinates.map(
      ([longitude, latitude]) => ({ latitude, longitude }),
    );
    const simplified = simplifyRouteGeometry(geometry, 20, 200);

    expect(geometry).toHaveLength(7069);
    expect(simplified.length).toBeGreaterThan(2);
    expect(simplified.length).toBeLessThanOrEqual(200);
    expect(simplified[0]).toEqual(geometry[0]);
    expect(simplified[simplified.length - 1]).toEqual(
      geometry[geometry.length - 1],
    );
  });

  it('collapses collinear points and keeps endpoints for short routes', () => {
    const line: GeoPoint[] = [
      { latitude: 14, longitude: 121 },
      { latitude: 14, longitude: 121.005 },
      { latitude: 14, longitude: 121.01 },
    ];
    expect(simplifyRouteGeometry(line, 20, 100)).toEqual([
      line[0],
      line[2],
    ]);
    expect(simplifyRouteGeometry([line[0]!], 20, 100)).toEqual([line[0]]);
    expect(simplifyRouteGeometry([], 20, 100)).toEqual([]);
  });
});

describe('route cache persistence', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = installMemoryStorage();
  });

  it('saves a simplified road route under cec:v1:route-cache and restores it as cached', () => {
    const plan = samplePlan();
    expect(saveCachedRoadRoute(stops, plan)).toBe(true);

    const raw = storage.getItem(ROUTE_CACHE_KEY);
    expect(ROUTE_CACHE_KEY).toBe('cec:v1:route-cache');
    expect(raw).toBeTruthy();
    const entries = JSON.parse(raw!) as Array<{
      key: string;
      plan: { geometry: unknown[] };
    }>;
    expect(entries).toHaveLength(1);
    expect(entries[0]?.key).toBe(routeCacheKey(stops));
    expect(
      entries[0]?.plan && Array.isArray(entries[0].plan.geometry),
    ).toBe(true);

    const restored = getCachedRoadRoute(stops);
    expect(restored).not.toBeNull();
    expect(restored?.source).toBe('cache');
    expect(restored?.visitOrder.map((entry) => entry.orderId)).toEqual([
      'ORD-0007',
      'ORD-0006',
    ]);
    expect(restored?.stops.map((entry) => entry.orderId)).toEqual([
      'ORD-0006',
      'ORD-0007',
    ]);
    expect(restored?.totalDistanceKm).toBe(plan.totalDistanceKm);
    expect(restored?.optimalMinutes).toBe(plan.optimalMinutes);
    expect(restored?.randomMinutes).toBe(plan.randomMinutes);
    expect(restored?.minutesSaved).toBe(plan.minutesSaved);
    expect(restored?.legs).toEqual(plan.legs);
    expect(restored?.snapDistances).toEqual(plan.snapDistances);
    expect(restored?.geometry[0]).toEqual(plan.geometry[0]);
    expect(restored?.geometry[restored.geometry.length - 1]).toEqual(
      plan.geometry[plan.geometry.length - 1],
    );
  });

  it('does not match when a pin coordinate changes or a stop is added', () => {
    saveCachedRoadRoute(stops, samplePlan());
    const moved = [stops[0]!, { ...stops[1]!, longitude: 121.2 }];
    expect(getCachedRoadRoute(moved)).toBeNull();
    expect(
      getCachedRoadRoute([...stops, stop('ORD-0010', 14.2, 121.2)]),
    ).toBeNull();
  });

  it('keeps at most five entries, newest first, evicting the oldest', () => {
    const variants: RouteStop[][] = Array.from({ length: 6 }, (_, index) => [
      stops[0]!,
      { ...stops[1]!, latitude: 13.94 + index * 0.001 },
    ]);
    for (const variant of variants) {
      expect(saveCachedRoadRoute(variant, samplePlan())).toBe(true);
    }

    const entries = JSON.parse(storage.getItem(ROUTE_CACHE_KEY) ?? '[]') as Array<{
      key: string;
    }>;
    expect(entries).toHaveLength(ROUTE_CACHE_MAX_ENTRIES);
    expect(entries[0]?.key).toBe(routeCacheKey(variants[5]!));
    expect(entries[4]?.key).toBe(routeCacheKey(variants[1]!));
    expect(getCachedRoadRoute(variants[0]!)).toBeNull();
    expect(getCachedRoadRoute(variants[5]!)).not.toBeNull();
  });

  it('replaces an existing entry for the same stop set instead of duplicating it', () => {
    saveCachedRoadRoute(stops, samplePlan());
    const updated = samplePlan({ optimalMinutes: 100 });
    saveCachedRoadRoute(stops, updated);

    const entries = JSON.parse(storage.getItem(ROUTE_CACHE_KEY) ?? '[]') as Array<{
      key: string;
      plan: { optimalMinutes: number };
    }>;
    expect(entries).toHaveLength(1);
    expect(entries[0]?.plan?.optimalMinutes).toBe(100);
    expect(getCachedRoadRoute(stops)?.optimalMinutes).toBe(100);
  });

  it('discards malformed cache storage without throwing and rewrites clean entries', () => {
    storage.setItem(ROUTE_CACHE_KEY, '{not-json');
    expect(getCachedRoadRoute(stops)).toBeNull();

    storage.setItem(
      ROUTE_CACHE_KEY,
      JSON.stringify([
        { key: 'broken', geometry: 'nope' },
        null,
        {
          key: routeCacheKey(stops),
          visitOrder: ['missing'],
          legs: [],
          totalDistanceKm: 1,
          optimalMinutes: 1,
          randomMinutes: 1,
          minutesSaved: 0,
          geometry: [
            { latitude: 14, longitude: 121 },
            { latitude: 14.1, longitude: 121.1 },
          ],
          snapDistances: {},
        },
      ]),
    );
    expect(getCachedRoadRoute(stops)).toBeNull();

    expect(saveCachedRoadRoute(stops, samplePlan())).toBe(true);
    expect(
      (JSON.parse(storage.getItem(ROUTE_CACHE_KEY) ?? '[]') as unknown[]).length,
    ).toBe(1);
  });

  it('treats storage write failure as a cache miss without throwing', () => {
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(saveCachedRoadRoute(stops, samplePlan())).toBe(false);
  });

  it('is cleared by the logout reset (clearAllData)', () => {
    saveCachedRoadRoute(stops, samplePlan());
    expect(storage.getItem(ROUTE_CACHE_KEY)).not.toBeNull();
    storage.setItem('other-app-key', 'keep-me');

    clearAllData();

    expect(storage.getItem(ROUTE_CACHE_KEY)).toBeNull();
    expect(storage.getItem('other-app-key')).toBe('keep-me');
  });

  it('exposes the geometry point budget used by saved road routes', () => {
    expect(ROUTE_GEOMETRY_MAX_POINTS).toBeGreaterThanOrEqual(100);
    expect(ROUTE_GEOMETRY_MAX_POINTS).toBeLessThanOrEqual(1000);
  });
});
