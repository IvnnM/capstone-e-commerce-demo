import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  OSRM_BASE_URL,
  assembleRoadRoutePlan,
  buildOsrmRouteUrl,
  buildOsrmTableUrl,
  buildRoadRouteFromTable,
  createOsrmRouteProvider,
  formatSnapNotice,
  parseOsrmRouteResponse,
  parseOsrmTableResponse,
} from '../../src/data/osrm';
import type { RouteStop } from '../../src/types/entities';

function readFixture(name: string): string {
  return readFileSync(
    resolve(process.cwd(), 'tests', 'fixtures', 'osrm', name),
    'utf8',
  );
}

const tableSeededText = readFixture('table-seeded.json');
const routeSeededText = readFixture('route-seeded.json');
const tableSeeded = JSON.parse(tableSeededText) as unknown;
const routeSeeded = JSON.parse(routeSeededText) as unknown;

const seededStops: RouteStop[] = [
  {
    orderId: 'ORD-0006',
    customerName: 'Mark Bautista',
    address: '19 Rizal St, Calamba City',
    city: 'Calamba City',
    province: 'Laguna',
    latitude: 14.18404,
    longitude: 121.12312,
    total: 1460,
  },
  {
    orderId: 'ORD-0007',
    customerName: 'Liza Mendoza',
    address: '8 Ayala Hwy, Lipa City',
    city: 'Lipa City',
    province: 'Batangas',
    latitude: 13.94173,
    longitude: 121.17477,
    total: 1890,
  },
  {
    orderId: 'ORD-0008',
    customerName: 'Paolo Reyes',
    address: '31 Aguinaldo Hwy, Dasmariñas City',
    city: 'Dasmariñas City',
    province: 'Cavite',
    latitude: 14.31876,
    longitude: 120.96414,
    total: 1330,
  },
  {
    orderId: 'ORD-0009',
    customerName: 'Sofia Villanueva',
    address: '12 Sumulong Hwy, Antipolo City',
    city: 'Antipolo City',
    province: 'Rizal',
    latitude: 14.64451,
    longitude: 121.23219,
    total: 1330,
  },
];

describe('OSRM request URLs', () => {
  it('builds deterministic sorted table and visit-order route URLs', () => {
    expect(OSRM_BASE_URL).toBe('https://router.project-osrm.org');

    expect(
      buildOsrmTableUrl([...seededStops].reverse()),
    ).toBe(
      'https://router.project-osrm.org/table/v1/driving/' +
        '121.0304496,13.9653472;121.12312,14.18404;121.17477,13.94173;' +
        '120.96414,14.31876;121.23219,14.64451?annotations=duration,distance',
    );

    expect(
      buildOsrmRouteUrl(seededStops, [
        'ORD-0007',
        'ORD-0006',
        'ORD-0008',
        'ORD-0009',
      ]),
    ).toBe(
      'https://router.project-osrm.org/route/v1/driving/' +
        '121.0304496,13.9653472;121.17477,13.94173;121.12312,14.18404;' +
        '120.96414,14.31876;121.23219,14.64451;121.0304496,13.9653472' +
        '?overview=full&geometries=geojson&steps=false',
    );
  });
});

