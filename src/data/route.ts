import type {
  GeoPoint,
  RouteLeg,
  RoutePlan,
  RouteStop,
} from '../types/entities';
import { SERVICE_CITIES, findServiceCityByName } from './cities';

export const STORE_LOCATION: GeoPoint = {
  latitude: 13.9653472,
  longitude: 121.0304496,
};
export const AVERAGE_SPEED_KMH = 35;
export const STORE_NODE_ID = 'store';

const EARTH_RADIUS_KM = 6371;

export interface GraphEdge {
  to: string;
  distanceKm: number;
}

export interface WeightedGraph {
  nodes: Record<string, GeoPoint>;
  adjacency: Record<string, GraphEdge[]>;
}

/** Great-circle distance in kilometers between two coordinates. */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const deltaLat = toRadians(b.latitude - a.latitude);
  const deltaLng = toRadians(b.longitude - a.longitude);
  const sinLat = Math.sin(deltaLat / 2);
  const sinLng = Math.sin(deltaLng / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Builds the complete city graph: store + 20 service cities + any extra stop
 * coordinates, with every pair connected by its haversine distance.
 */
export function buildCityGraph(
  extraNodes: Readonly<Record<string, GeoPoint>> = {},
): WeightedGraph {
  const nodes: Record<string, GeoPoint> = {
    [STORE_NODE_ID]: { ...STORE_LOCATION },
  };
  for (const city of SERVICE_CITIES) {
    nodes[city.id] = { latitude: city.latitude, longitude: city.longitude };
  }
  for (const [id, point] of Object.entries(extraNodes)) {
    nodes[id] = { latitude: point.latitude, longitude: point.longitude };
  }

  const ids = Object.keys(nodes);
  const adjacency: Record<string, GraphEdge[]> = {};
  for (const id of ids) adjacency[id] = [];
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = 0; j < ids.length; j += 1) {
      if (i === j) continue;
      const fromId = ids[i];
      const toId = ids[j];
      if (fromId === undefined || toId === undefined) continue;
      const from = nodes[fromId];
      const to = nodes[toId];
      if (!from || !to) continue;
      adjacency[fromId]?.push({ to: toId, distanceKm: haversineKm(from, to) });
    }
  }
  return { nodes, adjacency };
}

export interface ShortestPath {
  distanceKm: number;
  path: string[];
}

/** Dijkstra shortest path over the weighted graph. */
export function dijkstra(
  graph: WeightedGraph,
  startId: string,
  endId: string,
): ShortestPath | null {
  if (!graph.nodes[startId] || !graph.nodes[endId]) return null;
  if (startId === endId) return { distanceKm: 0, path: [startId] };

  const distances = new Map<string, number>();
  const previous = new Map<string, string>();
  const visited = new Set<string>();

  for (const id of Object.keys(graph.nodes)) distances.set(id, Infinity);
  distances.set(startId, 0);

  while (true) {
    let current: string | null = null;
    let currentDistance = Infinity;
    for (const [id, distance] of distances) {
      if (visited.has(id)) continue;
      if (distance < currentDistance) {
        current = id;
        currentDistance = distance;
      }
    }
    if (current === null) break;
    if (current === endId) break;
    visited.add(current);

    for (const edge of graph.adjacency[current] ?? []) {
      if (visited.has(edge.to)) continue;
      const candidate = currentDistance + edge.distanceKm;
      if (candidate < (distances.get(edge.to) ?? Infinity)) {
        distances.set(edge.to, candidate);
        previous.set(edge.to, current);
      }
    }
  }

  const total = distances.get(endId) ?? Infinity;
  if (!Number.isFinite(total)) return null;

  const path: string[] = [];
  let cursor: string | undefined = endId;
  while (cursor !== undefined) {
    path.unshift(cursor);
    if (cursor === startId) break;
    cursor = previous.get(cursor);
  }
  if (path[0] !== startId) return null;
  return { distanceKm: total, path };
}

interface StopNode {
  stop: RouteStop;
  nodeId: string;
}

function resolveStops(stops: readonly RouteStop[]): {
  sorted: RouteStop[];
  nodes: StopNode[];
  extras: Record<string, GeoPoint>;
} {
  const sorted = stops
    .map((stop) => ({ ...stop }))
    .sort((a, b) => a.orderId.localeCompare(b.orderId));
  const extras: Record<string, GeoPoint> = {};
  const nodes: StopNode[] = sorted.map((stop) => {
    const city = findServiceCityByName(stop.province, stop.city);
    if (city) return { stop, nodeId: city.id };
    const nodeId = `stop:${stop.orderId}`;
    extras[nodeId] = {
      latitude: stop.latitude,
      longitude: stop.longitude,
    };
    return { stop, nodeId };
  });
  return { sorted, nodes, extras };
}

