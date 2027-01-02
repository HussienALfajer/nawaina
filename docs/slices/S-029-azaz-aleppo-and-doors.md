# S-029: One published price to Aleppo and back, and the right door

- **Status:** merged
- **Milestone:** M1.5
- **Features:** F005, F080
- **Rules:** RIDE-2, RIDE-3, RIDE-7, RIDE-12, RIDE-37, RIDE-43, RIDE-44, MON-3, MON-5, INV-2, INV-8, INV-9
- **Tier:** T0
- **Spec:** [M1.5](../specs/M1.5-local-reality.md), sentences 15 to 20 of what the tests prove
- **Depends on:** S-028

## Result

Khaled reads one price to his brother's door in Aleppo and the same one for the way back. At the hospital the captain stops at the emergency door, because Khaled chose it with a press.

## Acceptance criteria

- [x] AC-1: Given the starting table, a taxi from any door in the area of Azaz to «كراجات حلب» costs 900, and the same from there to any door in Azaz. A door whose road from the middle of Azaz is 3 km longer than the one to the point costs 990, and the page says both parts; a door that lies before the point costs 900. *(`price.test.ts`, `aleppo_customer_test.dart`, `aleppo.spec.ts`; in the running app on the real map 890 both ways after the table was changed to it)*
- [x] AC-2: Given a door between two points, the nearest one by road counts. A landmark that is itself a point costs its own price, also after the owner moved it. The same door always gets the same price, in both directions. *(`price.test.ts`, `table.test.ts`)*
- [x] AC-3: Given a table with a higher price or with a point less, it cannot start at once; a ride ordered before keeps its price; the log holds old and new. The example on the page and the price in the app are the same number. *(`table.test.ts`, `aleppo.spec.ts`, and by hand in the panel: 885 refused with words, three presses on a slow answer announced once)*
- [x] AC-4: Given a ride inside Aleppo, from Aleppo to a place outside Azaz, or no table, the app says what we do sell and the server refuses it. *(`price.test.ts`, `closed.test.ts`, `aleppo_customer_test.dart`)*
- [x] AC-5: Given a pickup in Aleppo and no free captain within 6 km, the customer reads it with the price, nothing is sent, and an order from outside the page is refused. Given one with this type of car, the answer is yes, without who, where or how far. More than six questions in a minute are refused. *(`near.test.ts`, `aleppo_customer_test.dart`)*
- [x] AC-6: Given an offer on this road, in either direction, the captain has 30 seconds, and the search ends after 180. A captain 6.1 km away gets none. *(`near.test.ts`, `aleppo_captain_test.dart`, `settings.test.ts`)*
- [x] AC-7: Given a customer who gets out of a ride of 900 before the destination (D-098): anywhere in Aleppo it costs 900, in the middle of the road 670, 10 km from the start 550, and in Azaz 200 or the driven part when that is more. A ride of 1,100 to the airport that ends at «كراجات حلب» costs 1,100. On the way back it is the same with the two cities exchanged. It is never above the price, and a broken car costs nothing. Without internet the captain's phone shows the same. The customer read the rule before ordering, and is asked whether they wanted it: without a yes the ride is marked for the team. *(`rides.test.ts`, `out-on-the-road.test.ts`, `aleppo_customer_test.dart`, `aleppo_captain_test.dart`, `aleppo.spec.ts`; on a real phone it waits for the walk of S-030)*
- [x] AC-8: Given a running ride to Aleppo, another door in Aleppo gets a price and waits for the yes of the customer; it never costs less than the agreed price (D-098). On the way back another door in Azaz costs the same. A destination of another kind is refused with words. *(`rides.test.ts`, `aleppo_customer_test.dart`; the database refuses a lower price by itself)*
- [x] AC-9: Given a late cancellation on this road, the penalty is 200, and every text says so. *(`rides.test.ts`: price, ride and debt say 200; the rules in `aleppo_customer_test.dart`. The sheet of cancelling and the last page show the amount of the server, which the tests of S-028 prove)*
- [x] AC-10: Given a hospital with three doors, whoever chooses it is asked which one, as pickup too. Two doors cost the same. Arrival counts at the door, the directions lead there, and customer, captain, family page and receipt name it. *(`doors.test.ts`, both files of the apps, `family.spec.ts`)*
- [x] AC-11: Given a place or door that the owner moves or hides, a ride that was ordered keeps the old one, the next quote uses the new one, and the log holds both. A door 501 m from its place and a ninth one are refused. *(`doors.test.ts`, `aleppo.spec.ts`, two people at one place included)*
- [x] AC-12: Every screen of the drawing for this, by day and night, on a small phone with the largest text, without internet too. *(four looks in both files of the apps, PC and phone, day and night in the panel; on a real phone it waits for the walk of S-030)*

