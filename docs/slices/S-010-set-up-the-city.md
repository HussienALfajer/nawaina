# S-010: The owner sets up the city: places, borders and prices

- **Status:** building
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

- [ ] AC-1: `pnpm map:update` builds the map package, the routing data and the list of places from one dated extract, and says its date and the size of each. A second run with the same extract changes nothing.
- [ ] AC-2: Given a new copy and `pnpm start`, the map of Azaz appears in the panel by day and night with the source named, and no request leaves for another company while it is moved and enlarged.
- [ ] AC-3: Given a place to review, «صحيح», another name with nicknames, or «احذف» is saved at once and alone. After closing the panel in the middle, the next place is the first unanswered one.
- [ ] AC-4: Given a press on the map, a name and a type, a new place is there. Every answer is in the log with old and new.
- [ ] AC-5: `GET /v1/landmarks` gives only places that somebody approved, and an unchanged list costs a phone fewer than 500 bytes.
- [ ] AC-6: Given a newer extract in which an approved place was renamed or removed, the owner's name stays. New places wait for review.
- [ ] AC-7: Given 20 pairs of points in Azaz, the server answers each with a line, metres, seconds and turns in under 300 ms. One-way streets of the extract are respected.
- [ ] AC-8: Given a point without a road within 200 m, or a routing server that is off, the answer is `no_route` and never a straight line.
- [ ] AC-9: The page looks and moves like the drawing with a full, empty, loading, failed and offline list. Somebody without the permission cannot open or change it.

### Prices and borders

- [ ] AC-10: Given opening 50, km 30, outside 45, minute 3 and minimum 100: 3 km inside in 9 minutes cost 170 SYP, 3 km inside and 4 km outside in 14 minutes 360 SYP, 500 m in 2 minutes 100 SYP.
- [ ] AC-11: For at least 1,000 random routes and tariffs: the price is a multiple of 10 SYP, never below the minimum, never lower when metres inside, metres outside or seconds grow and the rest stays, and equals the same sum worked out with exact fractions.
- [ ] AC-12: Given a route that leaves the city and comes back, its metres inside and outside add up to its length, and each part has its own rate.
- [ ] AC-13: Given a day with a gap, an overlap, a negative amount or a minimum that is not a multiple of 10 SYP, neither the page nor a direct request can save it, and the database refuses it as well.
- [ ] AC-14: Given a tariff that starts at midnight, a route worked out at 23:59 has the old price and one at 00:00 the new one. Given an amount that rises, "now" is refused by the page and by the server; one that only falls may start now. A period for one date wins over the daily one on that date only.
- [ ] AC-15: Before approving, the owner sees the three rides with old and new price, a warning above 30%, and one when a km outside costs less than inside. «تراجع» changes nothing. The history names who and when, and nobody can edit it.
- [ ] AC-16: Given two people who approve at the same moment, both versions are in the history and the later one counts. The second sees that something changed meanwhile.
- [ ] AC-17: Given a border whose line crosses itself, or a city border that leaves the service area, it is not saved and the page shows where.
- [ ] AC-18: Given a pickup or destination outside the service area, the answer is `outside_service_area`; without a tariff or a route it is `no_route`. Neither contains a number.
- [ ] AC-19: Prices, borders and settings look and move like the drawing, with a full, empty, loading, failed and offline page. Only the owner may save. A setting outside its sensible range is refused with a sentence.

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
