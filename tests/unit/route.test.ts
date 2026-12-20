import { describe, expect, it } from 'vitest';
import {
  AVERAGE_SPEED_KMH,
  STORE_LOCATION,
  buildCityGraph,
  buildRoutePlan,
  dijkstra,
  haversineKm,
  type WeightedGraph,
} from '../../src/data/route';
import { SERVICE_CITIES } from '../../src/data/cities';
import type { RouteStop } from '../../src/types/entities';

function stop(
  orderId: string,
  latitude: number,
  longitude: number,
  city = 'Custom City',
  province: RouteStop['province'] = 'Laguna',
): RouteStop {
  return {
    orderId,
    customerName: `Customer ${orderId}`,
    address: `${orderId} Street`,
    city,
    province,
    latitude,
    longitude,
    total: 500,
  };
}

const seededStops: RouteStop[] = [
  stop('ORD-0006', 14.18404, 121.12312, 'Calamba City', 'Laguna'),
  stop('ORD-0007', 13.94173, 121.17477, 'Lipa City', 'Batangas'),
  stop('ORD-0008', 14.31876, 120.96414, 'Dasmariñas City', 'Cavite'),
  stop('ORD-0009', 14.64451, 121.23219, 'Antipolo City', 'Rizal'),
];

describe('haversine and city graph', () => {
  it('computes great-circle distances in kilometers', () => {
    expect(haversineKm(STORE_LOCATION, STORE_LOCATION)).toBe(0);
    const oneDegree = haversineKm(
      { latitude: 14, longitude: 121 },
      { latitude: 15, longitude: 121 },
    );
    expect(oneDegree).toBeCloseTo(111.19, 1);
    const storeToCalamba = haversineKm(STORE_LOCATION, {
      latitude: 14.18404,
      longitude: 121.12312,
    });
    expect(storeToCalamba).toBeGreaterThan(20);
    expect(storeToCalamba).toBeLessThan(40);
    expect(
      haversineKm(
        { latitude: 14.18404, longitude: 121.12312 },
        STORE_LOCATION,
      ),
    ).toBeCloseTo(storeToCalamba, 10);
  });

  it('builds a complete 21-node graph for the store and 20 service cities', () => {
    const graph = buildCityGraph();
    expect(Object.keys(graph.nodes)).toHaveLength(21);
    expect(graph.nodes.store).toEqual(STORE_LOCATION);
    expect(Object.keys(graph.nodes)).toContain('calamba-city');
    for (const city of SERVICE_CITIES) {
      expect(graph.adjacency.store).toHaveLength(20);
      expect(
        graph.adjacency[city.id]?.find((edge) => edge.to === 'store')?.distanceKm,
      ).toBeCloseTo(
        haversineKm(STORE_LOCATION, {
          latitude: city.latitude,
          longitude: city.longitude,
        }),
        10,
      );
    }
  });

  it('finds shortest paths with Dijkstra', () => {
    const graph = buildCityGraph();
    const path = dijkstra(graph, 'store', 'calamba-city');
    expect(path).not.toBeNull();
    expect(path?.path[0]).toBe('store');
    expect(path?.path[path.path.length - 1]).toBe('calamba-city');
    expect(path?.distanceKm).toBeCloseTo(
      haversineKm(STORE_LOCATION, {
        latitude: 14.18404,
        longitude: 121.12312,
      }),
      10,
    );

    const custom: WeightedGraph = {
      nodes: {
        a: { latitude: 0, longitude: 0 },
        b: { latitude: 0, longitude: 1 },
        c: { latitude: 0, longitude: 2 },
      },
      adjacency: {
        a: [
          { to: 'b', distanceKm: 1 },
          { to: 'c', distanceKm: 5 },
        ],
        b: [
          { to: 'a', distanceKm: 1 },
          { to: 'c', distanceKm: 1 },
        ],
        c: [
          { to: 'a', distanceKm: 5 },
          { to: 'b', distanceKm: 1 },
        ],
      },
    };
    expect(dijkstra(custom, 'a', 'c')).toEqual({
      distanceKm: 2,
      path: ['a', 'b', 'c'],
    });
    expect(dijkstra(custom, 'a', 'a')).toEqual({ distanceKm: 0, path: ['a'] });
    expect(dijkstra(custom, 'a', 'missing')).toBeNull();
  });
});

