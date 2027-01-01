# S-029: One published price to Aleppo and back, and the right door

- **Status:** ready
- **Milestone:** M1.5
- **Features:** F005, F080
- **Rules:** RIDE-2, RIDE-3, RIDE-7, RIDE-12, RIDE-37, RIDE-43, RIDE-44, MON-3, MON-5, INV-2, INV-8, INV-9
- **Tier:** T0
- **Spec:** [M1.5](../specs/M1.5-local-reality.md), sentences 15 to 20 of what the tests prove
- **Depends on:** S-028

## Result

Khaled reads one price to his brother's door in Aleppo and the same one for the way back. At the hospital the captain stops at the emergency door, because Khaled chose it with a press.

## Acceptance criteria

- [ ] AC-1: Given the starting table, a taxi from any door in the area of Azaz to «كراجات حلب» costs 900, and the same from there to any door in Azaz. A door whose road from the middle of Azaz is 3 km longer than the one to the point costs 990, and the page says both parts; a door that lies before the point costs 900.
- [ ] AC-2: Given a door between two points, the nearest one by road counts. A landmark that is itself a point costs its own price, also after the owner moved it. The same door always gets the same price, in both directions.
- [ ] AC-3: Given a table with a higher price or with a point less, it cannot start at once; a ride ordered before keeps its price; the log holds old and new. The example on the page and the price in the app are the same number.
- [ ] AC-4: Given a ride inside Aleppo, from Aleppo to a place outside Azaz, or no table, the app says what we do sell and the server refuses it.
- [ ] AC-5: Given a pickup in Aleppo and no free captain within 6 km, the customer reads it with the price, nothing is sent, and an order from outside the page is refused. Given one with this type of car, the answer is yes, without who, where or how far. More than six questions in a minute are refused.
- [ ] AC-6: Given an offer on this road, in either direction, the captain has 30 seconds, and the search ends after 180. A captain 6.1 km away gets none.
- [ ] AC-7: Given a customer who gets out after a third of the road of 900, the price is 300; after 200 metres it is the minimum of the tariff; it is never above 900. Without internet the captain's phone shows the same.
- [ ] AC-8: Given a running ride to Aleppo, another door in Aleppo gets a price and waits for the yes of the customer; it is never below the part already driven. On the way back another door in Azaz costs the same. A destination of another kind is refused with words.
- [ ] AC-9: Given a late cancellation on this road, the penalty is 200, and every text says so.
- [ ] AC-10: Given a hospital with three doors, whoever chooses it is asked which one, as pickup too. Two doors cost the same. Arrival counts at the door, the directions lead there, and customer, captain, family page and receipt name it.
- [ ] AC-11: Given a place or door that the owner moves or hides, a ride that was ordered keeps the old one, the next quote uses the new one, and the log holds both. A door 501 m from its place and a ninth one are refused.
- [ ] AC-12: Every screen of the drawing for this, by day and night, on a small phone with the largest text, without internet too.

## Merged tests that change

From the spec. Approved by the owner on 2027-01-01 (D-096).

- `packages/mobile/acceptance/customer_test.dart`, a place outside the area: «نوصل داخل أعزاز وقراها.» becomes «نوصل داخل أعزاز وقراها، وبينها وبين حلب.»
- `apps/server/acceptance/city/settings.test.ts`, AC-19: the three numbers for the road to Aleppo.

## Out of scope

- Real prices (Q-11), rides inside Aleppo, shared cars.
- The names of Aleppo are there to be reviewed; reviewing them is the owner's work on «أسماء الأماكن».

## Notes

- The small extract for the tests (`scripts/map/azaz.osm.pbf`) covers Azaz alone. Try first how small it stays with the road and the part of Aleppo that the tests need.
