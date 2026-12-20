import { useCallback, useEffect, useMemo, useState } from 'react';
import { MapContainer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getCityRevenueStats } from '../../data/analytics';
import {
  formatMunicipalityName,
  municipalitySlug,
  PROVINCES,
} from '../../data/cities';
import {
  loadAllProvinces,
  type MunicipalityGeometry,
  type ProvinceFeatureCollection,
} from '../../data/geo';
import { formatPeso } from '../../data/shop';
import type { CityRevenueMap, Province } from '../../types/entities';
import { SilentOsmTiles } from './tiles';

type LatLngTuple = [number, number];

interface SelectedCity {
  name: string;
  province: Province;
}

interface ProvinceChoroplethMapProps {
  cityRevenue: CityRevenueMap;
}

const NEUTRAL_FILL = '#e5e7eb';
const LOW_FILL = { r: 191, g: 227, b: 220 };
const HIGH_FILL = { r: 5, g: 97, b: 116 };

function hexChannel(value: number): string {
  return Math.round(value).toString(16).padStart(2, '0');
}

function revenueFill(revenue: number, maxRevenue: number): string {
  if (maxRevenue <= 0 || revenue <= 0) return NEUTRAL_FILL;
  const ratio = Math.sqrt(Math.min(1, revenue / maxRevenue));
  const r = LOW_FILL.r + (HIGH_FILL.r - LOW_FILL.r) * ratio;
  const g = LOW_FILL.g + (HIGH_FILL.g - LOW_FILL.g) * ratio;
  const b = LOW_FILL.b + (HIGH_FILL.b - LOW_FILL.b) * ratio;
  return `#${hexChannel(r)}${hexChannel(g)}${hexChannel(b)}`;
}

function toLatLngs(
  geometry: MunicipalityGeometry,
): LatLngTuple[][] | LatLngTuple[][][] {
  const ringToLatLngs = (ring: number[][]): LatLngTuple[] =>
    ring.map(([longitude, latitude]) => [latitude ?? 0, longitude ?? 0]);

  if (geometry.type === 'Polygon') {
    return geometry.coordinates.map(ringToLatLngs);
  }
  return geometry.coordinates.map((polygon) =>
    polygon.map(ringToLatLngs),
  );
}

interface ChoroplethLayersProps {
  collections: ProvinceFeatureCollection[];
  cityRevenue: CityRevenueMap;
  onSelect: (city: SelectedCity) => void;
  onReady: () => void;
}

function ChoroplethLayers({
  collections,
  cityRevenue,
  onSelect,
  onReady,
}: ChoroplethLayersProps) {
  const map = useMap();

  useEffect(() => {
    let maxRevenue = 0;
    for (const collection of collections) {
      for (const feature of collection.features) {
        const name = formatMunicipalityName(
          collection.province,
          feature.properties.name,
        );
        const stats = getCityRevenueStats(
          cityRevenue,
          collection.province,
          name,
        );
        if (stats.revenue > maxRevenue) maxRevenue = stats.revenue;
      }
    }

    const layers: L.Polygon[] = [];
    const bounds = L.latLngBounds([]);

    for (const collection of collections) {
      const province = collection.province;
      for (const feature of collection.features) {
        const name = formatMunicipalityName(province, feature.properties.name);
        const stats = getCityRevenueStats(cityRevenue, province, name);
        const slug = municipalitySlug(province, feature.properties.name);
        const baseStyle: L.PathOptions = {
          color: '#ffffff',
          weight: 1,
          opacity: 0.95,
          fillColor: revenueFill(stats.revenue, maxRevenue),
          fillOpacity: 0.86,
        };

        const polygon = L.polygon(toLatLngs(feature.geometry), {
          ...baseStyle,
          bubblingMouseEvents: false,
        });
        polygon.on('click', () => onSelect({ name, province }));
        polygon.on('mouseover', () => {
          polygon.setStyle({
            color: '#023a4a',
            weight: 2.5,
            fillOpacity: 0.96,
          });
          polygon.bringToFront();
        });
        polygon.on('mouseout', () => {
          polygon.setStyle(baseStyle);
        });
        polygon.addTo(map);

        const element = polygon.getElement();
        if (element) {
          element.setAttribute('data-testid', `city-polygon-${slug}`);
        }
        bounds.extend(polygon.getBounds());
        layers.push(polygon);
      }
    }

    if (bounds.isValid()) {
      map.invalidateSize();
      map.fitBounds(bounds, { padding: [18, 18], animate: false });
    }
    onReady();

    return () => {
      for (const layer of layers) {
        map.removeLayer(layer);
      }
    };
  }, [map, collections, cityRevenue, onSelect, onReady]);

  return null;
}

