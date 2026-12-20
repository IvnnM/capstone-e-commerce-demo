import { beforeAll, describe, expect, it } from 'vitest';
import {
  CITY_BY_ID,
  PROVINCES,
  SERVICE_CITIES,
  citiesByProvince,
  findServiceCityByGeojson,
  findServiceCityByName,
  formatMunicipalityName,
  getServiceCity,
  municipalitySlug,
} from '../../src/data/cities';
import {
  findMunicipalityAt,
  loadAllProvinces,
  loadProvince,
  pointInPolygon,
  type MunicipalityFeature,
  type ProvinceFeatureCollection,
} from '../../src/data/geo';
import type { Province } from '../../src/types/entities';

describe('service city reference data', () => {
  it('defines five provinces and 20 service cities (4 each)', () => {
    expect(PROVINCES).toEqual(['Batangas', 'Cavite', 'Laguna', 'Quezon', 'Rizal']);
    expect(SERVICE_CITIES).toHaveLength(20);
    expect(new Set(SERVICE_CITIES.map((city) => city.id)).size).toBe(20);
    for (const province of PROVINCES) {
      const cities = SERVICE_CITIES.filter((city) => city.province === province);
      expect(cities).toHaveLength(4);
      expect(citiesByProvince().find((group) => group.province === province)?.cities).toEqual(
        cities,
      );
    }
    expect(getServiceCity('calamba-city')?.name).toBe('Calamba City');
    expect(CITY_BY_ID.get('dasmarinas-city')?.name).toBe('Dasmariñas City');
    expect(getServiceCity('missing')).toBeUndefined();
  });

  it('maps CAPSTONE GeoJSON municipality aliases to service cities', () => {
    expect(findServiceCityByGeojson('Cavite', 'CITY OF DASMARIAS')?.id).toBe(
      'dasmarinas-city',
    );
    expect(findServiceCityByGeojson('Laguna', 'CITY OF BIAN')?.id).toBe('binan-city');
    expect(findServiceCityByGeojson('Batangas', 'CITY OF TANAUAN')?.id).toBe(
      'tanauan-city',
    );
    expect(findServiceCityByGeojson('Quezon', 'CITY OF TAYABAS')?.id).toBe(
      'tayabas-city',
    );
    expect(findServiceCityByGeojson('Rizal', 'CITY OF ANTIPOLO')?.id).toBe(
      'antipolo-city',
    );
    expect(findServiceCityByGeojson('Cavite', 'IMUS CITY')?.id).toBe('imus-city');
    expect(findServiceCityByGeojson('Batangas', 'BAUAN')).toBeUndefined();
    expect(findServiceCityByName('Laguna', 'calamba city')?.id).toBe('calamba-city');
  });

  it('formats non-service municipality names and slugs', () => {
    expect(formatMunicipalityName('Batangas', 'BAUAN')).toBe('Bauan');
    expect(formatMunicipalityName('Laguna', 'LOS BAOS')).toBe('Los Baños');
    expect(formatMunicipalityName('Cavite', 'CITY OF DASMARIAS')).toBe(
      'Dasmariñas City',
    );
    expect(municipalitySlug('Cavite', 'CITY OF DASMARIAS')).toBe('dasmarinas-city');
    expect(municipalitySlug('Batangas', 'BAUAN')).toBe('bauan');
  });
});

describe('bundled geography', () => {
  let collections: ProvinceFeatureCollection[];

  beforeAll(async () => {
    collections = await loadAllProvinces();
  });

  it('bundles all 228 municipality features across the five provinces', () => {
    expect(collections.map((collection) => collection.province)).toEqual(PROVINCES);
    expect(collections.map((collection) => collection.features.length)).toEqual([
      47, 28, 33, 97, 23,
    ]);
    expect(collections.reduce((sum, collection) => sum + collection.features.length, 0)).toBe(
      228,
    );
    for (const collection of collections) {
      for (const feature of collection.features) {
        expect(Object.keys(feature.properties).sort()).toEqual(['name', 'province']);
        expect(feature.properties.province).toBe(collection.province);
        expect(['Polygon', 'MultiPolygon']).toContain(feature.geometry.type);
      }
    }
  });

  it('loads a single province and caches it', async () => {
    const first = await loadProvince('Rizal');
    const second = await loadProvince('Rizal');
    expect(first).toBe(second);
    expect(first.province).toBe('Rizal');
    expect(first.features).toHaveLength(23);
  });

  it('keeps every service city center inside its own polygon and resolves it as a service city', () => {
    for (const city of SERVICE_CITIES) {
      const collection = collections.find((entry) => entry.province === city.province);
      const features = collection?.features.filter(
        (entry) => entry.properties.name === city.geojsonName,
      );
      expect(features?.length, `missing polygon for ${city.name}`).toBeGreaterThan(0);
      expect(
        features!.some((feature) =>
          pointInPolygon(city.latitude, city.longitude, feature.geometry),
        ),
      ).toBe(true);

      const hit = findMunicipalityAt(city.latitude, city.longitude);
      expect(hit).toEqual({
        name: city.name,
        rawName: city.geojsonName,
        province: city.province,
        isServiceCity: true,
        serviceCityId: city.id,
      });
    }
  });

  it('resolves non-service municipalities and points outside the region', () => {
    const bauan = findMunicipalityAt(13.76534, 120.92912);
    expect(bauan).toMatchObject({
      name: 'Bauan',
      rawName: 'BAUAN',
      province: 'Batangas',
      isServiceCity: false,
    });
    expect(bauan?.serviceCityId).toBeUndefined();

    // Manila is in Metro Manila, outside the bundled Region IV-A polygons.
    expect(findMunicipalityAt(14.5995, 120.9842)).toBeNull();
    // East of Quezon province (Philippine Sea).
    expect(findMunicipalityAt(15.5, 123.5)).toBeNull();
  });

  it('handles point-in-polygon on simple and multipolygon features', () => {
    const calamba = collections
      .find((entry) => entry.province === 'Laguna')
      ?.features.find((feature: MunicipalityFeature) => feature.properties.name === 'CITY OF CALAMBA');
    expect(calamba).toBeDefined();
    expect(pointInPolygon(14.18404, 121.12312, calamba!.geometry)).toBe(true);
    expect(pointInPolygon(14.5, 121.5, calamba!.geometry)).toBe(false);

    const square: MunicipalityFeature['geometry'] = {
      type: 'Polygon',
      coordinates: [
        [
          [120, 14],
          [121, 14],
          [121, 15],
          [120, 15],
          [120, 14],
        ],
        [
          [120.4, 14.4],
          [120.6, 14.4],
          [120.6, 14.6],
          [120.4, 14.6],
          [120.4, 14.4],
        ],
      ],
    };
    expect(pointInPolygon(14.5, 120.2, square)).toBe(true);
    expect(pointInPolygon(14.5, 120.5, square)).toBe(false);
    expect(pointInPolygon(16, 120.5, square)).toBe(false);
  });

  it('covers all provinces when finding municipalities', () => {
    for (const province of PROVINCES as readonly Province[]) {
      const collection = collections.find((entry) => entry.province === province);
      const city = SERVICE_CITIES.find((candidate) => candidate.province === province);
      expect(collection?.features.length).toBeGreaterThan(0);
      expect(findMunicipalityAt(city!.latitude, city!.longitude)?.province).toBe(province);
    }
  });
});
