import { GetCommand, PutCommand, QueryCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { GEO_INDEX, TABLE_NAME, getDocClient } from "./db";
import { boundingBoxPrefixCount, boundingBoxPrefixes, encodeGeohash, geohashPrefix, isInBoundingBox, type BoundingBox } from "./geo";
import type { Property } from "./types";

/** Compute the geo index attributes for an item from its coordinates. */
export function withGeoAttributes(
  property: Omit<Property, "geohash" | "geohashPrefix">
): Property {
  const geohash = encodeGeohash(property.lat, property.lng);
  return { ...property, geohash, geohashPrefix: geohashPrefix(geohash) };
}

export async function putProperty(
  property: Omit<Property, "geohash" | "geohashPrefix">
): Promise<Property> {
  const item = withGeoAttributes(property);
  await getDocClient().send(new PutCommand({ TableName: TABLE_NAME, Item: item }));
  return item;
}

export async function getPropertyById(id: string): Promise<Property | null> {
  const result = await getDocClient().send(
    new GetCommand({ TableName: TABLE_NAME, Key: { id } })
  );
  return (result.Item as Property | undefined) ?? null;
}

/**
 * BASELINE: returns every property by scanning the whole table.
 *
 * This is intentionally the naive implementation. It dumps all rows and does no
 * geospatial work. As the data set grows this scans more and more of the table
 * on every request, and it ignores the map viewport entirely.
 *
 * Your job (Backend & Data Design): replace the viewport path with a real
 * bounding-box query that uses the `geo-index` GSI and the geohash helpers in
 * geo.ts, so the server returns only what the map can see. A stub for that is
 * below.
 */
export async function listAllProperties(): Promise<Property[]> {
  const items: Property[] = [];
  let lastKey: Record<string, unknown> | undefined;

  do {
    const result = await getDocClient().send(
      new ScanCommand({ TableName: TABLE_NAME, ExclusiveStartKey: lastKey })
    );
    items.push(...((result.Items as Property[] | undefined) ?? []));
    lastKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
  } while (lastKey);

  return items;
}

/**
 * Geospatial viewport query. Instead of scanning the table, it turns the map's
 * bounding box into the set of `geohashPrefix` partitions that cover it
 * (`boundingBoxPrefixes`), Queries the `geo-index` GSI once per prefix, then
 * refines the union down to items that fall inside the exact box
 * (`isInBoundingBox`). This is what the map viewport calls.
 */
/**
 * Upper bound on how many geohash-prefix partitions we will Query for a single
 * viewport. Sized to keep every realistic Metro Vancouver viewport on the GSI:
 * the whole-metro "show all 50 listings" view spans ~150 precision-5 cells, so
 * 256 covers it (plus margin) while still Querying the index, never scanning.
 *
 * The cap is really a guard against a *pathological* viewport — a
 * regional/world-scale box maps to tens of millions of cells, which would make
 * `boundingBoxPrefixes` throw `RangeError: Set maximum size exceeded`. There are
 * no listings outside the metro anyway, so for such a box we fall back to a
 * single Scan + exact-box filter (cheap and always correct for this data set).
 */
const MAX_GEO_PREFIXES = 256;

export async function queryByBoundingBox(box: BoundingBox): Promise<Property[]> {
  // Guard against a pathological (regional/world-scale) viewport BEFORE
  // enumerating prefixes: `boundingBoxPrefixes` would otherwise try to build
  // tens of millions of cells and throw `RangeError: Set maximum size exceeded`.
  if (boundingBoxPrefixCount(box) > MAX_GEO_PREFIXES) {
    const all = await listAllProperties();
    return all.filter((item) => isInBoundingBox(item.lat, item.lng, box));
  }

  const prefixes = boundingBoxPrefixes(box);
  const items: Property[] = [];

  // Query the geo-index partitions sequentially. Metro viewports touch at most a
  // few hundred small, fast Queries; keeping them sequential is simpler and easy
  // to reason about, and the volume is far too low to matter here.
  for (const prefix of prefixes) {
    let lastKey: Record<string, unknown> | undefined;
    do {
      const result = await getDocClient().send(
        new QueryCommand({
          TableName: TABLE_NAME,
          IndexName: GEO_INDEX,
          KeyConditionExpression: "geohashPrefix = :prefix",
          ExpressionAttributeValues: { ":prefix": prefix },
          ExclusiveStartKey: lastKey,
        })
      );
      items.push(...((result.Items as Property[] | undefined) ?? []));
      lastKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastKey);
  }

  return items.filter((item) => isInBoundingBox(item.lat, item.lng, box));
}