function routeDistance(
  graph: WeightedGraph,
  nodes: readonly StopNode[],
  order: readonly number[],
): { distanceKm: number; legs: RouteLeg[] } {
  const legs: RouteLeg[] = [];
  let distanceKm = 0;
  let currentNode = STORE_NODE_ID;
  let currentLabel = STORE_NODE_ID;

  for (const index of order) {
    const target = nodes[index];
    if (!target) continue;
    const path = dijkstra(graph, currentNode, target.nodeId);
    const legDistance = path?.distanceKm ?? 0;
    legs.push({
      from: currentLabel,
      to: target.stop.orderId,
      distanceKm: legDistance,
    });
    distanceKm += legDistance;
    currentNode = target.nodeId;
    currentLabel = target.stop.orderId;
  }

  const returnPath = dijkstra(graph, currentNode, STORE_NODE_ID);
  const returnDistance = returnPath?.distanceKm ?? 0;
  legs.push({
    from: currentLabel,
    to: STORE_NODE_ID,
    distanceKm: returnDistance,
  });
  distanceKm += returnDistance;
  return { distanceKm, legs };
}

function randomSeed(ids: readonly string[]): number {
  const text = ids.join('|');
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ state;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffledOrder(count: number, ids: readonly string[]): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  if (count <= 1) return order;
  const random = mulberry32(randomSeed(ids));
  for (let index = count - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    const current = order[index];
    const swap = order[swapIndex];
    if (current === undefined || swap === undefined) continue;
    order[index] = swap;
    order[swapIndex] = current;
  }
  return order;
}

function minutesFor(distanceKm: number): number {
  return (distanceKm / AVERAGE_SPEED_KMH) * 60;
}

/**
 * Builds an optimized store -> stops -> store route using nearest-neighbor
 * ordering over Dijkstra distances, plus a deterministic random-route time
 * comparison at 35 km/h.
 */
export function buildRoutePlan(stops: readonly RouteStop[]): RoutePlan {
  if (stops.length === 0) {
    return {
      stops: [],
      visitOrder: [],
      legs: [],
      totalDistanceKm: 0,
      optimalMinutes: 0,
      randomMinutes: 0,
      minutesSaved: 0,
    };
  }

  const { sorted, nodes, extras } = resolveStops(stops);
  const graph = buildCityGraph(extras);

  const remaining = new Set<number>(nodes.map((_, index) => index));
  const visitIndices: number[] = [];
  const legs: RouteLeg[] = [];
  let totalDistanceKm = 0;
  let currentNode = STORE_NODE_ID;
  let currentLabel = STORE_NODE_ID;

  while (remaining.size > 0) {
    let bestIndex: number | null = null;
    let bestDistance = Infinity;
    let bestOrderId = '';

    for (const index of remaining) {
      const candidate = nodes[index];
      if (!candidate) continue;
      const path = dijkstra(graph, currentNode, candidate.nodeId);
      const distance = path?.distanceKm ?? Infinity;
      if (
        distance < bestDistance - 1e-12 ||
        (Math.abs(distance - bestDistance) <= 1e-12 &&
          (bestIndex === null ||
            candidate.stop.orderId.localeCompare(bestOrderId) < 0))
      ) {
        bestIndex = index;
        bestDistance = distance;
        bestOrderId = candidate.stop.orderId;
      }
    }

    if (bestIndex === null) break;
    const chosen = nodes[bestIndex]!;
    legs.push({
      from: currentLabel,
      to: chosen.stop.orderId,
      distanceKm: bestDistance,
    });
    totalDistanceKm += bestDistance;
    visitIndices.push(bestIndex);
    currentNode = chosen.nodeId;
    currentLabel = chosen.stop.orderId;
    remaining.delete(bestIndex);
  }

  const returnPath = dijkstra(graph, currentNode, STORE_NODE_ID);
  const returnDistance = returnPath?.distanceKm ?? 0;
  legs.push({
    from: currentLabel,
    to: STORE_NODE_ID,
    distanceKm: returnDistance,
  });
  totalDistanceKm += returnDistance;

  const optimalMinutes = minutesFor(totalDistanceKm);

  const randomOrder = shuffledOrder(
    nodes.length,
    sorted.map((stop) => stop.orderId),
  );
  const randomRoute = routeDistance(graph, nodes, randomOrder);
  const randomMinutes = minutesFor(randomRoute.distanceKm);
  const minutesSaved = Math.max(
    0,
    Math.round(Math.max(0, randomMinutes - optimalMinutes) * 10) / 10,
  );

  return {
    stops: sorted,
    visitOrder: visitIndices
      .map((index) => nodes[index]?.stop)
      .filter((stop): stop is RouteStop => stop !== undefined),
    legs,
    totalDistanceKm,
    optimalMinutes,
    randomMinutes,
    minutesSaved,
  };
}
