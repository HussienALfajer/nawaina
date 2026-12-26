# S-010: The owner corrects the names of Azaz on our own map

- **Status:** ready
- **Milestone:** M1.1
- **Features:** part of F002 and F080
- **Rules:** INV-9, RIDE-1, D-048, ADR-0004
- **Tier:** T1
- **Spec:** [M1.1](../specs/M1.1-first-ride.md)
- **Depends on:** S-009

## Result

The panel shows our own map of Azaz. The owner goes through the places one at a time and says what is right. The server knows the way, the metres and the minutes between two points.

## Acceptance criteria

- [ ] AC-1: `pnpm map:update` builds the map package, the routing data and the list of places from one dated extract, and says its date and the size of each. A second run with the same extract changes nothing.
- [ ] AC-2: Given a new copy and `pnpm start`, the map of Azaz appears in the panel by day and night with the source named, and no request leaves for another company while it is moved and enlarged.
- [ ] AC-3: Given a place to review, «صحيح», another name with nicknames, or «احذف» is saved at once and alone. After closing the panel in the middle, the next place is the first unanswered one.
- [ ] AC-4: Given a press on the map, a name and a type, a new place is there. Every answer is in the log with old and new.
- [ ] AC-5: `GET /v1/landmarks` gives only places that somebody approved, and an unchanged list costs a phone fewer than 500 bytes.
- [ ] AC-6: Given a newer extract in which an approved place was renamed or removed, the owner's name stays. New places wait for review.
- [ ] AC-7: Given 20 pairs of points in Azaz, the server answers each with a line, metres, seconds and turns in under 300 ms. One-way streets of the extract are respected.
- [ ] AC-8: Given a point without a road within 200 m, or a routing server that is off, the answer is `no_route` and never a straight line.
- [ ] AC-9: The page looks and moves like the drawing with a full, empty, loading, failed and offline list. Somebody without the permission cannot open or change it.

## Out of scope

- Photos of places, pickup points and Aleppo's names: F080, M1.5.
- The map in the mobile apps: S-013. The search on the phone: S-013.

## Notes

- The extract of the whole country does not belong into the repository. A small one of Azaz for the tests does, with the note of its licence (ODbL).
- The first list is short and partly wrong (ADR-0004). Say in the report how many places wait for the owner.
- S-013 needs the same package on the phone. Look up now which format the Flutter library reads without internet, and choose that one. When the governorate is above 40 MB, the app carries the district of Azaz and fetches the rest over Wi-Fi.
