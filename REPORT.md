## Design decisions

Address each of the four ambiguous areas (one to three sentences each):

1. **Map provider** — which provider you chose and the trade-off versus the alternatives.
I chose to use Leaflet since it's completely free to use, quick and easy to setup compared to Google Maps or Mapbox that require API Key's or tokens. I would prefer to use something like Google Maps in a real scenario since it's a more polished and maintained product with the downside of cost billing and API management.

2. **Performance at density** — how you keep the map smooth with all markers visible (clustering, viewport rendering, etc.) and what you observed.
The map is smooth with viewport based rendering rather than clustering. When the map pans or zooms in/out, a 250ms debounce is applied to prevent constant querying. The query would only return the listings that are within the current bounds (the view of the map), which are given by Leaflet and it would only mount the listings returned by the server. Something I observed was when zooming out, the already queried listings would be queried again alongside the new listings inside the bounds. This could be a potential improvement for the future as it would be a lot of wasted computation.

3. **Geospatial querying** — how the server answers a viewport query without scanning the table, and how you use the geohash index.
Each listing stores a `geohashPrefix` alongside a full `geohash`, and the `geo-index` GSI is partitioned by that prefix so nearby listings share a partition. To answer a viewport query, the server turns the map's bounding box into the set of precision-5 prefixes covering it (`boundingBoxPrefixes`), Querys the GSI once per prefix (equality on the partition key), unions the results, then refines with an exact `isInBoundingBox` test to drop the over-fetched border items, so it only touches the partitions overlapping the viewport, never the whole table. A cheap upper-bound estimate (`boundingBoxPrefixCount`) guards against a regional/world-scale box that would otherwise blow up cell enumeration: above a 256-partition cap it falls back to a single `Scan`, but every real Metro Vancouver viewport (~9 downtown, ~90–150 for "show all 50") stays under the cap and uses the index.

4. **Filtering model** — the dimensions you support, how filters compose, and the empty/reset behaviour.
A renter can filter by rent range (min/max), minimum bedrooms, minimum bathrooms, property type, and city. Filters compose as a logical AND — every set field must hold, so combining them only narrows the results — and they compose with the map viewport too: the browse page merges the active filters with the current map bounds into one request, and the server applies both against DynamoDB (`filterProperties` after the bounding-box query in `router.ts`), so the list and the map always reflect the same filtered set. Each field is optional and an unset field is simply not constrained; when nothing matches, the list shows an explicit "No listings match your search" empty state, and a Reset button (disabled when no filter is active) clears everything back to the unfiltered view.

## What I'd add with more time

Describe the highest-value improvements you would make next.

- **Incremental / delta viewport loading.** Today each pan/zoom refetches the whole viewport and replaces the marker set. With more time (or a larger data set) I'd keep a client-side `Map<id, Property>` cache so already-loaded listings aren't re-thrashed and markers keep stable identity, and on zoom-out query only the newly-exposed region instead of the full box, so the server never re-returns known listings. I skipped this for now because at 50 listings the full-viewport refetch is effectively free, and the added coverage-tracking and cache-invalidation complexity isn't justified.