## Merged tests that change

From the spec. Approved by the owner on 2027-01-01 (D-096).

- `packages/mobile/acceptance/customer_test.dart`, a place outside the area: «نوصل داخل أعزاز وقراها.» becomes «نوصل داخل أعزاز وقراها، وبينها وبين حلب.»
- `apps/server/acceptance/city/settings.test.ts`, AC-19: the four numbers for the road to Aleppo.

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
- A way out that costs more than the price: the server never goes above it, and the database takes no later price that is higher without a quote.
- Finding captains by asking: only yes or no, counted per customer under a lock, and an order counts as a question too.

**Order.** Map extract, acceptance tests, migration, server, generated clients, customer app, captain app, panel, family page, invented data.

**Undo.** Without a table or without «حدود حلب» the apps offer no ride to Aleppo, so nothing of it exists until the owner announces both. Afterwards a table cannot be taken back and a changed border waits for midnight; what stops this road at once is «أوقف الطلبات», which stops Azaz too. The migration can stay when the code goes back only until the first ride on this road: the code of before reads the tariff of every ride. After that, go forward with a repair.

### What was learned

- Acceptance tests first: `c103ae9` (server), `406afb5` (both apps), `a277d54` (panel). Corrected since, each because the test was wrong and not the criterion:
  - server: the place of the emergency door, which lay 30 m beside its street; the shape of the answer of the family page; the status of the log; a check of the price that the trigger of today had to let through first; two times that a table compares to the second.
  - apps: rows that stand below the edge are scrolled to, the number of quotes after a change, the letters typed into the search, the words of the page without internet, the sentence about one minute, and AC-12 in four looks instead of two.
  - panel: the page of a ride says «سعر أقرب نقطة، كراجات حلب», because the panel does not know the direction; the road is 3.1 km further and not 3; the history is counted by its versions and not by the changes inside them; each size has a place with a name of its own, because the log keeps the lines of the test before.
- `apps/server/test/rides.test.ts`, the invented people of `pnpm play`: one border more. It is no acceptance test.
- Approved by the owner but not needed: the sentence in `customer_test.dart`. In its world Aleppo cannot be ordered, and then the app keeps «نوصل داخل أعزاز وقراها.».
- **A live message on this road.** The way of 45 km is 32 KB before it is packed, and it is sent once. Fifteen minutes cost the customer 29 KB and the captain 11 KB, against a limit of 300 (S-013).
- `pnpm play` and `pnpm try` ask Docker for the address of the routing server now, because a table is measured when it is announced.
- The keyboard came back while the page of the search left: in a long list the field with `autofocus` is built again. The page has the focus now. Only the film showed it.

### Settled here, because the spec leaves it open

- The panel: «احذف» stands in the row of a point, because AC-3 has a table with a point less and the drawing no button for it. The map of the example shows the points in Aleppo with their names, not the whole road: on 240 px the three points lay over each other. «متى تسري؟» uses the words of the tariff, so that both pages of prices ask the same way.
- A new door has no point until somebody shows one on the map, and until then nothing can be saved. A door that was never saved can be taken away, one that customers saw can only be hidden.
- A point whose place was hidden keeps its price until the next table, and the page says that it has to go then.
- On a low map the road lies down with the north on the right, as in the drawing. Upright, 46 km were a few pixels long.
- `nearbyQuestionsPerDay`, 40, is proposed (P) and not on the page: six a minute alone do not end somebody who asks patiently.
- Further metres are both measured on the map of today, the way to the point too. So a new map does not make a door dearer that lies beside its point.

### Getting out early, decided after the reviews (D-098)