describe('OSRM table parsing and optimization', () => {
  it('computes real road distance, duration, visit order, and random comparison from the captured seeded table', () => {
    const table = parseOsrmTableResponse(tableSeeded, seededStops.length);
    const optimized = buildRoadRouteFromTable(seededStops, table);

    expect(optimized.visitOrder).toEqual([
      'ORD-0007',
      'ORD-0006',
      'ORD-0008',
      'ORD-0009',
    ]);
    expect(optimized.legs).toHaveLength(5);
    expect(optimized.legs.map((leg) => [leg.from, leg.to])).toEqual([
      ['store', 'ORD-0007'],
      ['ORD-0007', 'ORD-0006'],
      ['ORD-0006', 'ORD-0008'],
      ['ORD-0008', 'ORD-0009'],
      ['ORD-0009', 'store'],
    ]);
    expect(optimized.totalDistanceKm).toBeCloseTo(271.5417, 6);
    expect(optimized.optimalMinutes).toBeCloseTo(289.015, 6);
    expect(optimized.randomMinutes).toBeCloseTo(315.8283333333333, 6);
    expect(optimized.minutesSaved).toBe(26.8);
    expect(optimized.legs[0]?.distanceKm).toBeCloseTo(16.7058, 6);
    expect(optimized.legs[0]?.durationMinutes).toBeCloseTo(1837.1 / 60, 6);
    expect(
      optimized.legs.reduce((sum, leg) => sum + leg.distanceKm, 0),
    ).toBeCloseTo(optimized.totalDistanceKm, 10);
  });

  it('chooses the next stop by road duration with an order-ID tie-break', () => {
    const stops: RouteStop[] = [
      { ...seededStops[0]!, orderId: 'ORD-B' },
      { ...seededStops[0]!, orderId: 'ORD-A' },
    ];
    const optimized = buildRoadRouteFromTable(stops, {
      distances: [
        [0, 10_000, 10_000],
        [10_000, 0, 1_000],
        [10_000, 1_000, 0],
      ],
      durations: [
        [0, 600, 600],
        [600, 0, 60],
        [600, 60, 0],
      ],
    });

    expect(optimized.visitOrder).toEqual(['ORD-A', 'ORD-B']);
  });

  it.each([
    ['error code', { code: 'InvalidQuery' }, 0],
    ['missing matrices', { code: 'Ok' }, 1],
    [
      'wrong dimensions',
      {
        code: 'Ok',
        distances: [[0, 1, 2]],
        durations: [
          [0, 10, 20],
          [10, 0, 20],
        ],
      },
      2,
    ],
    [
      'unreachable null cell',
      {
        code: 'Ok',
        distances: [
          [0, 1],
          [1, 0],
        ],
        durations: [
          [0, null],
          [1, 0],
        ],
      },
      1,
    ],
    [
      'negative duration',
      {
        code: 'Ok',
        distances: [
          [0, 1],
          [1, 0],
        ],
        durations: [
          [0, -1],
          [1, 0],
        ],
      },
      1,
    ],
  ])('rejects an invalid table response (%s)', (_label, payload, stopCount) => {
    expect(() => parseOsrmTableResponse(payload, stopCount)).toThrow();
  });
});

