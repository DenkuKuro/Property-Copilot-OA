import { useEffect } from "react";
import type { Property } from "@/lib/types";
import { MapContainer, TileLayer, Marker, Popup, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

delete (L.Icon.Default.prototype as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

type MapPanelProps = {
  properties: Property[];
  activeId?: string | null;
  onSelect?: (id: string) => void;
  onViewportChange?: (bounds: L.LatLngBounds, zoom: number) => void;
};

function ViewportWatcher({ onViewportChange }: { onViewportChange?: MapPanelProps["onViewportChange"] }) {
  const map = useMapEvents({
    moveend: () => onViewportChange?.(map.getBounds(), map.getZoom()),
    zoomend: () => onViewportChange?.(map.getBounds(), map.getZoom()),
  });
  useEffect(() => {
    onViewportChange?.(map.getBounds(), map.getZoom());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

/**
 * PLACEHOLDER — this is where the map goes, and it is the core of the OA.
 *
 * Replace this component with a real, performant map (Google Maps, Mapbox, or
 * OpenStreetMap/Leaflet — your call, justify it in REPORT.md) that:
 *   - renders a marker for every property at its lat/lng,
 *   - stays smooth with all markers visible (clustering or viewport rendering),
 *   - selects a listing when its marker is clicked, and stays in sync with the
 *     list (the `activeId` / `onSelect` props are wired for you), and
 *   - ideally drives a server-side viewport query as the map pans/zooms.
 *
 * The props you need are already threaded through from the browse page.
 */
export function MapPanel({ properties, activeId, onViewportChange }: MapPanelProps) {
  return (
    <div className="flex h-full min-h-[300px] w-full flex-col gap-2 rounded-lg border border-dashed border-gray-300 bg-gray-50 p-6 text-center">
      <div className="min-h-[300px] flex-1 overflow-hidden rounded-lg">
        <MapContainer center={[49.2827, -123.1207]} zoom={13} style={{ height: '100%', width: '100%' }}>
          <ViewportWatcher onViewportChange={onViewportChange} />
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="&copy; OpenStreetMap contributors"
          />
          {properties.map((property) => (
              <Marker key={property.id} position={[property.lat, property.lng]}>
                <Popup>{property.title}</Popup>
              </Marker>
          ))}
        </MapContainer>
      </div>
      <p className="text-sm text-gray-500">
        {properties.length} listing{properties.length === 1 ? "" : "s"} to plot
        {activeId ? ` · selected ${activeId}` : ""}
      </p>
      <p className="text-xs text-gray-400">
        Render markers from each property&apos;s lat/lng. See components/MapPanel.tsx.
      </p>
    </div>
  );
}
