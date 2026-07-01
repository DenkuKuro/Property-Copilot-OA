import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // react-leaflet@5's MapContainer creates its Leaflet map in a callback ref but
  // never resets its internal guard, so React 19 StrictMode's dev-only
  // mount→unmount→mount double-invocation re-inits Leaflet on the same DOM node
  // and throws "Map container is being reused by another instance". StrictMode
  // is a dev-only check (production never double-invokes effects), so disabling
  // it changes no runtime behaviour — it just stops the spurious dev error.
  reactStrictMode: false,
};

export default nextConfig;
