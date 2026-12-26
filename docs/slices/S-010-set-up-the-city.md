# S-010: The owner sets up the city: places, borders and prices

- **Status:** merged
- **Milestone:** M1.1
- **Features:** F077; part of F002, F003 and F080
- **Rules:** INV-2, INV-5, INV-8, INV-9, MON-2, MON-3, MON-5, RIDE-1, RIDE-2, RIDE-5, D-042, D-043, D-048, ADR-0004
- **Tier:** T0
- **Spec:** [M1.1](../specs/M1.1-first-ride.md)
- **Depends on:** S-008

## Result

The panel shows our own map of Azaz. The owner says which place names are right, draws the border and the service area, enters the tariff, sees what three known rides will cost and approves. From then on the server knows the way between two points and gives it one price that can be worked out again years later.

## Acceptance criteria

### Places and routes

- [x] AC-1: `pnpm map:update` builds the map package, the routing data and the list of places from one dated extract, and says its date and the size of each. A second run with the same extract changes nothing.
- [x] AC-2: Given a new copy and `pnpm start`, the map of Azaz appears in the panel by day and night with the source named, and no request leaves for another company while it is moved and enlarged.
- [x] AC-3: Given a place to review, «صحيح», another name with nicknames, or «احذف» is saved at once and alone. After closing the panel in the middle, the next place is the first unanswered one.
- [x] AC-4: Given a press on the map, a name and a type, a new place is there. Every answer is in the log with old and new.
- [x] AC-5: `GET /v1/landmarks` gives only places that somebody approved, and an unchanged list costs a phone fewer than 500 bytes.
- [x] AC-6: Given a newer extract in which an approved place was renamed or removed, the owner's name stays. New places wait for review.
- [x] AC-7: Given 20 pairs of points in Azaz, the server answers each with a line, metres, seconds and turns in under 300 ms. One-way streets of the extract are respected.
- [x] AC-8: Given a point without a road within 200 m, or a routing server that is off, the answer is `no_route` and never a straight line.
- [x] AC-9: The page looks and moves like the drawing with a full, empty, loading, failed and offline list. Somebody without the permission cannot open or change it.

### Prices and borders

- [x] AC-10: Given opening 50, km 30, outside 45, minute 3 and minimum 100: 3 km inside in 9 minutes cost 170 SYP, 3 km inside and 4 km outside in 14 minutes 360 SYP, 500 m in 2 minutes 100 SYP.
- [x] AC-11: For at least 1,000 random routes and tariffs: the price is a multiple of 10 SYP, never below the minimum, never lower when metres inside, metres outside or seconds grow and the rest stays, and equals the same sum worked out with exact fractions.
- [x] AC-12: Given a route that leaves the city and comes back, its metres inside and outside add up to its length, and each part has its own rate.
- [x] AC-13: Given a day with a gap, an overlap, a negative amount or a minimum that is not a multiple of 10 SYP, neither the page nor a direct request can save it, and the database refuses it as well.
- [x] AC-14: Given a tariff that starts at midnight, a route worked out at 23:59 has the old price and one at 00:00 the new one. Given an amount that rises, "now" is refused by the page and by the server; one that only falls may start now. A period for one date wins over the daily one on that date only.
- [x] AC-15: Before approving, the owner sees the three rides with old and new price, a warning above 30%, and one when a km outside costs less than inside. «تراجع» changes nothing. The history names who and when, and nobody can edit it.
- [x] AC-16: Given two people who approve at the same moment, both versions are in the history and the later one counts. The second sees that something changed meanwhile.
- [x] AC-17: Given a border whose line crosses itself, or a city border that leaves the service area, it is not saved and the page shows where.
- [x] AC-18: Given a pickup or destination outside the service area, the answer is `outside_service_area`; without a tariff or a route it is `no_route`. Neither contains a number.
- [x] AC-19: Prices, borders and settings look and move like the drawing, with a full, empty, loading, failed and offline page. Only the owner may save. A setting outside its sensible range is refused with a sentence.

