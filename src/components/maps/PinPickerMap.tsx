import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { municipalitySlug } from '../../data/cities';
import {
  findMunicipalityAt,
  loadAllProvinces,
  type MunicipalityGeometry,
  type MunicipalityHit,
  type ProvinceFeatureCollection,
} from '../../data/geo';
import type { ServiceCity } from '../../types/entities';
import { SilentOsmTiles } from './tiles';

type LatLngTuple = [number, number];

export interface PinPoint {
  latitude: number;
  longitude: number;
}

interface PinPickerMapProps {
  selectedCity: ServiceCity | null;
  /** Incremented whenever the dropdown picks a city so the view recenters. */
  centerToken: number;
  pin: PinPoint | null;
  onPinChange: (latitude: number, longitude: number) => void;
  onCityResolved: (hit: MunicipalityHit | null) => void;
}

const CITY_ZOOM = 11;
const INITIAL_CENTER: LatLngTuple = [14.1, 121.2];
const INITIAL_ZOOM = 8;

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

function extendBounds(bounds: L.LatLngBounds, geometry: MunicipalityGeometry): void {
  const extendRing = (ring: number[][]): void => {
    for (const point of ring) {
      const longitude = point[0];
      const latitude = point[1];
      if (typeof latitude === 'number' && typeof longitude === 'number') {
        bounds.extend([latitude, longitude]);
      }
    }
  };
  if (geometry.type === 'Polygon') {
    for (const ring of geometry.coordinates) extendRing(ring);
  } else {
    for (const polygon of geometry.coordinates) {
      for (const ring of polygon) extendRing(ring);
    }
  }
}

interface ContextPolygonsProps {
  collections: readonly ProvinceFeatureCollection[];
  highlightedCityId: string | null;
}

function ContextPolygons({
  collections,
  highlightedCityId,
}: ContextPolygonsProps) {
  const map = useMap();

  useEffect(() => {
    const layers: L.Polygon[] = [];
    for (const collection of collections) {
      for (const feature of collection.features) {
        const slug = municipalitySlug(
          collection.province,
          feature.properties.name,
        );
        const highlighted = slug === highlightedCityId;
        const polygon = L.polygon(toLatLngs(feature.geometry), {
          interactive: false,
          color: highlighted ? '#17e6e6' : '#ffffff',
          weight: highlighted ? 2.5 : 1,
          opacity: 0.95,
          fillColor: highlighted ? '#17e6e6' : '#d7e6e2',
          fillOpacity: highlighted ? 0.58 : 0.52,
        });
        polygon.addTo(map);
        const element = polygon.getElement();
        element?.setAttribute('data-testid', `pin-city-polygon-${slug}`);
        if (highlighted) element?.setAttribute('data-selected', 'true');
        layers.push(polygon);
      }
    }
    return () => {
      for (const layer of layers) map.removeLayer(layer);
    };
  }, [map, collections, highlightedCityId]);

  return null;
}

interface MapViewProps {
  collections: readonly ProvinceFeatureCollection[];
  selectedCity: ServiceCity | null;
  centerToken: number;
}

function MapView({ collections, selectedCity, centerToken }: MapViewProps) {
  const map = useMap();
  const fittedRef = useRef(false);

  useEffect(() => {
    map.invalidateSize();
    if (selectedCity) {
      map.setView(
        [selectedCity.latitude, selectedCity.longitude],
        CITY_ZOOM,
        { animate: false },
      );
      fittedRef.current = true;
      return;
    }
    if (fittedRef.current) return;
    const bounds = L.latLngBounds([]);
    for (const collection of collections) {
      for (const feature of collection.features) {
        extendBounds(bounds, feature.geometry);
      }
    }
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [18, 18], animate: false });
    }
    fittedRef.current = true;
    // Recenter only when the dropdown requests it (centerToken changes) or on
    // mount; map-driven city syncs keep the current viewport steady.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, collections, centerToken]);

  return null;
}

interface ViewState {
  centerLat: number;
  centerLng: number;
  zoom: number;
}

interface MapObserverProps {
  onViewChange: (view: ViewState) => void;
  onReady: () => void;
}

