import { TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

export const OSM_TILE_URL =
  'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * Optional OpenStreetMap tile layer shared by all Leaflet maps. Tiles are
 * purely decorative: polygon vectors, markers, and overlays come from bundled
 * data, and tile errors are swallowed so offline use never shows an error.
 */
export function SilentOsmTiles() {
  return (
    <TileLayer
      url={OSM_TILE_URL}
      attribution={OSM_ATTRIBUTION}
      maxZoom={19}
      eventHandlers={{ tileerror: () => undefined }}
    />
  );
}
