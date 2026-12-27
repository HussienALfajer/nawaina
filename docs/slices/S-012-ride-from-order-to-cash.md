# S-012: A ride runs from order to cash, and the owner watches it

- **Status:** merged
- **Milestone:** M1.1
- **Features:** the server's part of F002, F003, F004, F006, F007, F008, F012, F014, F038, F040
- **Rules:** INV-2, INV-9, INV-11, RIDE-1 to RIDE-6, RIDE-10 to RIDE-21, RIDE-23, RIDE-25, RIDE-28, RIDE-37, D-044 to D-046, D-053
- **Tier:** T0
- **Spec:** [M1.1](../specs/M1.1-first-ride.md)
- **Depends on:** S-009, S-010

## Result

`pnpm play` lets invented customers and captains order, accept, drive and pay through the same requests as the real apps. In the panel the owner sees the rides change by themselves, opens one and reads what happened.

## Acceptance criteria

### Ordering and finding

- [x] AC-1: A quote belongs to one customer, holds 5 minutes and shows price, minutes and kilometres, also when the tariff changes meanwhile. Another customer who asks for it is told that it does not exist.
- [x] AC-2: Given a valid quote, 50 orders with one key make one ride at the price of the quote. Given a used, expired or somebody else's quote, there is no ride. Given an active ride, a second order from another phone answers `ride_active` with that ride.
- [x] AC-3: Given 8 free captains between 0.3 and 2.9 km, the three nearest by driving time are asked, after 15 seconds or three refusals the next three, then the last two. Nobody beyond 3 km by road, off work, on a ride, with the other vehicle type or with a position older than 30 seconds is asked.
- [x] AC-4: Given 3 captains who accept at the same moment, repeated 200 times, exactly one gets the ride, the others get `offer_gone`, and the customer sees that one. A captain never has two rides, also with two orders at once.
- [x] AC-5: Given nobody accepts, the ride is `no_car` after 90 seconds. Given the server is killed after 40 seconds and starts again, it ends at the same time and no captain is asked twice.
- [x] AC-6: Given an acceptance 1 second after the ring is empty, it counts; 4 seconds after, it is `offer_gone`. The same holds for the last ring, which ends with the 90 seconds. Refusing or missing 20 offers changes nothing in who is asked next.
- [x] AC-7: Given two offers without an answer, the captain is asked whether they are there and leaves work after 2 minutes. «نعم، أنا هنا» keeps them.

### Driving

- [x] AC-8: Given `accepted`, the customer gets name, photo, vehicle type, plate, position, minutes until the arrival and start code. The minutes follow the car. No answer to a captain, in any state, contains the code. The captain gets the first name and the number of rides, no phone number.
- [x] AC-9: Given a captain 400 m away, «وصلت» is refused with `too_far`; 100 m away it is accepted; with a place known only to 300 m it is accepted and marked.
- [x] AC-10: Given 5 wrong codes, also 50 at once, the code is dead, the customer has a new one and the old one no longer works.
- [x] AC-11: Given a wrong code that was typed offline, the customer is asked. Given a phone that the server heard from at that time, the same request is an ordinary wrong try and the ride does not start. «لا» ends the ride with nothing to pay and tells both, «نعم» or no answer lets it go on, and all three are recorded.
- [x] AC-12: Given a captain who withdraws, the search starts again at the same price without them. Given 5 minutes at the pickup point, «لم يأتِ» ends the ride with nothing to pay; after 4 minutes it is refused.

### Price and end

- [x] AC-13: Given a new destination in `accepted`, `arrived` or `in_progress`, the price changes only after the customer agreed. Given the captain drove 3 km more than the best route, the new price is the same as without the detour.
- [x] AC-14: Given a stop because the customer wants out, the price is the tariff over the best route so far, at least the minimum and never above the locked price. Given a broken car, it is 0. Given a stop without internet, the amount that the phone showed is the price. The customer's «هذا غير صحيح» is on the ride.
- [x] AC-15: Given the end with an amount, state, amount and receipt are there together or not at all. The receipt shows both amounts when they differ.

### Always

- [x] AC-16: Given arrival, start and end sent an hour late and in one go, from a phone whose clock is 20 minutes wrong, the ride is completed and shows the times at which they happened. Given an arrival that was too far away, it is taken over and marked. Given the customer cancelled meanwhile, the ride stays cancelled and holds the late actions and the amount beside it.
- [x] AC-17: Given the open connection breaks, the phone that asks every 3 seconds sees the same ride; an answer with an older version never wins.
- [x] AC-18: A customer, a captain who did not accept, one who withdrew and a session that ended get the same answer for a stranger's ride: it does not exist.
- [x] AC-19: For at least 1,000 random sequences of all requests, repeated, late and at once: only transitions of the spec happen, every one has its line, no two rules of "one active ride" are broken, and the last price is one that the customer agreed to or lower.

