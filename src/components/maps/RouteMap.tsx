import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Polyline, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  municipalitySlug,
} from '../../data/cities';
import {
  loadAllProvinces,
  type MunicipalityGeometry,
  type ProvinceFeatureCollection,
} from '../../data/geo';
import { STORE_LOCATION } from '../../data/route';
import { formatPeso } from '../../data/shop';
import type { RoutePlan, RouteStop } from '../../types/entities';
import { formatSnapNotice } from '../../data/osrm';
import { SilentOsmTiles } from './tiles';

type LatLngTuple = [number, number];

interface RouteMapProps {
  stops: readonly RouteStop[];
  plan: RoutePlan | null;
  onMarkDelivered: (orderId: string) => void;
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

function ContextPolygons({
  collections,
}: {
  collections: readonly ProvinceFeatureCollection[];
}) {
  const map = useMap();

  useEffect(() => {
    const layers: L.Polygon[] = [];
    for (const collection of collections) {
      for (const feature of collection.features) {
        const slug = municipalitySlug(
          collection.province,
          feature.properties.name,
        );
        const polygon = L.polygon(toLatLngs(feature.geometry), {
          interactive: false,
          color: '#ffffff',
          weight: 1,
          opacity: 0.9,
          fillColor: '#d7e6e2',
          fillOpacity: 0.72,
        });
        polygon.addTo(map);
        polygon
          .getElement()
          ?.setAttribute('data-testid', `route-city-polygon-${slug}`);
        layers.push(polygon);
      }
    }
    return () => {
      for (const layer of layers) map.removeLayer(layer);
    };
  }, [map, collections]);

  return null;
}

function FitRouteBounds({ points }: { points: readonly LatLngTuple[] }) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) return;
    map.invalidateSize();
    map.fitBounds(L.latLngBounds([...points]), {
      padding: [36, 36],
      animate: false,
      maxZoom: 11,
    });
  }, [map, points]);

  return null;
}

function RoutePolyline({ positions }: { positions: LatLngTuple[] }) {
  const polylineRef = useRef<L.Polyline | null>(null);

  useEffect(() => {
    polylineRef.current
      ?.getElement()
      ?.setAttribute('data-testid', 'route-polyline');
  }, [positions]);

  if (positions.length < 2) return null;

  return (
    <Polyline
      ref={polylineRef}
      positions={positions}
      pathOptions={{ color: '#056174', weight: 4, opacity: 0.9 }}
      eventHandlers={{
        add: (event) => {
          (event.target as L.Polyline)
            .getElement()
            ?.setAttribute('data-testid', 'route-polyline');
        },
      }}
    />
  );
}

function MapReady({
  readyKey,
  onReady,
}: {
  readyKey: string;
  onReady: () => void;
}) {
  useEffect(() => {
    onReady();
  }, [onReady, readyKey]);
  return null;
}

function createStoreIcon(): L.DivIcon {
  const badge = document.createElement('div');
  badge.className = 'route-store-badge';
  badge.setAttribute('data-testid', 'route-store-marker');
  const icon = document.createElement('i');
  icon.className = 'bi bi-shop';
  icon.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.textContent = 'Store';
  badge.append(icon, label);
  return L.divIcon({
    className: 'route-marker-icon route-store-icon',
    html: badge,
    iconSize: [82, 34],
    iconAnchor: [41, 34],
    popupAnchor: [0, -30],
  });
}

function createStopIcon(orderId: string, stopNumber: number): L.DivIcon {
  const badge = document.createElement('div');
  badge.className = 'route-marker-badge';
  badge.setAttribute('data-testid', `route-marker-${orderId}`);
  badge.setAttribute('data-stop-number', String(stopNumber));
  badge.textContent = String(stopNumber);
  return L.divIcon({
    className: 'route-marker-icon route-stop-icon',
    html: badge,
    iconSize: [34, 42],
    iconAnchor: [17, 40],
    popupAnchor: [0, -36],
  });
}

