# The map package, the routing data and the first list of places

`pnpm map:update` makes all three from one extract of [OpenStreetMap](https://www.openstreetmap.org), see `scripts/map.mjs`.

| File | What it is |
| --- | --- |
| `azaz.osm.pbf` | Azaz and its villages (36.90 to 37.20 east, 36.48 to 36.64 north) as it was on 2026-12-26 at 20:11 UTC. For the tests, and for `pnpm start` on a computer where nobody ran `pnpm map:update` yet |
| `tiles.json`, `tiles.lua` | What the map package holds and from which zoom on |

**Licence.** `azaz.osm.pbf` is © OpenStreetMap contributors and is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). What is made from it, tiles and list of places included, is a derived database under the same licence. Every map that is shown names the source.

**How the small extract was made.** Six requests to `api.openstreetmap.org/api/0.6/map`, joined with Python and written with `osmium cat`. Only roads, buildings, water, green and public places were kept, without the names of the people who edited them, contact data, military areas and two entries that named a person and a private home.