### In the panel

- [x] AC-20: The page of rides shows them without a reload, filtered by state and time. One ride shows its price and how it came about, every step with its time, and the map. Showing a phone number writes a line in the log.
- [x] AC-21: Given «إيقاف كل الطلبات الجديدة» with a reason, no new ride starts, running ones finish, and the customer's request gets the reason.

## Out of scope

- The screens on the phones: S-013 and S-014.
- Commission: M1.3. Penalties: Q-12. The live map of all captains: F075, M1.4.
- Cancelling a ride from the panel and looking for another captain: M1.4, with support.

## Notes

- The quote keeps everything it was made from, so that the price can be recalculated from the row alone.
- The largest slice. Commit it in the parts above.
- `pnpm play` stays: S-013 needs invented captains and S-014 invented customers.
- Deadlines live in the database, and a waiting job checks the state again after it has the lock.
- The start code is encrypted, not hashed, because the customer's phone shows it again after a restart.

### Plan (T0, written before the code)

**Data (migration 0009).** The tables of the spec: `ride_quotes`, `rides`, `ride_prices`, `ride_events`, `ride_offers`, `captain_work`, `ride_track`, `photos`, the car of a captain, and `phone_requests` for INV-11. What the database itself refuses, whatever the code does:

| Rule | How |
| --- | --- |
| One active ride per customer, one per captain, one open offer per captain | three partial unique indexes |
| A quote makes one ride and one price | unique `quote_id` in `rides` and in `ride_prices` |
| Only transitions of the spec, and an ended ride stays as it ended | a trigger on `rides` with the table of the spec |
| A price is what its row says | a check: price = tariff of the row over its metres and seconds |
| A price rises only with a quote that the customer agreed to (INV-2) | a trigger on `ride_prices` |
| Completed exactly when an amount was received; a captain exactly in the states that need one | checks |
| Events, prices and quotes are never changed | rights of the server's role, and a trigger |

**Two approaches compared.**

- *Deadlines.* Timers in the server are exact and gone when it stops. A moment `next_step_at` on the ride, which every server looks for four times a second, survives a restart and two servers. Chosen: the second. A step looks at the state again after it has the lock.
- *Live state.* A WebSocket goes both ways, needs a package on the server and another way to sign in. An open HTTP answer (server-sent events) goes one way, passes what a request passes, carries `Authorization` and needs nothing new. The phones only listen, and send with ordinary requests. Chosen: the second. PostgreSQL `NOTIFY`, sent by triggers, tells every server, so no path through the code can forget it; the whole state also goes out every 15 seconds in case one was lost.

**Order of locks**, everywhere: the key of the request, the ride, its offers, the captain. The routing server is never asked while a ride is locked, and what was asked is checked again under the lock.

**What could go wrong.** *Money:* a price that the customer never saw (quote and proposal are one table, used once); a captain who claims to be without internet to skip a rule (believed only when the server heard nothing from the phone between 2 seconds before and 10 seconds after that moment); an amount shown offline above the locked price (never taken). *Two rides:* the indexes above. *Privacy:* every request asks whose ride it is and answers `not_found`; there are two different shapes of a ride, and the captain's has no field for the code; the start code is encrypted and not part of saved answers, because a repeated request reads the ride again. *Guessing the code:* after five wrong ones nothing is looked at for 5 seconds, so that 50 at once do not eat ten codes.

**Undo.** Until M1.6 there is no server with real people. Reverting the merge removes the requests and the page; the tables of 0009 stay empty and harm nothing.

**Steps.** Acceptance tests, seen failing. Migration and quotes. Orders and the search. Acceptance and driving. Price, stop and end. Late actions, live state. The random sequences. The panel. `pnpm play`.

### Progress

- Acceptance tests before the code: `2b611a3` (`apps/server/acceptance/rides`, `apps/admin/acceptance/rides.spec.ts`). Of the 53 on the server 52 failed because nothing was at these addresses; the one that passed only asks the routing server whether the places of the tests are where they should be.
- The parts: `98bceca` server, `82430dc` panel and `pnpm play`, `8c0f92b` to `b5a368f` what two rounds of review found.

### What the next session should know