function MapObserver({ onViewChange, onReady }: MapObserverProps) {
  const map = useMap();

  useEffect(() => {
    const notify = (): void => {
      const center = map.getCenter();
      onViewChange({
        centerLat: center.lat,
        centerLng: center.lng,
        zoom: map.getZoom(),
      });
    };
    notify();
    map.on('moveend zoomend', notify);
    return () => {
      map.off('moveend zoomend', notify);
    };
  }, [map, onViewChange]);

  useEffect(() => {
    onReady();
  }, [onReady]);

  return null;
}

function MapClickHandler({
  onMapClick,
}: {
  onMapClick: (latitude: number, longitude: number) => void;
}) {
  useMapEvents({
    click: (event) => {
      onMapClick(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function createPinIcon(): L.DivIcon {
  const badge = document.createElement('div');
  badge.className = 'checkout-pin-badge';
  badge.setAttribute('data-testid', 'checkout-pin-marker');
  const icon = document.createElement('i');
  icon.className = 'bi bi-geo-alt-fill';
  icon.setAttribute('aria-hidden', 'true');
  badge.append(icon);
  return L.divIcon({
    className: 'checkout-pin-icon',
    html: badge,
    iconSize: [36, 42],
    iconAnchor: [18, 17],
  });
}

/**
 * Lazy Leaflet delivery-pin picker for checkout. Draws the bundled Region
 * IV-A municipality polygons, fits all five provinces until a city is chosen,
 * then centers on that city and drops/drags a pin. Map clicks and pin drags
 * resolve the containing municipality through bundled point-in-polygon data.
 */
export default function PinPickerMap({
  selectedCity,
  centerToken,
  pin,
  onPinChange,
  onCityResolved,
}: PinPickerMapProps) {
  const [collections, setCollections] =
    useState<ProvinceFeatureCollection[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<ViewState | null>(null);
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

  const handleViewChange = useCallback((next: ViewState) => {
    setView(next);
  }, []);
  const handleReady = useCallback(() => {
    setReady(true);
  }, []);

  const resolvePoint = useCallback(
    (latitude: number, longitude: number) => {
      const hit = findMunicipalityAt(latitude, longitude);
      onPinChange(latitude, longitude);
      onCityResolved(hit);
    },
    [onPinChange, onCityResolved],
  );

  const pinIcon = useMemo(() => createPinIcon(), []);

  return (
    <div
      className="checkout-pin-frame"
      data-testid="checkout-pin-map"
      data-pin-lat={pin ? String(pin.latitude) : ''}
      data-pin-lng={pin ? String(pin.longitude) : ''}
      data-center-lat={view ? String(view.centerLat) : ''}
      data-center-lng={view ? String(view.centerLng) : ''}
      data-zoom={view ? String(view.zoom) : ''}
      data-map-ready={ready ? 'true' : 'false'}
    >
      {loadError ? (
        <p className="checkout-pin-message" role="alert">
          {loadError}
        </p>
      ) : collections === null ? (
        <p className="checkout-pin-message" role="status">
          Loading map…
        </p>
      ) : (
        <MapContainer
          className="leaflet-map checkout-pin-canvas"
          center={INITIAL_CENTER}
          zoom={INITIAL_ZOOM}
          minZoom={7}
          maxZoom={17}
          scrollWheelZoom
          attributionControl
        >
          <SilentOsmTiles />
          <ContextPolygons
            collections={collections}
            highlightedCityId={selectedCity?.id ?? null}
          />
          <MapView
            collections={collections}
            selectedCity={selectedCity}
            centerToken={centerToken}
          />
          <MapClickHandler onMapClick={resolvePoint} />
          {pin ? (
            <Marker
              position={[pin.latitude, pin.longitude]}
              icon={pinIcon}
              draggable
              autoPan={false}
              zIndexOffset={900}
              eventHandlers={{
                dragend: (event) => {
                  const marker = event.target as L.Marker;
                  const latlng = marker.getLatLng();
                  resolvePoint(latlng.lat, latlng.lng);
                },
              }}
            />
          ) : null}
          <MapObserver onViewChange={handleViewChange} onReady={handleReady} />
        </MapContainer>
      )}
    </div>
  );
}
