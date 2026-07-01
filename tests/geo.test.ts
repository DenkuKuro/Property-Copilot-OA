import { describe, expect, test } from "vitest";
import {
  GEOHASH_PREFIX_LENGTH,
  boundingBoxPrefixCount,
  boundingBoxPrefixes,
  encodeGeohash,
  geohashPrefix,
  isInBoundingBox,
  type BoundingBox
} from "../backend/src/geo";

// Whole-of-Metro-Vancouver extent (Richmond/Surrey south up to North Van, UBC
// west to Surrey east) — the "show all 50 listings" viewport.
const METRO_BOX: BoundingBox = { minLat: 49.1, minLng: -123.27, maxLat: 49.35, maxLng: -122.75 };

// A box covering roughly downtown Vancouver.
const VANCOUVER_BOX: BoundingBox = {
  minLat: 49.26,
  minLng: -123.14,
  maxLat: 49.3,
  maxLng: -123.1
};

describe("geo", () => {
  test("encodeGeohash is deterministic and prefix is the right length", () => {
    const hash = encodeGeohash(49.2827, -123.1207);
    expect(hash).toBe(encodeGeohash(49.2827, -123.1207));
    expect(geohashPrefix(hash)).toHaveLength(GEOHASH_PREFIX_LENGTH);
    expect(hash.startsWith(geohashPrefix(hash))).toBe(true);
  });

  test("nearby points share a geohash prefix; far points do not", () => {
    const vancouver = geohashPrefix(encodeGeohash(49.2827, -123.1207));
    const nearby = geohashPrefix(encodeGeohash(49.2835, -123.1215));
    const surrey = geohashPrefix(encodeGeohash(49.1913, -122.849));
    expect(nearby).toBe(vancouver);
    expect(surrey).not.toBe(vancouver);
  });

  test("boundingBoxPrefixes covers the box and is de-duplicated", () => {
    const prefixes = boundingBoxPrefixes(VANCOUVER_BOX);
    expect(prefixes.length).toBeGreaterThan(0);
    expect(new Set(prefixes).size).toBe(prefixes.length);
    // A point inside the box must fall in one of the returned prefixes.
    const inside = geohashPrefix(encodeGeohash(49.28, -123.12));
    expect(prefixes).toContain(inside);
  });

  test("isInBoundingBox respects edges", () => {
    expect(isInBoundingBox(49.28, -123.12, VANCOUVER_BOX)).toBe(true);
    expect(isInBoundingBox(49.19, -122.85, VANCOUVER_BOX)).toBe(false);
  });

  test("boundingBoxPrefixCount never under-estimates the enumerated prefixes", () => {
    // The count is used to reject a box BEFORE `boundingBoxPrefixes` enumerates
    // it, so it must be a true upper bound — otherwise a huge box slips through
    // and `ngeohash.bboxes` throws `RangeError: Set maximum size exceeded`.
    for (const box of [VANCOUVER_BOX, METRO_BOX]) {
      expect(boundingBoxPrefixCount(box)).toBeGreaterThanOrEqual(boundingBoxPrefixes(box).length);
    }
  });

  test("a metro-wide viewport stays small enough to use the GSI", () => {
    // Comfortably under the 256-partition cap, so 'show all listings' Queries the
    // index rather than scanning the table.
    expect(boundingBoxPrefixCount(METRO_BOX)).toBeLessThan(256);
  });

  test("a world-scale viewport is flagged as too large without enumerating it", () => {
    const world: BoundingBox = { minLat: -85, minLng: -179, maxLat: 85, maxLng: 179 };
    expect(boundingBoxPrefixCount(world)).toBeGreaterThan(1_000_000);
  });
});