/**
 * Lazy Leaflet revenue choropleth over the 228 bundled Region IV-A
 * municipality polygons. Colours come from non-Declined city revenue, with
 * neutral fill for municipalities with no revenue; clicking a polygon opens a
 * compact popup with city, province, orders, revenue, and top product.
 */
export default function ProvinceChoroplethMap({
  cityRevenue,
}: ProvinceChoroplethMapProps) {
  const [collections, setCollections] =
    useState<ProvinceFeatureCollection[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<SelectedCity | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadAllProvinces()
      .then((loaded) => {
        if (!cancelled) setCollections(loaded);
      })
      .catch(() => {
        if (!cancelled) setLoadError('Map data could not be loaded.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelect = useCallback((city: SelectedCity) => {
    setSelected(city);
  }, []);
  const handleReady = useCallback(() => {
    setReady(true);
  }, []);

  const selectedStats = useMemo(() => {
    if (!selected) return null;
    return getCityRevenueStats(
      cityRevenue,
      selected.province,
      selected.name,
    );
  }, [cityRevenue, selected]);

  return (
    <section
      className="dashboard-panel revenue-map-panel"
      data-testid="revenue-map"
      aria-labelledby="revenue-map-heading"
    >
      <header className="panel-heading revenue-map-heading-row">
        <div>
          <span className="dashboard-eyebrow">Region IV-A · Calabarzon</span>
          <h2 id="revenue-map-heading">Revenue map</h2>
        </div>
        <ul
          className="revenue-map-legend"
          data-testid="revenue-map-legend"
          aria-label="Revenue map legend"
        >
          {PROVINCES.map((province) => (
            <li key={province}>
              <span
                className="legend-swatch"
                style={{ backgroundColor: '#056174' }}
                aria-hidden="true"
              />
              {province}
            </li>
          ))}
          <li>
            <span
              className="legend-swatch legend-swatch-neutral"
              style={{ backgroundColor: NEUTRAL_FILL }}
              aria-hidden="true"
            />
            No revenue
          </li>
        </ul>
      </header>

      <div
        className="revenue-map-frame"
        data-testid="revenue-map-canvas"
        data-map-ready={ready ? 'true' : 'false'}
      >
        {loadError ? (
          <p className="map-message" role="alert">
            {loadError}
          </p>
        ) : collections === null ? (
          <p className="map-message">Loading map…</p>
        ) : (
          <>
            <MapContainer
              className="leaflet-map"
              center={[14.1, 121.3]}
              zoom={8}
              minZoom={6}
              maxZoom={17}
              scrollWheelZoom
              attributionControl
            >
              <SilentOsmTiles />
              <ChoroplethLayers
                collections={collections}
                cityRevenue={cityRevenue}
                onSelect={handleSelect}
                onReady={handleReady}
              />
            </MapContainer>

            {selected && selectedStats ? (
              <div
                className="city-popup"
                data-testid="city-popup"
                role="dialog"
                aria-label={`${selected.name} revenue details`}
              >
                <button
                  type="button"
                  className="city-popup-close"
                  onClick={() => setSelected(null)}
                  aria-label="Close city details"
                >
                  <i className="bi bi-x-lg" aria-hidden="true" />
                </button>
                <span className="city-popup-eyebrow">City details</span>
                <h3 data-testid="city-popup-name">{selected.name}</h3>
                <p className="city-popup-province" data-testid="city-popup-province">
                  {selected.province}
                </p>
                <dl className="city-popup-stats">
                  <div>
                    <dt>Orders</dt>
                    <dd data-testid="city-popup-orders">
                      {selectedStats.orders === 1
                        ? '1 order'
                        : `${selectedStats.orders} orders`}
                    </dd>
                  </div>
                  <div>
                    <dt>Revenue</dt>
                    <dd data-testid="city-popup-revenue">
                      {formatPeso(selectedStats.revenue)}
                    </dd>
                  </div>
                  <div>
                    <dt>Top product</dt>
                    <dd data-testid="city-popup-top-product">
                      {selectedStats.topProduct ?? '—'}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
