"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { LatLngBounds } from "leaflet";
import { fetchProperties } from "@/lib/api";
import type { Property, PropertyFilter } from "@/lib/types";
import { PropertyCard } from "@/components/PropertyCard";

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
    let cancelled = false;

    async function load(viewport: Bounds) {
      setState("loading");
      try {
        // TODO (candidate): pass the active filters and map viewport here so the
        // server returns only what is relevant, instead of every listing.
        if (!viewport) {
          return;
        }
        const { bounds } = viewport;
        const filters: PropertyFilter = {
          minLat: bounds.getSouth(),
          maxLat: bounds.getNorth(),
          minLng: bounds.getWest(),
          maxLng: bounds.getEast(),
        };
        const data = await fetchProperties(filters);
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
    }

    // Debounce: moveend/zoomend fire rapidly during a pan/zoom. Only the last
    // viewport in a burst should trigger a request.
    const timer = setTimeout(() => {
      void load(viewport);
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [viewport]);



  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Browse rentals</h1>
        <p className="text-sm text-gray-600">
          Metro Vancouver listings. Filters and the map are yours to build.
        </p>
      </div>

      {/*
        TODO (candidate): a filter bar goes here (rent range, bedrooms, property
        type, + one more dimension). Filters should update both the list and the
        map, compose correctly, and be easy to reset.
      */}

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
