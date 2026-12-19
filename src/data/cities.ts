import type { Province, ServiceCity } from '../types/entities';

export const PROVINCES: readonly Province[] = [
  'Batangas',
  'Cavite',
  'Laguna',
  'Quezon',
  'Rizal',
];

export const SERVICE_CITIES: readonly ServiceCity[] = [
  // Batangas
  {
    id: 'batangas-city',
    name: 'Batangas City',
    province: 'Batangas',
    latitude: 13.72245,
    longitude: 121.10238,
    geojsonName: 'BATANGAS CITY',
  },
  {
    id: 'lipa-city',
    name: 'Lipa City',
    province: 'Batangas',
    latitude: 13.94173,
    longitude: 121.17477,
    geojsonName: 'LIPA CITY',
  },
  {
    id: 'tanauan-city',
    name: 'Tanauan City',
    province: 'Batangas',
    latitude: 14.09315,
    longitude: 121.0986,
    geojsonName: 'CITY OF TANAUAN',
  },
  {
    id: 'nasugbu',
    name: 'Nasugbu',
    province: 'Batangas',
    latitude: 14.23618,
    longitude: 120.59127,
    geojsonName: 'NASUGBU',
  },
  // Cavite
  {
    id: 'dasmarinas-city',
    name: 'Dasmariñas City',
    province: 'Cavite',
    latitude: 14.31876,
    longitude: 120.96414,
    geojsonName: 'CITY OF DASMARIAS',
  },
  {
    id: 'imus-city',
    name: 'Imus City',
    province: 'Cavite',
    latitude: 14.39813,
    longitude: 120.9333,
    geojsonName: 'IMUS CITY',
  },
  {
    id: 'tagaytay-city',
    name: 'Tagaytay City',
    province: 'Cavite',
    latitude: 14.11712,
    longitude: 120.96544,
    geojsonName: 'TAGAYTAY CITY',
  },
  {
    id: 'kawit',
    name: 'Kawit',
    province: 'Cavite',
    latitude: 14.44357,
    longitude: 120.9049,
    geojsonName: 'KAWIT',
  },
  // Laguna
  {
    id: 'calamba-city',
    name: 'Calamba City',
    province: 'Laguna',
    latitude: 14.18404,
    longitude: 121.12312,
    geojsonName: 'CITY OF CALAMBA',
  },
  {
    id: 'santa-rosa-city',
    name: 'Santa Rosa City',
    province: 'Laguna',
    latitude: 14.27266,
    longitude: 121.09055,
    geojsonName: 'CITY OF SANTA ROSA',
  },
  {
    id: 'binan-city',
    name: 'Biñan City',
    province: 'Laguna',
    latitude: 14.3065,
    longitude: 121.06518,
    geojsonName: 'CITY OF BIAN',
  },
  {
    id: 'san-pablo-city',
    name: 'San Pablo City',
    province: 'Laguna',
    latitude: 14.04913,
    longitude: 121.32997,
    geojsonName: 'SAN PABLO CITY',
  },
  // Quezon
  {
    id: 'lucena-city',
    name: 'Lucena City',
    province: 'Quezon',
    latitude: 13.93624,
    longitude: 121.61578,
    geojsonName: 'LUCENA CITY',
  },
  {
    id: 'tayabas-city',
    name: 'Tayabas City',
    province: 'Quezon',
    latitude: 14.03322,
    longitude: 121.60125,
    geojsonName: 'CITY OF TAYABAS',
  },
  {
    id: 'lucban',
    name: 'Lucban',
    province: 'Quezon',
    latitude: 14.10578,
    longitude: 121.56502,
    geojsonName: 'LUCBAN',
  },
  {
    id: 'atimonan',
    name: 'Atimonan',
    province: 'Quezon',
    latitude: 13.98431,
    longitude: 121.88595,
    geojsonName: 'ATIMONAN',
  },
  // Rizal
  {
    id: 'antipolo-city',
    name: 'Antipolo City',
    province: 'Rizal',
    latitude: 14.64451,
    longitude: 121.23219,
    geojsonName: 'CITY OF ANTIPOLO',
  },
  {
    id: 'cainta',
    name: 'Cainta',
    province: 'Rizal',
    latitude: 14.58303,
    longitude: 121.11698,
    geojsonName: 'CAINTA',
  },
  {
    id: 'taytay',
    name: 'Taytay',
    province: 'Rizal',
    latitude: 14.55747,
    longitude: 121.13683,
    geojsonName: 'TAYTAY',
  },
  {
    id: 'tanay',
    name: 'Tanay',
    province: 'Rizal',
    latitude: 14.58642,
    longitude: 121.35561,
    geojsonName: 'TANAY',
  },
];

export const CITY_BY_ID: ReadonlyMap<string, ServiceCity> = new Map(
  SERVICE_CITIES.map((city) => [city.id, city]),
);

export function getServiceCity(id: string): ServiceCity | undefined {
  return CITY_BY_ID.get(id);
}

export function citiesByProvince(): Array<{
  province: Province;
  cities: ServiceCity[];
}> {
  return PROVINCES.map((province) => ({
    province,
    cities: SERVICE_CITIES.filter((city) => city.province === province),
  }));
}

export function findServiceCityByGeojson(
  province: Province,
  geojsonName: string,
): ServiceCity | undefined {
  const target = geojsonName.trim().toUpperCase();
  return SERVICE_CITIES.find(
    (city) => city.province === province && city.geojsonName === target,
  );
}

export function findServiceCityByName(
  province: string,
  name: string,
): ServiceCity | undefined {
  const target = name.trim().toLowerCase();
  return SERVICE_CITIES.find(
    (city) =>
      city.province.toLowerCase() === province.trim().toLowerCase() &&
      city.name.toLowerCase() === target,
  );
}

export function municipalityKey(province: string, name: string): string {
  return `${province}|${name}`;
}

const SPECIAL_DISPLAY_NAMES: Readonly<Record<string, string>> = {
  'LOS BAOS': 'Los Baños',
};

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split(/\s+/)
    .map((word) => {
      if (word.startsWith('(')) return `(${word.slice(1, 2).toUpperCase()}${word.slice(2)}`;
      return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
    })
    .join(' ');
}

/** Human-readable name for any CAPSTONE `MUNICIPALI` property value. */
export function formatMunicipalityName(
  province: Province,
  geojsonName: string,
): string {
  const serviceCity = findServiceCityByGeojson(province, geojsonName);
  if (serviceCity) return serviceCity.name;
  const normalized = geojsonName.trim().toUpperCase();
  const special = SPECIAL_DISPLAY_NAMES[normalized];
  if (special) return special;
  if (normalized.startsWith('CITY OF ')) {
    return `${titleCase(normalized.slice(8))} City`;
  }
  return titleCase(normalized);
}

export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function municipalitySlug(province: Province, geojsonName: string): string {
  const serviceCity = findServiceCityByGeojson(province, geojsonName);
  if (serviceCity) return serviceCity.id;
  return slugify(formatMunicipalityName(province, geojsonName)) || 'municipality';
}

export function provincePolygonSlug(
  province: Province,
  geojsonName: string,
): string {
  return municipalitySlug(province, geojsonName);
}
