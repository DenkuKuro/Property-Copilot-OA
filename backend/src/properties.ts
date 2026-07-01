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
 * TODO (candidate): implement a geospatial viewport query.
 *
 * Outline:
 *   1. `boundingBoxPrefixes(box)` (geo.ts) -> the geohash prefixes covering the box.
 *   2. For each prefix, Query the `geo-index` GSI (partition key = geohashPrefix).
 *   3. Discard items whose lat/lng falls outside the exact box (`isInBoundingBox`).
 *
 * This avoids scanning the whole table and is what the map viewport should call.
 */
/**
 * Upper bound on how many geohash-prefix partitions we will Query for a single
 * viewport. 64 precision-5 cells covers roughly a 40km x 40km box — larger than
 * any street- or metro-level view. Beyond this the viewport is effectively
 * "zoomed out": querying hundreds/thousands of partitions floods DynamoDB
 * (DynamoDB Local drops the socket -> ECONNRESET), and a full Scan is both
 * cheaper and always correct for this data set.
 */
const MAX_GEO_PREFIXES = 64;

export async function queryByBoundingBox(box: BoundingBox): Promise<Property[]> {
  // Reject an oversized viewport BEFORE enumerating prefixes: for a world-scale
  // box `boundingBoxPrefixes` would try to build tens of millions of cells and
  // throw `RangeError: Set maximum size exceeded`. The Scan path is cheaper than
  // querying hundreds of partitions anyway, and always correct for this data set.
  if (boundingBoxPrefixCount(box) > MAX_GEO_PREFIXES) {
    const all = await listAllProperties();
    return all.filter((item) => isInBoundingBox(item.lat, item.lng, box));
  }

  const prefixes = boundingBoxPrefixes(box);
  const items: Property[] = [];

  // Query prefixes sequentially rather than firing them all in parallel: DynamoDB
  // Local resets connections under a burst of simultaneous requests, and a wide
  // viewport can cover dozens of prefixes.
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