- **Corrected acceptance tests of this slice**, none of which lets more through: `3fcde49`, the random sequences read a ride, its moves and its prices in one question, because the search may end between two; after a cancelling they accept only `cancelled` or `no_car`. In `82430dc`, together with the page and not in a commit of its own: the browser tests start a server in development, or phones get no codes, and the line in the log is looked for as one row and not as any text. `b5ab00f`, a line that compared a list with itself now sends the last late action again. `d60f9ba`, the random sequences wait for an offer: before, 7 of 937 rides were completed, and whether every transition was seen was luck. The last-ring test of AC-6 left the server one second to ask the captain, and a computer that took 0.9 seconds missed it; it now sets `shortestOfferSeconds` to 1 and has five.
- **Merged tests changed with the owner's agreement** (`d0c271a`, `c93c73c`): the first page after signing in is «الرحلات». Support and accountant have this one page, so «لا شيء لك هنا بعد.» is looked for with the reviewer of captains, and the test names the whole menu of all three.
- **Decided after the merge** (D-057): a «لا، لست معه» that comes after the end changes no price; it is a mark for the staff, as it was built.
- **Proposed here, not decided by the owner.** The price of a new destination during a ride holds one minute, the setting `destinationQuoteSeconds`.
- **For S-013.** `live` is an HTTP answer that stays open (server-sent events, `event: state`), with `rides/current` for a phone that asks. An order whose answer never came ends with `rides/give-up` and the same key. `question` may still be there on a completed ride. Only a completed ride costs something: for any other end `price` is what it would have cost. `pnpm play --only captains` gives captains to the app.
- **For S-014.** The whole state comes from `captain/work` or `live`. Every action carries `happenedAt` and `sentAt` by the clock of the phone; a repeated one keeps its key and `happenedAt`. What waited for the internet is sent in its order and before the first new position: whoever is heard for more than 30 seconds before an old «وصلت» arrives waits for the customer from anew. `wrongCode` says that the code typed offline was wrong and what the customer answered. `priceAlong` is the table for a stop without internet. `noShowAt` is the moment to count to. The phone itself refuses «وصلت» and the end when it knows that it is farther than 150 m away: such an arrival, pressed within 2 seconds after the last contact, is refused by the server later, and what waited behind it with it. `pnpm play --only customers` gives orders.
- **Different from the drawing:** no Excel button (M1.3, with the reports), no commission in the price, no cancelling from the panel; «بلا أجرة» in place of a price that nobody pays; a key below the map; the marks of a ride in one box. The names on the map are only the approved ones, so an empty list of places means a map without names.
- **Found by the first review and fixed:** the time of an action was believed although the phone was heard; a connection that broke just before an action counted as online; the price of a new destination was agreed to after the car had driven on, or while the captain could not hear of it; an offer after another destination showed the old way; the example price on the page of the borders had lost its number; older rides of another filter could mix with the chosen one; `/rides/` was an empty page. **By the second, and made by the first repair:** what had waited for the internet got the time at which it arrived. Two narrow looks at that repair followed (`1e3ced3` and the commit after it): the wait for a customer counts from the arrival that the phone names only when it was without internet then, or silent since. Left as they are: whoever is heard may guess the start code five times (D-053), and silence is believed to be missing internet (D-045).
- A new required column broke `pnpm check:phone` alone, which no check without an emulator runs: it writes its captain into the database itself. `apps/server/test/phone.test.ts` now asks for that captain too.
- Tests of the panel use what was built last: build the server and `apps/admin` before running one alone.

### Evidence

"Server" is `apps/server/acceptance/rides`, against a real database and routing server and in AC-4, AC-5 and AC-19 two servers; "own" is `apps/server/test/rides.test.ts`; "panel" is `rides.spec.ts` in `apps/admin/acceptance` and `apps/admin/test`, in a browser against the real server.

| Criterion | Where it is proved |
| --- | --- |
| AC-1, AC-2, AC-18 | Server `ordering.test.ts` |
| AC-3, AC-6, AC-7 | Server `finding.test.ts` |
| AC-4 | Server `one-winner.test.ts`, 200 times three at once |
| AC-5 | Server `search-end.test.ts`, the server killed on the way |
| AC-8 to AC-12 | Server `driving.test.ts`, withdrawing in `finding.test.ts`; own for the wait and for a wrong code that arrives with the end |
| AC-13 to AC-15 | Server `price.test.ts`; own for a price that waited and a connection that broke just before the stop |
| AC-16, AC-17 | Server `late.test.ts`; own for a queue whose first action lies beside a contact |
| AC-19 | Server `always.test.ts`, 1,000 sequences |
| AC-20 | Panel, once also with a processor 8 times slower; compared with the drawing by eye at 1366 and 360 pixels, light and dark; used by hand with `pnpm play`, a slow and a lost connection |
| AC-21 | Server `ordering.test.ts`; panel |
