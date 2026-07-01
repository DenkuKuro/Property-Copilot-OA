import { useEffect, useRef, type MutableRefObject } from "react";
import type { Property } from "@/lib/types";
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const CAD = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
});

/**
 * Teardrop pin rendered as an inline SVG `divIcon` so the selected marker can be
 * restyled (accent colour + larger) without depending on external marker images.
 */
function pinIcon(active: boolean): L.DivIcon {
  const color = active ? "#111827" : "#2563eb";
  const size = active ? 42 : 30;
  return L.divIcon({
    className: "",
    html: `
      <svg width="${size}" height="${size}" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 0C7 0 3 4 3 9c0 6.6 9 15 9 15s9-8.4 9-15c0-5-4-9-9-9z" fill="${color}" stroke="#ffffff" stroke-width="1.5"/>
        <circle cx="12" cy="9" r="3" fill="#ffffff"/>
      </svg>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size + 4],
  });
}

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
  }, []);
  return null;
}

/**
 * Keeps the map in sync with the selected listing: when `activeId` changes (e.g.
 * the renter clicks a card in the list), pan to that marker and open its popup so
 * the selection is visible on the map.
 */
function SelectionSync({
  activeId,
  properties,
  markerRefs,
}: {
  activeId?: string | null;
  properties: Property[];
  markerRefs: MutableRefObject<Record<string, L.Marker>>;
}) {
  const map = useMap();
  // Only react when the *selection* changes — not on every `properties` refetch.
  // Panning fires `moveend`, which refetches the list and produces a new
  // `properties` array; without this guard that would loop endlessly.
  const lastHandledId = useRef<string | null>(null);
  useEffect(() => {
    if (!activeId || activeId === lastHandledId.current) return;
    const selected = properties.find((p) => p.id === activeId);
    if (!selected) return;
    lastHandledId.current = activeId;
    const point: [number, number] = [selected.lat, selected.lng];
    // Don't move the map if the marker is already visible (e.g. clicking a
    // marker that's on screen) — only recenter when selecting something off-view.
    if (!map.getBounds().contains(point)) {
      map.panTo(point);
    }
    markerRefs.current[activeId]?.openPopup();
  }, [activeId, properties, map, markerRefs]);
  return null;
}

/**
 * OpenStreetMap/Leaflet map for the browse page. Renders a marker per listing,
 * drives the server-side viewport query as the map moves (`onViewportChange`),
 * and stays in two-way sync with the list: clicking a marker selects its listing
 * (`onSelect`), and the currently selected listing (`activeId`) is highlighted
 * and surfaced on the map.
 */
export function MapPanel({ properties, activeId, onSelect, onViewportChange }: MapPanelProps) {
  const markerRefs = useRef<Record<string, L.Marker>>({});

  return (
    <div className="flex h-full min-h-[300px] w-full flex-col gap-2">
      <div className="min-h-[300px] flex-1 overflow-hidden rounded-lg border border-gray-200">
        <MapContainer center={[49.2827, -123.1207]} zoom={13} style={{ height: '100%', width: '100%' }}>
          <ViewportWatcher onViewportChange={onViewportChange} />
          <SelectionSync activeId={activeId} properties={properties} markerRefs={markerRefs} />
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="&copy; OpenStreetMap contributors"
          />
          {properties.map((property) => (
            <Marker
              key={property.id}
              position={[property.lat, property.lng]}
              icon={pinIcon(property.id === activeId)}
              zIndexOffset={property.id === activeId ? 1000 : 0}
              ref={(instance) => {
                if (instance) {
                  markerRefs.current[property.id] = instance;
                } else {
                  delete markerRefs.current[property.id];
                }
              }}
              eventHandlers={{ click: () => onSelect?.(property.id) }}
            >
              <Popup>
                <span className="font-semibold">{CAD.format(property.rent)}/mo</span>
                <br />
                {property.title}
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
      <p className="text-sm text-gray-500">
        {properties.length} listing{properties.length === 1 ? "" : "s"} in view
        {activeId ? ` · selected ${activeId}` : ""}
      </p>
    </div>
  );
}