describe('route optimization', () => {
  it('returns an empty offline plan for zero selected stops', () => {
    expect(buildRoutePlan([])).toEqual({
      stops: [],
      visitOrder: [],
      legs: [],
      totalDistanceKm: 0,
      optimalMinutes: 0,
      randomMinutes: 0,
      minutesSaved: 0,
      geometry: [],
      snapDistances: {},
      source: 'offline',
    });
  });

  it('computes a store -> stop -> store plan for a single stop', () => {
    const plan = buildRoutePlan([seededStops[0]!]);
    const storeToStop = haversineKm(STORE_LOCATION, {
      latitude: 14.18404,
      longitude: 121.12312,
    });

    expect(plan.stops).toHaveLength(1);
    expect(plan.visitOrder.map((entry) => entry.orderId)).toEqual(['ORD-0006']);
    expect(plan.legs.map((leg) => [leg.from, leg.to])).toEqual([
      ['store', 'ORD-0006'],
      ['ORD-0006', 'store'],
    ]);
    expect(plan.totalDistanceKm).toBeCloseTo(storeToStop * 2, 6);
    expect(plan.optimalMinutes).toBeCloseTo((storeToStop * 2 * 60) / AVERAGE_SPEED_KMH, 6);
    expect(plan.randomMinutes).toBeCloseTo(plan.optimalMinutes, 6);
    expect(plan.minutesSaved).toBe(0);
    expect(plan.source).toBe('offline');
    expect(plan.snapDistances).toEqual({});
    expect(plan.geometry).toEqual([
      STORE_LOCATION,
      {
        latitude: 14.18404,
        longitude: 121.12312,
      },
      STORE_LOCATION,
    ]);
  });

  it('optimizes the four seeded To Ship stops and compares against a random route', () => {
    const plan = buildRoutePlan(seededStops);
    const repeated = buildRoutePlan([...seededStops].reverse());

    expect(plan.visitOrder).toHaveLength(4);
    expect(new Set(plan.visitOrder.map((entry) => entry.orderId))).toEqual(
      new Set(['ORD-0006', 'ORD-0007', 'ORD-0008', 'ORD-0009']),
    );
    expect(plan.legs).toHaveLength(5);
    expect(plan.legs[0]?.from).toBe('store');
    expect(plan.legs[0]?.to).toBe(plan.visitOrder[0]?.orderId);
    expect(plan.legs[plan.legs.length - 1]?.to).toBe('store');
    for (let index = 0; index < plan.visitOrder.length - 1; index += 1) {
      expect(plan.legs[index]?.to).toBe(plan.visitOrder[index]?.orderId);
      expect(plan.legs[index + 1]?.from).toBe(plan.visitOrder[index]?.orderId);
    }
    expect(plan.totalDistanceKm).toBeCloseTo(
      plan.legs.reduce((sum, leg) => sum + leg.distanceKm, 0),
      10,
    );
    expect(plan.optimalMinutes).toBeCloseTo(
      (plan.totalDistanceKm / AVERAGE_SPEED_KMH) * 60,
      10,
    );
    expect(plan.randomMinutes).toBeGreaterThan(0);
    expect(plan.minutesSaved).toBeGreaterThanOrEqual(0);
    expect(plan.minutesSaved).toBeCloseTo(
      Math.max(0, Math.round(Math.max(0, plan.randomMinutes - plan.optimalMinutes) * 10) / 10),
      6,
    );
    expect(plan.source).toBe('offline');
    expect(plan.snapDistances).toEqual({});
    expect(plan.geometry).toHaveLength(6);
    expect(plan.geometry[0]).toEqual(STORE_LOCATION);
    expect(plan.geometry[plan.geometry.length - 1]).toEqual(STORE_LOCATION);
    expect(plan.geometry.slice(1, 5)).toEqual(
      plan.visitOrder.map((entry) => ({
        latitude: entry.latitude,
        longitude: entry.longitude,
      })),
    );
    expect(repeated).toEqual(plan);
  });

  it('starts at the store and picks the nearest unvisited stop next', () => {
    const near = stop('ORD-NEAR', STORE_LOCATION.latitude + 0.01, STORE_LOCATION.longitude);
    const far = stop('ORD-FAR', 14.64451, 121.23219, 'Antipolo City', 'Rizal');
    const secondNear = stop(
      'ORD-NEAR-2',
      STORE_LOCATION.latitude + 0.02,
      STORE_LOCATION.longitude,
    );

    const plan = buildRoutePlan([far, secondNear, near]);
    expect(plan.visitOrder.map((entry) => entry.orderId)).toEqual([
      'ORD-NEAR',
      'ORD-NEAR-2',
      'ORD-FAR',
    ]);
  });

  it('breaks distance ties by lowest order ID and keeps overlapping stops separate', () => {
    const a = stop('ORD-B', 14.2, 121.1);
    const b = stop('ORD-A', 14.2, 121.1);
    const plan = buildRoutePlan([a, b]);
    expect(plan.visitOrder.map((entry) => entry.orderId)).toEqual(['ORD-A', 'ORD-B']);
    expect(plan.stops).toHaveLength(2);
  });

  it('uses the service-city graph node for stops inside a service city', () => {
    const pinNear = stop('ORD-0006', 14.18404, 121.12312, 'Calamba City', 'Laguna');
    const pinShifted = stop('ORD-0006', 14.185, 121.124, 'Calamba City', 'Laguna');
    expect(buildRoutePlan([pinShifted]).totalDistanceKm).toBeCloseTo(
      buildRoutePlan([pinNear]).totalDistanceKm,
      10,
    );
  });

  it('computes a 12-stop route in under one second', () => {
    const stops = SERVICE_CITIES.slice(0, 12).map((city, index) =>
      stop(
        `ORD-${String(index + 1).padStart(4, '0')}`,
        city.latitude,
        city.longitude,
        city.name,
        city.province,
      ),
    );

    const startedAt = performance.now();
    const plan = buildRoutePlan(stops);
    const elapsed = performance.now() - startedAt;

    expect(plan.visitOrder).toHaveLength(12);
    expect(new Set(plan.visitOrder.map((entry) => entry.orderId)).size).toBe(12);
    expect(plan.legs).toHaveLength(13);
    expect(elapsed).toBeLessThan(1000);
  });

  it('uses the stop coordinates for orders outside the service-city set', () => {
    const outside = stop('ORD-X', STORE_LOCATION.latitude + 0.1, STORE_LOCATION.longitude + 0.1);
    const expected = haversineKm(STORE_LOCATION, outside) * 2;
    expect(buildRoutePlan([outside]).totalDistanceKm).toBeCloseTo(expected, 6);
  });
});