function StopMarker({
  stop,
  stopNumber,
  totalStops,
  icon,
  snapDistance,
  onMarkDelivered,
}: {
  stop: RouteStop;
  stopNumber: number;
  totalStops: number;
  icon: L.DivIcon;
  snapDistance?: number;
  onMarkDelivered: (orderId: string) => void;
}) {
  const markerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    const marker = markerRef.current;
    const element = marker?.getElement();
    if (!marker || !element) return;
    element.setAttribute('aria-label', `Stop ${stopNumber}: order ${stop.orderId}`);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        marker.openPopup();
        window.requestAnimationFrame(() => {
          marker
            .getPopup()
            ?.getElement()
            ?.querySelector<HTMLElement>('button, a, [tabindex]')
            ?.focus();
        });
      } else if (event.key === 'Escape') {
        marker.closePopup();
      }
    };
    element.addEventListener('keydown', handleKeyDown);
    return () => element.removeEventListener('keydown', handleKeyDown);
  }, [stop.orderId, stopNumber]);

  return (
    <Marker
      ref={markerRef}
      position={[stop.latitude, stop.longitude]}
      icon={icon}
      zIndexOffset={500 + stopNumber}
    >
      <Popup autoPan autoPanPadding={[24, 24]}>
        <div className="route-popup" data-testid="route-popup">
          <span className="route-popup-eyebrow">
            Stop {stopNumber} of {totalStops}
          </span>
          <h3 className="route-popup-title" data-testid="route-popup-order">
            {stop.orderId}
          </h3>
          <dl className="route-popup-details">
            <div>
              <dt>Customer</dt>
              <dd data-testid="route-popup-customer">{stop.customerName}</dd>
            </div>
            <div>
              <dt>Address</dt>
              <dd data-testid="route-popup-address">{stop.address}</dd>
            </div>
            <div>
              <dt>City</dt>
              <dd data-testid="route-popup-city">
                {stop.city}, {stop.province}
              </dd>
            </div>
            <div>
              <dt>Order total</dt>
              <dd data-testid="route-popup-total">{formatPeso(stop.total)}</dd>
            </div>
            {snapDistance !== undefined && formatSnapNotice(snapDistance) ? (
              <div>
                <dt>Road snap</dt>
                <dd data-testid="route-popup-snap">
                  {formatSnapNotice(snapDistance)}
                </dd>
              </div>
            ) : null}
          </dl>
          <button
            type="button"
            className="route-popup-deliver"
            data-testid={`route-mark-delivered-${stop.orderId}`}
            onClick={() => onMarkDelivered(stop.orderId)}
          >
            <i className="bi bi-check-circle" aria-hidden="true" /> Mark Delivered
          </button>
        </div>
      </Popup>
    </Marker>
  );
}

/**
 * Lazy Leaflet route map: bundled Region IV-A context polygons, the DKAT
 * Store marker, numbered visit-order stop markers with delivery popups, and
 * a straight polyline connecting store -> stops -> store.
 */
export default function RouteMap({
  stops,
  plan,
  onMarkDelivered,
}: RouteMapProps) {
  const [collections, setCollections] =
    useState<ProvinceFeatureCollection[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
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

  const handleReady = useCallback(() => {
    setReady(true);
  }, []);

  const storeIcon = useMemo(() => createStoreIcon(), []);

  const markers = useMemo(() => {
    if (!plan) return [];
    return plan.visitOrder.map((stop, index) => ({
      stop,
      stopNumber: index + 1,
      icon: createStopIcon(stop.orderId, index + 1),
    }));
  }, [plan]);

  const fitPoints = useMemo<LatLngTuple[]>(() => {
    const points: LatLngTuple[] = [
      [STORE_LOCATION.latitude, STORE_LOCATION.longitude],
    ];
    const source =
      plan && plan.visitOrder.length > 0 ? plan.visitOrder : stops;
    for (const stop of source) {
      points.push([stop.latitude, stop.longitude]);
    }
    return points;
  }, [plan, stops]);

  const polylinePositions = useMemo<LatLngTuple[]>(() => {
    if (!plan || plan.visitOrder.length === 0) return [];
    if (plan.geometry.length >= 2) {
      return plan.geometry.map((point) => [point.latitude, point.longitude]);
    }
    const positions: LatLngTuple[] = [
      [STORE_LOCATION.latitude, STORE_LOCATION.longitude],
    ];
    for (const stop of plan.visitOrder) {
      positions.push([stop.latitude, stop.longitude]);
    }
    positions.push([STORE_LOCATION.latitude, STORE_LOCATION.longitude]);
    return positions;
  }, [plan]);

  const readyKey = plan
    ? plan.visitOrder.map((stop) => stop.orderId).join(',')
    : 'none';

  return (
    <div
      className="route-map-frame"
      data-testid="route-map"
      data-route-ready={ready ? 'true' : 'false'}
    >
      {loadError ? (
        <p className="map-message" role="alert">
          {loadError}
        </p>
      ) : collections === null ? (
        <p className="map-message" role="status">
          Loading map…
        </p>
      ) : (
        <MapContainer
          className="leaflet-map route-map-canvas"
          center={[STORE_LOCATION.latitude, STORE_LOCATION.longitude]}
          zoom={9}
          minZoom={7}
          maxZoom={17}
          scrollWheelZoom
          attributionControl
        >
          <SilentOsmTiles />
          <ContextPolygons collections={collections} />
          <FitRouteBounds points={fitPoints} />

          <Marker
            position={[STORE_LOCATION.latitude, STORE_LOCATION.longitude]}
            icon={storeIcon}
            zIndexOffset={1000}
          >
            <Popup>
              <div className="route-store-popup">
                <strong>DKAT Store</strong>
                <span>Routes start and end here.</span>
              </div>
            </Popup>
          </Marker>

          {markers.map(({ stop, stopNumber, icon }) => (
            <StopMarker
              key={stop.orderId}
              stop={stop}
              stopNumber={stopNumber}
              totalStops={markers.length}
              icon={icon}
              snapDistance={plan?.snapDistances[stop.orderId]}
              onMarkDelivered={onMarkDelivered}
            />
          ))}

          <RoutePolyline positions={polylinePositions} />
          <MapReady readyKey={readyKey} onReady={handleReady} />
        </MapContainer>
      )}
    </div>
  );
}
