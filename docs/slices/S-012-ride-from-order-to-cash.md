# S-012: A ride runs from order to cash, and the owner watches it

- **Status:** building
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

- [ ] AC-1: A quote belongs to one customer, holds 5 minutes and shows price, minutes and kilometres, also when the tariff changes meanwhile. Another customer who asks for it is told that it does not exist.
- [ ] AC-2: Given a valid quote, 50 orders with one key make one ride at the price of the quote. Given a used, expired or somebody else's quote, there is no ride. Given an active ride, a second order from another phone answers `ride_active` with that ride.
- [ ] AC-3: Given 8 free captains between 0.3 and 2.9 km, the three nearest by driving time are asked, after 15 seconds or three refusals the next three, then the last two. Nobody beyond 3 km by road, off work, on a ride, with the other vehicle type or with a position older than 30 seconds is asked.
- [ ] AC-4: Given 3 captains who accept at the same moment, repeated 200 times, exactly one gets the ride, the others get `offer_gone`, and the customer sees that one. A captain never has two rides, also with two orders at once.
- [ ] AC-5: Given nobody accepts, the ride is `no_car` after 90 seconds. Given the server is killed after 40 seconds and starts again, it ends at the same time and no captain is asked twice.
- [ ] AC-6: Given an acceptance 1 second after the ring is empty, it counts; 4 seconds after, it is `offer_gone`. The same holds for the last ring, which ends with the 90 seconds. Refusing or missing 20 offers changes nothing in who is asked next.
- [ ] AC-7: Given two offers without an answer, the captain is asked whether they are there and leaves work after 2 minutes. «نعم، أنا هنا» keeps them.

### Driving

- [ ] AC-8: Given `accepted`, the customer gets name, photo, vehicle type, plate, position, minutes until the arrival and start code. The minutes follow the car. No answer to a captain, in any state, contains the code. The captain gets the first name and the number of rides, no phone number.
- [ ] AC-9: Given a captain 400 m away, «وصلت» is refused with `too_far`; 100 m away it is accepted; with a place known only to 300 m it is accepted and marked.
- [ ] AC-10: Given 5 wrong codes, also 50 at once, the code is dead, the customer has a new one and the old one no longer works.
- [ ] AC-11: Given a wrong code that was typed offline, the customer is asked. Given a phone that the server heard from at that time, the same request is an ordinary wrong try and the ride does not start. «لا» ends the ride with nothing to pay and tells both, «نعم» or no answer lets it go on, and all three are recorded.
- [ ] AC-12: Given a captain who withdraws, the search starts again at the same price without them. Given 5 minutes at the pickup point, «لم يأتِ» ends the ride with nothing to pay; after 4 minutes it is refused.

### Price and end

- [ ] AC-13: Given a new destination in `accepted`, `arrived` or `in_progress`, the price changes only after the customer agreed. Given the captain drove 3 km more than the best route, the new price is the same as without the detour.
- [ ] AC-14: Given a stop because the customer wants out, the price is the tariff over the best route so far, at least the minimum and never above the locked price. Given a broken car, it is 0. Given a stop without internet, the amount that the phone showed is the price. The customer's «هذا غير صحيح» is on the ride.
- [ ] AC-15: Given the end with an amount, state, amount and receipt are there together or not at all. The receipt shows both amounts when they differ.

### Always

- [ ] AC-16: Given arrival, start and end sent an hour late and in one go, from a phone whose clock is 20 minutes wrong, the ride is completed and shows the times at which they happened. Given an arrival that was too far away, it is taken over and marked. Given the customer cancelled meanwhile, the ride stays cancelled and holds the late actions and the amount beside it.
- [ ] AC-17: Given the open connection breaks, the phone that asks every 3 seconds sees the same ride; an answer with an older version never wins.
- [ ] AC-18: A customer, a captain who did not accept, one who withdrew and a session that ended get the same answer for a stranger's ride: it does not exist.
- [ ] AC-19: For at least 1,000 random sequences of all requests, repeated, late and at once: only transitions of the spec happen, every one has its line, no two rules of "one active ride" are broken, and the last price is one that the customer agreed to or lower.

### In the panel

- [ ] AC-20: The page of rides shows them without a reload, filtered by state and time. One ride shows its price and how it came about, every step with its time, and the map. Showing a phone number writes a line in the log.
- [ ] AC-21: Given «إيقاف كل الطلبات الجديدة» with a reason, no new ride starts, running ones finish, and the customer's request gets the reason.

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

**What could go wrong.** *Money:* a price that the customer never saw (quote and proposal are one table, used once); a captain who claims to be without internet to skip a rule (believed only when the server heard nothing from the phone within 10 seconds of that moment); an amount shown offline above the locked price (never taken). *Two rides:* the indexes above. *Privacy:* every request asks whose ride it is and answers `not_found`; there are two different shapes of a ride, and the captain's has no field for the code; the start code is encrypted and not part of saved answers, because a repeated request reads the ride again. *Guessing the code:* after five wrong ones nothing is looked at for 5 seconds, so that 50 at once do not eat ten codes.

**Undo.** Until M1.6 there is no server with real people. Reverting the merge removes the requests and the page; the tables of 0009 stay empty and harm nothing.

**Steps.** Acceptance tests, seen failing. Migration and quotes. Orders and the search. Acceptance and driving. Price, stop and end. Late actions, live state. The random sequences. The panel. `pnpm play`.

### Progress

- Acceptance tests before the code: `2b611a3` (`apps/server/acceptance/rides`, `apps/admin/acceptance/rides.spec.ts`). Of the 53 on the server 52 failed because nothing was at these addresses; the one that passed only asks the routing server whether the places of the tests are where they should be.
