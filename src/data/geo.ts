import type { Province } from '../types/entities';
import {
  PROVINCES,
  findServiceCityByGeojson,
  formatMunicipalityName,
} from './cities';

export interface PolygonGeometry {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface MultiPolygonGeometry {
  type: 'MultiPolygon';
  coordinates: number[][][][];
}

export type MunicipalityGeometry = PolygonGeometry | MultiPolygonGeometry;

export interface MunicipalityFeature {
  type: 'Feature';
  properties: {
    name: string;
    province: Province;
  };
  geometry: MunicipalityGeometry;
}

export interface ProvinceFeatureCollection {
  type: 'FeatureCollection';
  province: Province;
  features: MunicipalityFeature[];
}

export interface MunicipalityHit {
  name: string;
  rawName: string;
  province: Province;
  isServiceCity: boolean;
  serviceCityId?: string;
}

type ProvinceModule = { default?: unknown };

const loaders: Readonly<Record<Province, () => Promise<ProvinceModule>>> = {
  Batangas: () => import('./geo/batangas.json'),
  Cavite: () => import('./geo/cavite.json'),
  Laguna: () => import('./geo/laguna.json'),
  Quezon: () => import('./geo/quezon.json'),
  Rizal: () => import('./geo/rizal.json'),
};

const cache = new Map<Province, ProvinceFeatureCollection>();

export async function loadProvince(
  province: Province,
): Promise<ProvinceFeatureCollection> {
  const cached = cache.get(province);
  if (cached) return cached;
  const mod = await loaders[province]();
  const raw = (mod.default ?? mod) as { features?: unknown };
  const features = Array.isArray(raw.features)
    ? (raw.features as MunicipalityFeature[])
    : [];
  const collection: ProvinceFeatureCollection = {
    type: 'FeatureCollection',
    province,
    features,
  };
  cache.set(province, collection);
  return collection;
}

export async function loadAllProvinces(): Promise<ProvinceFeatureCollection[]> {
  return Promise.all(PROVINCES.map((province) => loadProvince(province)));
}

function pointInRing(
  x: number,
  y: number,
  ring: readonly (readonly number[])[],
): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i];
    const b = ring[j];
    if (!a || !b) continue;
    const xi = a[0] ?? 0;
    const yi = a[1] ?? 0;
    const xj = b[0] ?? 0;
    const yj = b[1] ?? 0;
    const intersects =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointInRings(
  latitude: number,
  longitude: number,
  rings: readonly number[][][],
): boolean {
  const outer = rings[0];
  if (!outer || !pointInRing(longitude, latitude, outer)) return false;
  for (let index = 1; index < rings.length; index += 1) {
    const hole = rings[index];
    if (hole && pointInRing(longitude, latitude, hole)) return false;
  }
  return true;
}

/** Ray-casting point-in-polygon check for a Polygon or MultiPolygon. */
export function pointInPolygon(
  latitude: number,
  longitude: number,
  geometry: MunicipalityGeometry,
): boolean {
  if (geometry.type === 'Polygon') {
    return pointInRings(latitude, longitude, geometry.coordinates);
  }
  for (const polygon of geometry.coordinates) {
    if (pointInRings(latitude, longitude, polygon)) return true;
  }
  return false;
}

function hitForFeature(feature: MunicipalityFeature): MunicipalityHit {
  const province = feature.properties.province;
  const rawName = feature.properties.name;
  const serviceCity = findServiceCityByGeojson(province, rawName);
  const hit: MunicipalityHit = {
    name: serviceCity?.name ?? formatMunicipalityName(province, rawName),
    rawName,
    province,
    isServiceCity: Boolean(serviceCity),
  };
  if (serviceCity) hit.serviceCityId = serviceCity.id;
  return hit;
}

/** Looks up the municipality containing a point within loaded collections. */
export function findMunicipalityIn(
  collections: readonly ProvinceFeatureCollection[],
  latitude: number,
  longitude: number,
): MunicipalityHit | null {
  for (const collection of collections) {
    for (const feature of collection.features) {
      if (pointInPolygon(latitude, longitude, feature.geometry)) {
        return hitForFeature(feature);
      }
    }
  }
  return null;
}

/**
 * Resolves the municipality at a point after `loadProvince`/`loadAllProvinces`
 * has populated the cache. Returns null for points outside the five provinces.
 */
export function findMunicipalityAt(
  latitude: number,
  longitude: number,
): MunicipalityHit | null {
  const collections: ProvinceFeatureCollection[] = [];
  for (const province of PROVINCES) {
    const collection = cache.get(province);
    if (collection) collections.push(collection);
  }
  return findMunicipalityIn(collections, latitude, longitude);
}
