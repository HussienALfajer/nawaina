# S-029: One published price to Aleppo and back, and the right door

- **Status:** building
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

- The small extract for the tests (`scripts/map/azaz.osm.pbf`) holds the road and the part of Aleppo that the tests need since this slice: 984 KB instead of 786.

### Plan (T0), written before the code

**Data.** Migration 0023, which only adds. `aleppo_tables` and `aleppo_points` are fixed versions like a tariff; `landmark_doors` belongs to a landmark. `city_areas` gets the kind `aleppo`, which may not touch the service area at any moment, from either side. `ride_quotes` gets `kind`: `azaz` keeps the check of today, word for word, and `aleppo` has its own, `aleppo_price(point, further metres, price of a km)`. The database itself copies the prices, the price of a kilometre and the penalty out of the table into the quote, so the server cannot send others.

**Two approaches for the price.** Chosen: one table of quotes with a kind. Everything after the quote (order, waiting, discount, penalties, commission, receipt) reads `price` and stays as it is. Dropped: a table of its own for quotes to Aleppo. It would leave `ride_quotes` untouched, but each of the eleven functions of S-026 to S-028 that read the quote of a ride would need a second branch, and a forgotten one is money.

**Doors.** A quote keeps two points: the place the price is measured to and, when a door was chosen, the door. The ride gets the door as its place and «باب الإسعاف، مستشفى الحكمة» as its name. So arrival, directions, the distance in the rules of cancelling, the family page and the receipt use the door without a second rule.

**What could go wrong with money and privacy, and what stops it**

- Two directions or two doors with different prices: the further metres are always measured from the middle of Azaz to the place, never to the door and never from where the customer stands.
- A table that changes while somebody reads a price: the quote holds the ID of its table, and a new destination goes by the table of the order.
- The penalty of the tariff on this road, or the one of the table inside Azaz: the trigger that writes the promise chooses by the kind.
- A way out that costs more than the price, or less than the minimum: `least` and `greatest` in one function of the database, used by the check of the price and by the server.
- Finding captains by asking: only yes or no, counted per customer under a lock, and an order counts as a question too.

**Order.** Map extract, acceptance tests, migration, server, generated clients, customer app, captain app, panel, family page, invented data.

**Undo.** Without a table or without «حدود حلب» the apps offer no ride to Aleppo, so the owner can close it in a minute. The migration can stay when the code goes back: every new column is empty or has the value of today.

### What was learned

- Acceptance tests first: `c103ae9` (server), `406afb5` (both apps), `a277d54` (panel). Corrected since, each because the test was wrong and not the criterion:
  - server: the place of the emergency door, which lay 30 m beside its street; the shape of the answer of the family page; the status of the log; a check of the price that the trigger of today had to let through first; two times that a table compares to the second.
  - apps: rows that stand below the edge are scrolled to, the number of quotes after a change, the letters typed into the search, the words of the page without internet, and AC-12 in four looks instead of two.
  - panel: the page of a ride says «سعر أقرب نقطة، كراجات حلب», because the panel does not know the direction; the road is 3.1 km further and not 3; the history is counted by its versions and not by the changes inside them; the log shows the same lines of the test before.
- `apps/server/test/rides.test.ts`, the invented people of `pnpm play`: one border more. It is no acceptance test.
- Approved by the owner but not needed: the sentence in `customer_test.dart`. In its world Aleppo cannot be ordered, and then the app keeps «نوصل داخل أعزاز وقراها.».
- **A live message on this road.** The way of 45 km is 32 KB before it is packed, and it is sent once. Fifteen minutes cost the customer 29 KB and the captain 11 KB, against a limit of 300 (S-013).
- `pnpm play` and `pnpm try` ask Docker for the address of the routing server now, because a table is measured when it is announced.
- The keyboard came back while the page of the search left: in a long list the field with `autofocus` is built again. The page has the focus now. Only the film showed it.

### Settled here, because the spec leaves it open

- The panel: «احذف» stands in the row of a point, because AC-3 has a table with a point less and the drawing no button for it. The map of the example shows the points in Aleppo with their names, not the whole road: on 240 px the three points lay over each other. «متى تسري؟» uses the words of the tariff, so that both pages of prices ask the same way.
- A new door stands beside its place until somebody presses the map. A door that was never saved can be taken away, one that customers saw can only be hidden.
- A point whose place was hidden keeps its price until the next table, and the page says that it has to go then.
