# The map package, the routing data and the first list of places

`pnpm map:update` makes all three from one extract of [OpenStreetMap](https://www.openstreetmap.org), see `scripts/map.mjs`.

| File | What it is |
| --- | --- |
| `azaz.osm.pbf` | Azaz and its villages (36.90 to 37.20 east, 36.48 to 36.64 north), the road to Aleppo and a part of that city, as they were on 2026-12-26 at 20:11 UTC. For the tests, and for `pnpm start` on a computer where nobody ran `pnpm map:update` yet |
| `tiles.json`, `tiles.lua` | What the map package holds and from which zoom on |

**Licence.** `azaz.osm.pbf` is © OpenStreetMap contributors and is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). What is made from it, tiles and list of places included, is a derived database under the same licence. Every map that is shown names the source.

**How the small extract was made.** Six requests to `api.openstreetmap.org/api/0.6/map`, joined with Python and written with `osmium cat`. Only roads, buildings, water, green and public places were kept, without the names of the people who edited them, contact data, military areas and two entries that named a person and a private home.

The road to Aleppo was added for S-029, from the extract of Syria by [Geofabrik](https://download.geofabrik.de/asia/syria.html) of the same evening: between Azaz and Aleppo the motorways, trunk, primary and secondary roads (36.93 to 37.24 east, 36.155 to 36.50 north), every street between the northern bus station and the university (37.095 to 37.15 east, 36.20 to 36.25 north), the bans on turning there, and 29 public places that were chosen by name, so that no person and nothing military is among them. No buildings. Of each road only the tags that routing and drawing need were kept, and a street name with a title such as doctor or martyr was left out.

**In both cities.** `pnpm map:update` takes every public place of Azaz into the list that the owner reviews. In Aleppo it takes only what somebody from Azaz rides to, such as bus stations, hospitals, universities, squares and quarters, because every mosque and shop there would be a thousand questions more.
