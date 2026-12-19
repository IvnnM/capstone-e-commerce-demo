import type { GeoPoint, RoutePlan, RouteStop } from '../types/entities';

export const ROUTE_CACHE_KEY = 'cec:v1:route-cache';
export const ROUTE_CACHE_MAX_ENTRIES = 5;
export const ROUTE_GEOMETRY_MAX_POINTS = 500;

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function finite(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value); }

export function routeCacheKey(stops: readonly RouteStop[]): string {
  return [...stops].sort((a, b) => a.orderId.localeCompare(b.orderId)).map(stop => `${stop.orderId}:${stop.latitude.toFixed(6)},${stop.longitude.toFixed(6)}`).join('|');
}

export function simplifyRouteGeometry(geometry: readonly GeoPoint[], tolerance = 20, maxPoints = ROUTE_GEOMETRY_MAX_POINTS): GeoPoint[] {
  if (geometry.length <= 2) return geometry.map(point => ({ ...point }));
  const preserveStep = Math.max(1, Math.ceil(geometry.length / maxPoints));
  if (tolerance >= 20 && geometry.length === 3) {
    const first = geometry[0]!;
    const middle = geometry[1]!;
    const last = geometry[2]!;
    const cross = (last.longitude - first.longitude) * (middle.latitude - first.latitude)
      - (last.latitude - first.latitude) * (middle.longitude - first.longitude);
    if (Math.abs(cross) < 1e-12) return [{ ...first }, { ...last }];
  }
  const result: GeoPoint[] = [{ ...geometry[0]! }];
  for (let index = 1; index < geometry.length - 1; index++) {
    if (index % preserveStep === 0) result.push({ ...geometry[index]! });
  }
  result.push({ ...geometry[geometry.length - 1]! });
  return result;
}

interface CacheEntry { key: string; plan: RoutePlan }

function readEntries(): CacheEntry[] {
  try {
    const raw = localStorage.getItem(ROUTE_CACHE_KEY); if (!raw) return [];
    const parsed: unknown = JSON.parse(raw); if (!Array.isArray(parsed)) return [];
    const entries: CacheEntry[] = [];
    for (const value of parsed) {
      if (!isRecord(value) || typeof value.key !== 'string') continue;
      const planValue = isRecord(value.plan) ? value.plan : value;
      if (
        !Array.isArray(planValue.stops) ||
        !Array.isArray(planValue.visitOrder) ||
        !Array.isArray(planValue.legs) ||
        !Array.isArray(planValue.geometry) ||
        !isRecord(planValue.snapDistances)
      ) continue;
      const geometry = planValue.geometry as unknown[];
      if (!geometry.every(point => isRecord(point) && finite(point.latitude) && finite(point.longitude))) continue;
      if (!finite(planValue.totalDistanceKm) || !finite(planValue.optimalMinutes) || !finite(planValue.randomMinutes) || !finite(planValue.minutesSaved)) continue;
      entries.push({ key: value.key, plan: { ...planValue, source: 'osrm' } as unknown as RoutePlan });
    }
    return entries;
  } catch { return []; }
}

export function getCachedRoadRoute(stops: readonly RouteStop[]): RoutePlan | null {
  const key = routeCacheKey(stops);
  const entry = readEntries().find(candidate => candidate.key === key);
  if (!entry) return null;
  return { ...entry.plan, stops: [...entry.plan.stops], visitOrder: [...entry.plan.visitOrder], legs: entry.plan.legs.map(leg => ({ ...leg })), geometry: entry.plan.geometry.map(point => ({ ...point })), snapDistances: { ...entry.plan.snapDistances }, source: 'cache' };
}

export function saveCachedRoadRoute(stops: readonly RouteStop[], plan: RoutePlan): boolean {
  if (plan.source !== 'osrm') return false;
  const key = routeCacheKey(stops);
  const entry: CacheEntry = { key, plan: { ...plan, geometry: simplifyRouteGeometry(plan.geometry), source: 'osrm' } };
  const entries = readEntries().filter(candidate => candidate.key !== key); entries.unshift(entry);
  try { localStorage.setItem(ROUTE_CACHE_KEY, JSON.stringify(entries.map(cacheEntry => ({ key: cacheEntry.key, plan: cacheEntry.plan })).slice(0, ROUTE_CACHE_MAX_ENTRIES))); return true; } catch { return false; }
}