The reviews had left open that a share of the price can be less than the price of a nearer point. The owner decided on 2027-01-02 what stands in AC-7 and AC-8 now, while the pull request was open, so it came into this slice and into migration 0023. Corrected with it, in a commit of their own: both tests of AC-7 and two of AC-8 in `rides.test.ts`, AC-7 in `aleppo_captain_test.dart`, and the list of numbers in `settings.test.ts`.

The tests were corrected in `1d519ca`. Two reviews and the `critic` read this part once more. Repaired:

- **Where Azaz ends.** The first version took the whole service area for the city, so 10 km from the start cost 200 and not 550, and the test had been moved to 16 km to fit. It asks for 550 after 10 km again. The border of the city decides now. The spec did not say what holds for a ride that begins in a village outside that border: there it is the edge of the service area, because such a car has left nothing yet (Q-29). With the same border a stop in a village before the city costs the price of the road on the way back, where the test had asked for the whole price.
- Going on without an answer is called «تخطّي السؤال» and not «تمام», and yes and no look alike. The page shows the agreed price beside the one after the stop, and all three cases of the rule. The price page has the rule beside «اسحب لتطلب», because the sentence in the card can lie below the edge.
- A stop whose place the phone did not know well is marked `place_unsure`. When the routing server is away, the place of the car and not the nearest point of the road says in which city it is.
- `isAsked` and `agreedPrice` may be missing in an answer.
- A look at these repairs found more: a wider «حدود المدينة» made getting out dearer at once, and now it waits for midnight and is announced, like a smaller service area (INV-8). On the way to a village behind Azaz a stop behind the city was cheaper than one in it. The price without the routing server had no test.

Left as it is, with the reason:

- On the way back a farther door in Azaz costs the same, so the share of the way that was driven gets smaller, and a stop after such a change can cost some tens less (720 to 650 in the worst example). The spec divides by the road of the quote. [Backlog](../backlog.md).
- The offline table of the phone goes by the nearest point of the road, 200 m apart, so at a border it can be one point off. What the phone showed is what is paid.
- With a percentage far below 50, leaving the city could cost less than staying in it. The rule says so, and nobody has chosen such a number.
- A setting that changes in the second between working a price out and saving it: the phone without internet would show the old percentage.
- «متى يزيد السعر؟» keeps its name from S-028, although it also says when a ride costs less.

The part `mobile` of the check ran into its limit of 20 minutes at GitHub twice, without a failed test. The limit is 30 now.

### Reviews

Four read the change: `critic`, `spec-reviewer`, and a code review each for server with database and for apps with panel. The security review was part of the one for the server. Nobody found a way to a wrong price or past the check of the database. Repaired, each with a test where one can see it:

- Whoever saved a door put the place back where it was on their page. The page sends only what this person changed, of a door too, and the rest may be left out.
- An answer that came while the page of the question left broke the app. The test fails without the repair.
- The price page named a door that the owner had hidden meanwhile, while the order went to the main entrance. It names what the price is for, and says so.
- The list of places was not asked for again after a start without internet; an order after too many questions read like an unknown error; «لا سيارة قربك» did not say that only one type was asked for.
- A point that was moved could not be announced again, and the log did not name it. A repeated approval whose answer was lost could be refused. The sheet could say «نحسب…» for ever.
- A door whose answer was lost and that was moved then could not be saved; a door could not be moved with the keyboard.
- With the largest text «اسحب لتطلب» stood alone. The amount stands above it now, on every road.

A second look at the repairs alone found eight smaller ones. Seven are repaired: a door that a colleague had hidden was shown again by moving it; a name with two inner spaces could not be finished; a change that was taken back could return; after the last question of the day the order was refused too, although a captain was near (an order has six more); «تراجع» stood beside a point that was only moved; «لا سيارة قربك» after an order had no price; rides inside Azaz were turned on their side.

Left as it is, with the reason:

- A service area that starts at midnight gives the places inside it back to Azaz at once, also where «حدود حلب» still covers them until then. It rights itself at midnight. The other order would leave them out of Azaz for good.
- «إن لم تكن متأكدًا، اختر هذا» goes with the first door that is not hidden: that is the rule, and the panel says which door it is.
- A place or a door more than 200 m from every road is saved without a warning: [backlog](../backlog.md).
