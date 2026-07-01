import ngeohash from "ngeohash";

/**
 * Geohash precision used for the stored `geohash` attribute. Precision 7 gives
 * roughly 150m x 150m cells, plenty fine for street-level placement.
 */
export const GEOHASH_PRECISION = 7;

/**
 * Length of the `geohashPrefix` partition key on the geo GSI. Precision 5 gives
 * roughly 5km x 5km cells, a reasonable partition size for a metro-area data
 * set: a city-level viewport touches only a handful of prefixes.
 */
export const GEOHASH_PREFIX_LENGTH = 5;

export type BoundingBox = {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
};

/** Encode a coordinate to the full-precision geohash stored on an item. */
export function encodeGeohash(lat: number, lng: number): string {
  return ngeohash.encode(lat, lng, GEOHASH_PRECISION);
}

/** The GSI partition key derived from a full geohash. */
export function geohashPrefix(geohash: string): string {
  return geohash.slice(0, GEOHASH_PREFIX_LENGTH);
}

/**
 * The set of `geohashPrefix` partitions that cover a bounding box. A
 * bounding-box query should Query the geo GSI once per returned prefix, then
 * discard any items whose lat/lng falls outside the exact box.
 *
 * This is the geospatial primitive your viewport query is built on: turn the
 * map's visible bounds into prefixes, query those partitions, refine.
 */
export function boundingBoxPrefixes(box: BoundingBox): string[] {
  const cells = ngeohash.bboxes(
    box.minLat,
    box.minLng,
    box.maxLat,
    box.maxLng,
    GEOHASH_PREFIX_LENGTH
  );
  return Array.from(new Set(cells));
}

// Size of a single `geohashPrefix` (precision-5) cell in degrees. A length-5
// geohash is 25 bits: 13 for longitude, 12 for latitude, so cells are
// 360/2^13 wide and 180/2^12 tall (~0.044° each, ~4.9km).
const PREFIX_CELL_LNG_DEG = 360 / 2 ** 13;
const PREFIX_CELL_LAT_DEG = 180 / 2 ** 12;

/**
 * Cheap upper-bound estimate of how many `geohashPrefix` cells a box spans,
 * WITHOUT enumerating them. Use this to reject an oversized viewport before
 * calling `boundingBoxPrefixes` — for a world-scale box `ngeohash.bboxes` would
 * try to build a list of tens of millions of cells and throw
 * `RangeError: Set maximum size exceeded`.
 */
export function boundingBoxPrefixCount(box: BoundingBox): number {
  const cols = Math.floor(Math.abs(box.maxLng - box.minLng) / PREFIX_CELL_LNG_DEG) + 2;
  const rows = Math.floor(Math.abs(box.maxLat - box.minLat) / PREFIX_CELL_LAT_DEG) + 2;
  return cols * rows;
}

/** Whether a coordinate lies inside a bounding box (inclusive edges). */
export function isInBoundingBox(lat: number, lng: number, box: BoundingBox): boolean {
  return lat >= box.minLat && lat <= box.maxLat && lng >= box.minLng && lng <= box.maxLng;
}

export function parseBoundingBox(query: Record<string, string | undefined>): BoundingBox | undefined {
  const minLat = Number(query.minLat);
  const minLng = Number(query.minLng);
  const maxLat = Number(query.maxLat);
  const maxLng = Number(query.maxLng);

  if ([minLat, minLng, maxLat, maxLng].every(Number.isFinite)) {
    return { minLat, minLng, maxLat, maxLng };
  }
  return undefined;
}
