# S-028: Nobody waits for nothing, and nobody pays for what they did not read

- **Status:** building
- **Milestone:** M1.5
- **Features:** F013, F042
- **Rules:** RIDE-3, RIDE-22, RIDE-25, RIDE-28, RIDE-30, RIDE-31, RIDE-37, RIDE-41, RIDE-42, MON-3, MON-5, MON-10 to MON-13, MON-21, CAP-25, INV-2 to INV-4, INV-8, INV-11
- **Tier:** T0
- **Spec:** [M1.5](../specs/M1.5-local-reality.md), sentences 1 to 14 of what the tests prove
- **Depends on:** none

## Result

Khaled reads what cancelling costs before he presses. Ahmad's waiting is paid by the minute, and when Khaled does not come, Ahmad gets 50 from Khaled's next ride, whoever drives it.

## Acceptance criteria

- [ ] AC-1: Given a ride with the starting values, cancelling costs nothing at 1:59 after the acceptance and 50 at 2:01; nothing when the captain is 5:01 later than promised, when the car came 99 m nearer, or when it was not heard of since the acceptance. Within 150 m of the pickup point it costs 50, however little the car moved. A second captain after a withdrawal starts the two minutes anew.
- [ ] AC-2: Given a page that says «مجاني» and a press that arrives after the two minutes, the cancellation is refused, the ride goes on, and the page shows 50 before it asks again. Sent five times, a cancellation makes one penalty.
- [ ] AC-3: Given a captain who withdraws, a broken car, a search without a car, there is no penalty. Giving up an order that a captain accepted three minutes ago does not end the ride; the app shows it with its cost.
- [ ] AC-4: Given an arrival, the price rises by 10 at 7:00, 9:00 and so on and stays at 70 from 19:00 on. An arrival that is refused as too far, or taken over with a mark, starts no charge.
- [ ] AC-5: Given one of the two phones offline during the wait, both show the same amount again when it is back. Given a captain who was offline from before the arrival until after the start, the customer pays no waiting, the captain's phone showed no meter, and leaving as `no_show` makes no penalty.
- [ ] AC-6: Given a price of 160 and a waiting of 20, the cash is 180 and the commission 18 within the caps of CAP-13. With a new destination of 200 it is 220; getting out midway costs the driven part and 20; a broken car costs nothing; with a discount of 250 the cash is 20 and 90 of the discount are left, because it was fixed at 160 with the order.
- [ ] AC-7: Given a customer who did not come, the penalty needs the car within 150 m at that moment, the free minutes over and a captain who came no more than 5 minutes late. From 400 m away, or taken over late with a mark, the ride ends as `no_show` without one, and both pages say so. Never is a waiting charged with it.
- [ ] AC-8: Given a penalty of 50 and a next ride of 160 with another captain, home, price, offer, both pages of the cash and the receipt say 210 in its parts. At the end 50 leave the balance of that captain and 50 enter the balance of the first one, once, also when the end is sent 50 times at the same moment or arrives late from a phone without internet. With the same captain nothing is posted and the penalty is paid. Both statements say what it was.
- [ ] AC-9: Given 210 due and 160 received, the penalty stays open and no balance changes because of it. With two penalties of 50 and 210 received, the older one is paid; with 200 and 50 open and 210 received, the one of 50 is paid. A ride that ends without being completed leaves all of them open.
- [ ] AC-10: Given a discount of 100, a penalty of 50 and a price of 160, the cash is 110. Given a discount of 250, it is 50. A complaint about having paid too much compares with the cash that includes the collected penalties and the waiting, the report of an unpaid ride with the cash without penalties. Getting out midway at 100 with a discount of 160 and a waiting of 20 costs 20.
- [ ] AC-11: Given thousands of random rides with cancellations, waiting, discounts, objections and waivers, every penalty is paid at most once, all captain balances together do not change through them, every balance is the sum of its lines, and every ride can end.
- [ ] AC-12: Given an objection, the penalty is in no price until a person has decided. A second objection, one after the payment, and objecting or waiving while a running ride collects the penalty are refused with words. Both read the reason as it was written; after 48 hours the owner sees it marked. An objection and an order at the same moment: one of the two wins, and the customer never pays more than the price said.
- [ ] AC-13: Given three unpaid penalties, an order is refused, also from outside the page, while a price is still answered. After «اسمح برحلة واحدة» one ride collects all that are open, without one that is being looked at; a search without a car keeps the permission, a completed ride ends it.
- [ ] AC-14: Given support that waives, allows or cancels for a customer, the log holds who, why and when, the captain reads the waiver, and the customer reads that our team cancelled. A cancellation for a call ten minutes ago costs what it cost then. Without the permission each is refused.
- [ ] AC-15: Given the customer's phone without internet, the sheet offers no button that cancels and calls the team, and nothing is sent later by itself.
- [ ] AC-16: Given a captain or customer who deletes the account, open penalties end on both sides and no name is left in them. A captain whose penalty is on a running ride is refused like with an amount that waits.
- [ ] AC-17: Given a higher price for waiting, or fewer free minutes, it counts from the next midnight, and a quote made before keeps the old one. A lower price counts at once.
- [ ] AC-18: Every screen of the drawing for this, by day and night, on a small phone with the largest text, without internet too.

