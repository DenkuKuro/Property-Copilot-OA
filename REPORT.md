## Design decisions

Address each of the four ambiguous areas (one to three sentences each):

1. **Map provider** — which provider you chose and the trade-off versus the alternatives.
I chose to use Leaflet since it's completely free to use, quick and easy to setup compared to Google Maps or Mapbox that require API Key's or tokens. I would prefer to use something like Google Maps in a real scenario since it's a more polished and maintained product with the downside of cost billing and API management.

2. **Performance at density** — how you keep the map smooth with all markers visible (clustering, viewport rendering, etc.) and what you observed.
3. **Geospatial querying** — how the server answers a viewport query without scanning the table, and how you use the geohash index.
4. **Filtering model** — the dimensions you support, how filters compose, and the empty/reset behaviour.

## What I'd add with more time

Describe the highest-value improvements you would make next.
