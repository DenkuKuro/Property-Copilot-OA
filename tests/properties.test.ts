import { beforeEach, describe, expect, it, vi } from "vitest";

// Shared state the mocked DynamoDB client reads. Hoisted so the vi.mock factory
// below (which is hoisted to the top of the module) can close over it.
const h = vi.hoisted(() => ({
  items: [] as Array<{ id: string; lat: number; lng: number; geohashPrefix: string }>,
  commands: [] as Array<{ input: Record<string, unknown> }>
}));

// Fake the data layer: a Query on the geo-index returns the items whose
// geohashPrefix matches the partition key; anything without an IndexName is a
// table Scan and returns everything. This lets us assert which access path
// queryByBoundingBox takes without a real database.
vi.mock("../backend/src/db", () => ({
  TABLE_NAME: "Properties",
  GEO_INDEX: "geo-index",
  getDocClient: () => ({
    send: async (cmd: { input: Record<string, unknown> }) => {
      h.commands.push(cmd);
      const input = cmd.input ?? {};
      if (input.IndexName) {
        const prefix = (input.ExpressionAttributeValues as Record<string, string>)[":prefix"];
        return { Items: h.items.filter((d) => d.geohashPrefix === prefix) };
      }
      return { Items: h.items };
    }
  })
}));

import { queryByBoundingBox } from "../backend/src/properties";
import { encodeGeohash, geohashPrefix, type BoundingBox } from "../backend/src/geo";
import type { Property } from "../backend/src/types";

function make(id: string, lat: number, lng: number): Property {
  const geohash = encodeGeohash(lat, lng);
  return { id, lat, lng, geohash, geohashPrefix: geohashPrefix(geohash) } as unknown as Property;
}

const DOWNTOWN: BoundingBox = { minLat: 49.26, minLng: -123.14, maxLat: 49.3, maxLng: -123.1 };

beforeEach(() => {
  h.items = [
    make("van-1", 49.28, -123.12), // inside DOWNTOWN
    make("van-2", 49.29, -123.11), // inside DOWNTOWN
    make("north-edge", 49.305, -123.12), // just north of the box
    make("surrey", 49.19, -122.85), // far outside
    make("richmond", 49.17, -123.13) // far outside
  ] as Array<{ id: string; lat: number; lng: number; geohashPrefix: string }>;
  h.commands = [];
});

describe("queryByBoundingBox", () => {
  it("returns only listings inside the exact box", async () => {
    const results = await queryByBoundingBox(DOWNTOWN);
    expect(results.map((p) => p.id).sort()).toEqual(["van-1", "van-2"]);
  });

  it("answers a normal viewport via the geo-index GSI, never a Scan", async () => {
    await queryByBoundingBox(DOWNTOWN);
    expect(h.commands.length).toBeGreaterThan(0);
    expect(h.commands.every((c) => c.input.IndexName === "geo-index")).toBe(true);
  });

  it("excludes listings outside the box even when their prefix is queried", async () => {
    const results = await queryByBoundingBox(DOWNTOWN);
    expect(results.map((p) => p.id)).not.toContain("north-edge");
  });

  it("falls back to a single Scan for a pathological world-scale viewport", async () => {
    const world: BoundingBox = { minLat: -85, minLng: -179, maxLat: 85, maxLng: 179 };
    const results = await queryByBoundingBox(world);
    // Scan path: no command targets an index, and it must not throw RangeError.
    expect(h.commands.every((c) => c.input.IndexName === undefined)).toBe(true);
    expect(results.length).toBe(h.items.length);
  });
});