## Merged tests that change

From the spec. Approved by the owner on 2027-01-01 (D-096).

- `packages/mobile/acceptance/customer_test.dart`: cancelling without internet («نعم، ألغِ الرحلة» is no longer there; the ride stays as it is), the customer who did not come («ذهب أحمد ولم يجدك» and a penalty instead of «لا تدفع شيئًا»), «نقدًا، سعر نهائي» on the card of the price («ل.س نقدًا»).
- `packages/mobile/acceptance/captain_test.dart`, three places: «الزبون لم يأتِ» becomes «خالد لم يأتِ», the sheet asks «لم يأتِ خالد؟» also after the free minutes, and the last page is «لم يأتِ خالد» with the penalty.
- `apps/server/acceptance/rides/always.test.ts`: a price may rise without a new quote by exactly the waiting of the rule, and by nothing else. The limit of three penalties is set high there, so that the random orders go on.
- `apps/server/acceptance/city/settings.test.ts`, AC-19: the new numbers of this slice.

## Out of scope

- Aleppo's own penalty: S-029. Callers without the app: S-030.
- An added stop (RIDE-3).

## Notes

### Plan

**Data.** Migration 0022. The price carries its own terms: an order's quote keeps the free minutes, the price of a minute, the most that is charged, the penalty and the open penalties it told. `ride_penalties` has one row per ride, `penalty_objections` one per penalty, `order_allowances` one open row per customer, each with a trigger that allows only the steps of the rules. The waiting is a row of `ride_prices`, unique per ride. A penalty that is paid by another captain's ride needs exactly one ledger entry `penalty_moved`, checked from both sides when the transaction ends.

**Order of the work.** Tests of the server, migration, server, texts and generated files; then tests and screens of the customer, the captain and the panel; the approved changes of merged tests last.

**Risks.** Money: a penalty paid twice or to nobody (unique keys, deferred checks, the random test AC-11), a customer who pays more than was said (the order is refused when more is open than its price told), a deadlock between a ride that ends and an objection (one order of locks: ride, captain, customer, penalties by age, ledger accounts). Privacy: the words of an objection reach only the customer and support, and go with the account.

**Going back.** Every number is a setting: 0 minutes of waiting to charge cannot be set, yet a price of 1 and a limit of 10 take nearly all of it away at once. The migration only adds; rides and quotes from before have no terms and behave as before.

**Two ways that were compared.** The waiting could be a column that the end of the ride computes. Then the customer would read it only at the end, and the server could not show that the price never rose by anything else. As a row of the price at the start, both read it before they drive, and the existing rules of the price guard it. The penalty could be a debt in the ledger from the moment it arises. But Nawaina never holds customers' money (INV-3), and most of these will never be paid: as a record outside the ledger it costs nobody anything until another captain has the cash in hand.