describe('OSRM route geometry parsing and assembly', () => {
  it('parses captured road geometry and snap distances for the optimized visit order', () => {
    const route = parseOsrmRouteResponse(
      routeSeeded,
      seededStops.length,
      ['ORD-0007', 'ORD-0006', 'ORD-0008', 'ORD-0009'],
    );

    expect(route.geometry).toHaveLength(7069);
    expect(route.geometry[0]).toEqual({
      latitude: 13.944229,
      longitude: 121.062574,
    });
    expect(route.geometry[route.geometry.length - 1]).toEqual(
      route.geometry[0],
    );
    expect(route.snapDistances.store).toBeCloseTo(4184.014791, 4);
    expect(route.snapDistances['ORD-0007']).toBeCloseTo(3.525615, 4);
    expect(route.snapDistances['ORD-0009']).toBeCloseTo(26.679782, 4);
  });

  it('assembles a live road RoutePlan while keeping the selected stops sorted', () => {
    const table = parseOsrmTableResponse(tableSeeded, seededStops.length);
    const optimized = buildRoadRouteFromTable(seededStops, table);
    const route = parseOsrmRouteResponse(
      routeSeeded,
      seededStops.length,
      optimized.visitOrder,
    );
    const plan = assembleRoadRoutePlan(
      [...seededStops].reverse(),
      { ...optimized, ...route },
      'osrm',
    );

    expect(plan.source).toBe('osrm');
    expect(plan.stops.map((stop) => stop.orderId)).toEqual([
      'ORD-0006',
      'ORD-0007',
      'ORD-0008',
      'ORD-0009',
    ]);
    expect(plan.visitOrder.map((stop) => stop.orderId)).toEqual([
      'ORD-0007',
      'ORD-0006',
      'ORD-0008',
      'ORD-0009',
    ]);
    expect(plan.geometry).toHaveLength(7069);
    expect(plan.snapDistances['ORD-0007']).toBeCloseTo(3.525615, 4);
    expect(plan.totalDistanceKm).toBeCloseTo(271.5417, 6);
    expect(plan.optimalMinutes).toBeCloseTo(289.015, 6);
    expect(plan.randomMinutes).toBeCloseTo(315.8283333333333, 6);
    expect(plan.minutesSaved).toBe(26.8);
  });

  it.each([
    ['error code', { code: 'NoRoute' }, 0],
    [
      'missing geometry',
      {
        code: 'Ok',
        routes: [{ geometry: { coordinates: [] } }],
        waypoints: [],
      },
      1,
    ],
    [
      'short geometry',
      {
        code: 'Ok',
        routes: [
          {
            geometry: {
              coordinates: [[121, 14]],
            },
          },
        ],
        waypoints: [],
      },
      1,
    ],
    [
      'wrong waypoint count',
      {
        code: 'Ok',
        routes: [
          {
            geometry: {
              coordinates: [
                [121, 14],
                [121.1, 14.1],
              ],
            },
          },
        ],
        waypoints: [{ distance: 0 }],
      },
      1,
    ],
  ])('rejects an invalid route response (%s)', (_label, payload, stopCount) => {
    expect(() =>
      parseOsrmRouteResponse(payload, stopCount, ['ORD-0007']),
    ).toThrow();
  });

  it('formats a snap notice only when the pin is more than 100 m from a road', () => {
    expect(formatSnapNotice(0)).toBeNull();
    expect(formatSnapNotice(100)).toBeNull();
    expect(formatSnapNotice(100.1)).toBeNull();
    expect(formatSnapNotice(1578.5)).toBe(
      'Snapped 1579 m to nearest road',
    );
    expect(formatSnapNotice(Number.NaN)).toBeNull();
  });
});

describe('OSRM provider', () => {
  it('fetches the table first, then road geometry for the optimized visit order', async () => {
    const calls: string[] = [];
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('/table/v1/driving/')) {
        return new Response(tableSeededText, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/route/v1/driving/')) {
        return new Response(routeSeededText, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('{"code":"InvalidQuery"}', { status: 400 });
    }) as typeof fetch;

    const provider = createOsrmRouteProvider({
      fetchImpl,
      baseUrl: OSRM_BASE_URL,
      timeoutMs: 1000,
    });
    const result = await provider.fetchRoadRoute([...seededStops].reverse());

    expect(calls).toEqual([
      buildOsrmTableUrl(seededStops),
      buildOsrmRouteUrl(seededStops, [
        'ORD-0007',
        'ORD-0006',
        'ORD-0008',
        'ORD-0009',
      ]),
    ]);
    expect(result.visitOrder.map((stop) => stop.orderId)).toEqual([
      'ORD-0007',
      'ORD-0006',
      'ORD-0008',
      'ORD-0009',
    ]);
    expect(result.geometry).toHaveLength(7069);
    expect(result.totalDistanceKm).toBeCloseTo(271.5417, 6);
    expect(result.optimalMinutes).toBeCloseTo(289.015, 6);
  });

  it('rejects when OSRM returns a non-OK response', async () => {
    const fetchImpl = (async () =>
      new Response('{"code":"Unavailable"}', {
        status: 503,
      })) as typeof fetch;
    const provider = createOsrmRouteProvider({
      fetchImpl,
      timeoutMs: 1000,
    });

    await expect(provider.fetchRoadRoute(seededStops)).rejects.toThrow();
  });
});