## Out of scope

- Photos of places, pickup points and Aleppo's names: F080, M1.5.
- The map and the search on the phone: S-013.
- A price that belongs to a customer and holds for 5 minutes, and ordering with it: S-012. The real tariff: Q-11.
- Prices for Azaz–Aleppo and for waiting: M1.5.

## Notes

- Two planned slices became this one on 2026-12-26 (the number 011 stays unused), because both draw on the same map in the same panel. Commit places and routes first, then prices, so that the review can read them apart.
- May be built at the same time as S-009: see the end of the spec.
- The extract of the whole country does not belong into the repository. A small one of Azaz for the tests does, with the note of its licence (ODbL).
- The first list is short and partly wrong (ADR-0004). Say in the report how many places wait for the owner.
- S-013 needs the same package on the phone. Look up now which format the Flutter library reads without internet, and choose that one. When the governorate is above 40 MB, the app carries the district of Azaz and fetches the rest over Wi-Fi.
- Amounts and metres are integers to the end. Round once.

### Plan

**Data and constraints** (migration 0007). `landmarks`: ID of the extract unique, state `to_review`, `shown` or `hidden`; the import only adds rows. `tariffs`, `tariff_periods`, `tariff_rates` and `city_areas`: the server may only read and insert, and a trigger stops everybody else. A tariff is checked as a whole when its transaction ends: 24 hours exactly once, one price per vehicle type and period, nothing negative, the minimum a multiple of 10 SYP. Its parts cannot be added later. A border is one line that does not cross itself and stays inside the service area at every moment from its start on. Which version counts is asked by moment, never stored a second time.

**Two choices that are hard to reverse.**

| Choice | Taken | Not taken | Why |
| --- | --- | --- | --- |
| Metres inside and outside | PostGIS cuts the line of the route at the border and shares out the metres of the routing server; outside = all − inside | Two routes, or the sum of the pieces rounded one by one | The parts always add up to the whole, also when the route comes back |
| Format of the map | PMTiles, vector, without names | MBTiles, or pictures | One file that the browser reads in parts and MapLibre on the phone reads offline. Names come from our table |

**Order.** Map tools; tests, seen failing; places and routes, committed; prices, borders and settings, committed; then the proof.

**What can go wrong, and what holds it.** A price that rises at once: compared in the database's own time, inside the lock that approvals wait for. Two approvals together: the same lock, and each carries the version its page was based on. A price from a wrong clock: moments come from the database, hours from `Asia/Damascus`. Half a kilometre charged twice: integers, one rounding, 1,000 random routes against exact fractions. A lost answer of the owner: each is one request that may be repeated. An estimate in place of a route: `no_route`, without a number.

**Undo.** Nothing reads the new tables but this slice, so taking the commit back is enough; the tables may stay. A wrong tariff is replaced by approving the one before it again.

### What the next session should know

