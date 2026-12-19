import type { GeoPoint, RouteLeg, RoutePlan, RouteStop } from '../types/entities';
import { STORE_LOCATION } from './route';

export const OSRM_BASE_URL = 'https://router.project-osrm.org';

export interface OsrmTable { distances: number[][]; durations: number[][] }
export interface OsrmRoadResult { visitOrder: string[]; legs: RouteLeg[]; stops: RouteStop[]; visitStops: RouteStop[]; totalDistanceKm: number; optimalMinutes: number; randomMinutes: number; minutesSaved: number; geometry: GeoPoint[]; snapDistances: Record<string, number> }

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function point(stop: RouteStop | GeoPoint): string { const lat = 'latitude' in stop ? stop.latitude : 0; const lng = 'longitude' in stop ? stop.longitude : 0; return `${lng},${lat}`; }
function coordinatePair(stop: RouteStop): string { return `${stop.longitude},${stop.latitude}`; }

export function buildOsrmTableUrl(stops: readonly RouteStop[], baseUrl = OSRM_BASE_URL): string {
  const sorted = [...stops].sort((a, b) => a.orderId.localeCompare(b.orderId));
  const points = [STORE_LOCATION, ...sorted].map(point).join(';');
  return `${baseUrl}/table/v1/driving/${points}?annotations=duration,distance`;
}

export function buildOsrmRouteUrl(stops: readonly RouteStop[], visitOrder: readonly string[], baseUrl = OSRM_BASE_URL): string {
  const byId = new Map(stops.map(stop => [stop.orderId, stop]));
  const points = [STORE_LOCATION, ...visitOrder.map(id => byId.get(id)).filter((stop): stop is RouteStop => !!stop), STORE_LOCATION].map(stop => 'longitude' in stop ? point(stop) : coordinatePair(stop)).join(';');
  return `${baseUrl}/route/v1/driving/${points}?overview=full&geometries=geojson&steps=false`;
}

function matrix(value: unknown, name: 'distances' | 'durations', stopCount: number): number[][] {
  if (!isRecord(value) || value.code !== 'Ok' || !Array.isArray(value[name])) throw new Error(`OSRM ${name} response is invalid.`);
  const matrix = value[name] as unknown[];
  const size = stopCount + 1;
  if (matrix.length !== size) throw new Error(`OSRM ${name} dimensions are invalid.`);
  return matrix.map(row => {
    if (!Array.isArray(row) || row.length !== size) throw new Error(`OSRM ${name} dimensions are invalid.`);
    return row.map(cell => typeof cell === 'number' && Number.isFinite(cell) && cell >= 0 ? cell : NaN);
  });
}

export function parseOsrmTableResponse(value: unknown, stopCount: number): OsrmTable {
  const distances = matrix(value, 'distances', stopCount); const durations = matrix(value, 'durations', stopCount);
  for (const row of [...distances, ...durations]) for (const cell of row) if (!Number.isFinite(cell)) throw new Error('OSRM table contains an unreachable route.');
  return { distances, durations };
}

function shuffledOrder(count: number, ids: readonly string[]): number[] {
  const order = Array.from({ length: count }, (_, index) => index); const text = ids.join('|'); let hash = 2166136261;
  for (let index = 0; index < text.length; index++) { hash ^= text.charCodeAt(index); hash = Math.imul(hash, 16777619); }
  let state = hash >>> 0; const random = () => { state = (state + 0x6d2b79f5) | 0; let value = Math.imul(state ^ (state >>> 15), 1 | state); value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ state; return ((value ^ (value >>> 14)) >>> 0) / 4294967296; };
  for (let index = count - 1; index > 0; index--) { const swap = Math.floor(random() * (index + 1)); [order[index], order[swap]] = [order[swap]!, order[index]!]; }
  return order;
}

export function buildRoadRouteFromTable(stops: readonly RouteStop[], table: OsrmTable): OsrmRoadResult {
  if (stops.length === 0) throw new Error('Cannot build a road route without stops.');
  const sorted = [...stops].sort((a, b) => a.orderId.localeCompare(b.orderId));
  const remaining = new Set(sorted.map((_, index) => index)); const visitIndices: number[] = []; let current = 0;
  while (remaining.size) {
    let best: number | null = null; let bestDuration = Infinity; let bestId = '';
    for (const index of remaining) { const duration = table.durations[current]![index + 1]!; const stop = sorted[index]!; if (duration < bestDuration - 1e-9 || (Math.abs(duration - bestDuration) <= 1e-9 && (best === null || stop.orderId.localeCompare(bestId) < 0))) { best = index; bestDuration = duration; bestId = stop.orderId; } }
    if (best === null) break; visitIndices.push(best); current = best + 1; remaining.delete(best);
  }
  const visitOrder = visitIndices.map(index => sorted[index]!.orderId); const visitStops = visitIndices.map(index => sorted[index]!);
  const indices = [0, ...visitIndices.map(index => index + 1), 0]; const legs: RouteLeg[] = [];
  let totalDistanceKm = 0; let optimalSeconds = 0;
  for (let index = 0; index < indices.length - 1; index++) {
    const fromIndex = indices[index]!;
    const toIndex = indices[index + 1]!;
    const from = index === 0 ? 'store' : sorted[fromIndex - 1]?.orderId ?? 'store';
    const to = toIndex === 0 ? 'store' : sorted[toIndex - 1]?.orderId ?? 'store';
    const distanceKm = table.distances[fromIndex]![toIndex]! / 1000;
    const durationMinutes = table.durations[fromIndex]![toIndex]! / 60;
    legs.push({ from, to, distanceKm, durationMinutes });
    totalDistanceKm += distanceKm;
    optimalSeconds += table.durations[fromIndex]![toIndex]!;
  }

  let randomSeconds = 0; let randomDistance = 0; let randomCurrent = 0;
  for (const index of shuffledOrder(sorted.length, sorted.map(stop => stop.orderId))) { const stopIndex = index + 1; randomSeconds += table.durations[randomCurrent]![stopIndex]!; randomDistance += table.distances[randomCurrent]![stopIndex]!; randomCurrent = stopIndex; }
  randomSeconds += table.durations[randomCurrent]![0]!; randomDistance += table.distances[randomCurrent]![0]!;
  const optimalMinutes = optimalSeconds / 60; const randomMinutes = randomSeconds / 60;
  return { visitOrder, legs, stops: sorted, visitStops, totalDistanceKm, optimalMinutes, randomMinutes, minutesSaved: Math.max(0, Math.round(Math.max(0, randomMinutes - optimalMinutes) * 10) / 10), geometry: [], snapDistances: {} };
}

