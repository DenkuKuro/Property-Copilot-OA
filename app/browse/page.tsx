"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { LatLngBounds } from "leaflet";
import { fetchProperties } from "@/lib/api";
import type { Property, PropertyFilter } from "@/lib/types";
import { PropertyCard } from "@/components/PropertyCard";
import { FilterBar } from "@/components/FilterBar";

const MapPanel = dynamic(() => import("@/components/MapPanel").then((mod) => mod.MapPanel), {
  ssr: false,
});

type LoadState = "loading" | "error" | "ready";
type Bounds = { bounds: LatLngBounds } | null;

export default function BrowsePage() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [viewport, setViewport] = useState<Bounds>(null);
  // Attribute filters (rent/bedrooms/bathrooms/type/city). The map viewport is
  // merged in at fetch time; both compose server-side.
  const [filters, setFilters] = useState<PropertyFilter>({});

  // The map fires moveend/zoomend (and a mount event) that can repeat the same
  // bounds — during map init, popup auto-pan, or a remount. Only advance the
  // viewport state when the bounds actually change, so an unchanged event can't
  // re-trigger the fetch effect and spin into an update loop.
  const lastBBox = useRef<string>("");
  const handleViewportChange = useCallback((bounds: LatLngBounds) => {
    const key = bounds.toBBoxString();
    if (key === lastBBox.current) return;
    lastBBox.current = key;
    setViewport({ bounds });
  }, []);

  useEffect(() => {
    if (!viewport) {
      return;
    }
    let cancelled = false;

    // Debounce: moveend/zoomend fire rapidly during pan/zoom, and rent inputs
    // fire on every keystroke. Only the last change in a burst hits the server.
    const timer = setTimeout(async () => {
      setState("loading");
      try {
        const { bounds } = viewport;
        const data = await fetchProperties({
          ...filters,
          minLat: bounds.getSouth(),
          maxLat: bounds.getNorth(),
          minLng: bounds.getWest(),
          maxLng: bounds.getEast(),
        });
        if (!cancelled) {
          setProperties(data);
          setState("ready");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load listings");
          setState("error");
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [viewport, filters]);



  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Browse rentals</h1>
        <p className="text-sm text-gray-600">
          Metro Vancouver listings. Filters and the map are yours to build.
        </p>
      </div>

      <FilterBar value={filters} onChange={setFilters} />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-3">
          {state === "loading" ? (
            <p className="text-sm text-gray-600">Loading listings…</p>
          ) : null}

          {state === "error" ? (
            <p className="text-sm text-red-700">Could not load listings: {error}</p>
          ) : null}

          {state === "ready" ? (
            properties.length === 0 ? (
              <p className="text-sm text-gray-600">No listings match your search.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {properties.map((property) => (
                  <PropertyCard
                    key={property.id}
                    property={property}
                    active={property.id === activeId}
                    onSelect={setActiveId}
                  />
                ))}
              </div>
            )
          ) : null}
        </div>

        <div className="lg:sticky lg:top-4 lg:h-[calc(100vh-6rem)]">
          <MapPanel
            properties={properties}
            activeId={activeId}
            onSelect={setActiveId}
            onViewportChange={handleViewportChange}
          />
        </div>
      </div>
    </section>
  );
}