- The acceptance tests were seen failing and committed before the code in `8c0a0c4`.
- Corrections of acceptance tests after that commit, none of which lets more through: `03eb3ec`, a point "far from every road" had a road three metres away and is now 331 m from the nearest one; the same commit asks for an unchanged map as a browser does, because `fetch()` of Node adds "no-cache"; `81eb448`, one test found two buttons with the name «حدود المدينة» and now looks in the page. Emptying the city between two tests is tried again when a page of the test before still reads.
- Merged tests of S-008, changed with the owner's agreement: the first page after signing in is «الأسعار», and the filter «الإعدادات» of the log is looked for in the page, because the menu has a page of that name. Two follow from the first: the test of the loading log opens `/log`, and the one for the keyboard walks there through the menu.
- **For S-012.** `priceBetween()` in `apps/server/src/prices/price.ts` gives one price with the IDs of the tariff, period and border that made it. Keep those with a ride, never the amounts alone. A reason without a price is `no_route` or `outside_service_area`. The numbers for the search and the start code are in `setting.ts` and on the page already; nothing reads them yet, and nothing reads the stop of all orders or the message until midnight.
- **For S-009.** `signInCodeMinutes`, `signInCodeTries` and `messagesPerNumberPerDay` are settings with their ranges and lines on the page. Use them, do not add them again. Migration 0007 is taken.
- **For S-013.** The map is one PMTiles file without names; the names come from `GET /v1/landmarks`. MapLibre for Flutter is to read the same file. The size of the whole governorate is not known: this environment did not reach the download, so only the small extract was built here.
- The panel writes the names on the map itself, because the map library joins no Arabic letters.
- Ranges of the settings are proposed (**P**): `captainsPerRound` 1 to 9, `offerSeconds` 5 to 60, `searchSeconds` 60 to 600, `pickupMaxMetres` 500 to 20000, `noShowMinutes` 1 to 30, `startCodeTries` 3 to 10, `signInCodeMinutes` 2 to 15, `signInCodeTries` 3 to 10, `messagesPerNumberPerDay` 2 to 20, `priceWarningPercent` 5 to 100, `roadWithinMetres` 50 to 1000. The last two have no line on the page.
- Different from the drawing: the police numbers wait for M1.4; «احذف هذه الفترة» and «كل يوم» or one day for a period; the choice of the start on the borders too, when a price rises or something already waits; a list of all changes before approving; a way to take the message back; a field for other names of a place; on a phone the map stands above the list, with a way back to the place.
- Found by the reviews and fixed (`9160eb6` and after): a border that waited could not be corrected; a failed preview blocked approving; a new period was compared with only one of those it replaced; a border drawn by hand and then widened counted as a rise, because corners came back rounded; the first border had no example ride; «صحيح» on an old page brought back an old name. The security review found nothing.
- Failed on the way: the first full check, on one font size written by hand in the map; tests of the page against an old build, so build before running one alone.
- In the small extract 92 places wait for the owner. Real names, border and tariff are entered by the owner (Q-11).
- Not tried: the download of the whole country, Safari, a real phone, a screen reader.

### Evidence

"Server" is `apps/server/acceptance/city`, against a real database and routing server; "panel" is `apps/admin/acceptance`, in a browser against the real server.

| Criterion | Where it is proved |
| --- | --- |
| AC-1 | `acceptance/map.test.mjs`, with the small extract |
| AC-2 | `acceptance/map.test.mjs` on a new copy; panel `places.spec.ts` by day and night |
| AC-3, AC-4 | Server `places.test.ts`; panel `places.spec.ts` |
| AC-5, AC-6 | Server `places.test.ts`, the bytes counted on the connection |
| AC-7, AC-8 | Server `routes.test.ts` |
| AC-9 | Panel `states.spec.ts`; server `places.test.ts` for the permission; compared with the drawing by eye, the movements filmed |
| AC-10, AC-11 | Server `fare.test.ts` with 2,000 random cases against exact fractions; `price.test.ts` |
| AC-12 | Server `price.test.ts`; `apps/server/test/city.test.ts` for a road driven there and back |
| AC-13 | Server `tariff.test.ts`, also past the server in the database; panel `prices.spec.ts` |
| AC-14 | Server `price.test.ts` and `tariff.test.ts`; panel `prices.spec.ts` |
| AC-15 | Server `tariff.test.ts` and `areas.test.ts`; panel `prices.spec.ts` and `borders.spec.ts`; `apps/server/test/city.test.ts` for a period over two others and for the first border |
| AC-16 | Server `tariff.test.ts`; panel `prices.spec.ts` |
| AC-17 | Server `areas.test.ts`; panel `borders.spec.ts` |
| AC-18 | Server `price.test.ts` |
| AC-19 | Panel `states.spec.ts`, `prices.spec.ts`, `borders.spec.ts` and `settings.spec.ts`; server `settings.test.ts`; `apps/admin/test/city-review.spec.ts` for a slow or lost connection; compared with the drawing by eye |