export function parseOsrmRouteResponse(value: unknown, stopCount: number, visitOrder: readonly string[]): { geometry: GeoPoint[]; snapDistances: Record<string, number> } {
  if (!isRecord(value) || value.code !== 'Ok' || !Array.isArray(value.routes) || !Array.isArray(value.waypoints)) throw new Error('OSRM route response is invalid.');
  const route = value.routes[0]; const waypoints = value.waypoints as unknown[];
  if (!isRecord(route) || !isRecord(route.geometry) || !Array.isArray(route.geometry.coordinates) || route.geometry.coordinates.length < 2) throw new Error('OSRM route geometry is invalid.');
  if (waypoints.length !== stopCount + 2) throw new Error('OSRM route waypoints are invalid.');
  const geometry: GeoPoint[] = [];
  for (const coordinate of route.geometry.coordinates as unknown[]) { if (!Array.isArray(coordinate) || coordinate.length < 2 || typeof coordinate[0] !== 'number' || typeof coordinate[1] !== 'number') throw new Error('OSRM route geometry is invalid.'); geometry.push({ latitude: coordinate[1], longitude: coordinate[0] }); }
  const snapDistances: Record<string, number> = { store: 0 }; const ids = ['store', ...visitOrder, 'store'];
  for (let index = 0; index < waypoints.length; index++) { const waypoint = waypoints[index]; if (!isRecord(waypoint) || typeof waypoint.distance !== 'number' || !Number.isFinite(waypoint.distance)) throw new Error('OSRM snap distance is invalid.'); snapDistances[ids[index]!] = waypoint.distance; }
  return { geometry, snapDistances };
}

export function assembleRoadRoutePlan(stops: readonly RouteStop[], road: OsrmRoadResult & { geometry: GeoPoint[]; snapDistances: Record<string, number> }, source: 'osrm' | 'cache'): RoutePlan {
  const sorted = [...stops].sort((a, b) => a.orderId.localeCompare(b.orderId)); const byId = new Map(sorted.map(stop => [stop.orderId, stop]));
  const visitOrder = road.visitOrder.map(id => byId.get(id)).filter((stop): stop is RouteStop => !!stop);
  return { stops: sorted, visitOrder, legs: road.legs, totalDistanceKm: road.totalDistanceKm, optimalMinutes: road.optimalMinutes, randomMinutes: road.randomMinutes, minutesSaved: road.minutesSaved, geometry: road.geometry, snapDistances: road.snapDistances, source };
}

export function formatSnapNotice(distanceMeters: number): string | null {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 100) return null;
  const rounded = Math.round(distanceMeters);
  if (rounded <= 100) return null;
  return `Snapped ${rounded} m to nearest road`;
}

export function createOsrmRouteProvider(options: { fetchImpl?: typeof fetch; baseUrl?: string; timeoutMs?: number } = {}) {
  const fetchImpl = options.fetchImpl ?? fetch; const baseUrl = options.baseUrl ?? OSRM_BASE_URL; const timeoutMs = options.timeoutMs ?? 8000;
  async function request(url: string): Promise<unknown> { const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), timeoutMs); try { const response = await fetchImpl(url, { signal: controller.signal, headers: { Accept: 'application/json' } }); if (!response.ok) throw new Error(`OSRM request failed (${response.status}).`); return await response.json(); } finally { clearTimeout(timer); } }
  return { async fetchRoadRoute(stops: readonly RouteStop[]): Promise<RoutePlan> { if (stops.length === 0) throw new Error('Cannot route zero stops.'); const tableValue = await request(buildOsrmTableUrl(stops, baseUrl)); const table = parseOsrmTableResponse(tableValue, stops.length); const road = buildRoadRouteFromTable(stops, table); const routeValue = await request(buildOsrmRouteUrl(stops, road.visitOrder, baseUrl)); const route = parseOsrmRouteResponse(routeValue, stops.length, road.visitOrder); return assembleRoadRoutePlan(stops, { ...road, ...route }, 'osrm'); } };
}
