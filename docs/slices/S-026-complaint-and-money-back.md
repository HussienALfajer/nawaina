# S-026: A complaint is answered, and money taken wrongly comes back

- **Status:** building
- **Milestone:** M1.4
- **Features:** F016, F079
- **Rules:** RIDE-33, RIDE-38, RIDE-40, MON-12, MON-13, MON-15, MON-19, MON-20, CAP-25, INV-3, INV-4
- **Tier:** T0
- **Spec:** [M1.4](../specs/M1.4-safety-and-trust.md), sentences 17 to 22 of what the tests prove
- **Depends on:** S-024

## Result

Whoever paid 200 instead of 150 complains with a number and a deadline, and pays 50 less on the next ride. The captain at fault pays it, and the captain of the next ride loses nothing.

## Acceptance criteria

- [ ] AC-1: Given a customer who paid 200 of 150, the decision takes 50 from the captain once, also when it is sent 50 times at the same moment, and both read the reason as it was written. The captain reads the confirmed amount too, and a complaint closed without action shows its reason.
- [ ] AC-2: Given a discount of 50 and a ride of 160, the customer pays 110, that captain's balance gets 50 and loses the commission on 160. The offer still names the customer, the average, the distances and what is left after the commission; the ride shows both amounts afterwards. All of it is saved together or nothing, also for a ride that ended without internet and arrives five times.
- [ ] AC-3: Given a discount of 250 and a ride of 160, the customer pays nothing and 90 are left; the captain reads «لا تأخذ نقدًا». A cancelled ride uses nothing; a price that changes during the ride follows the spec.
- [ ] AC-4: Given an amount above 200 for that person, captain and day, it waits. The one who asked cannot approve, the owner neither. A refusal gives the complaint back.
- [ ] AC-5: Given thousands of random rides, refunds and cancellations, no discount falls below zero, every balance is the sum of its lines, and no customer ever gets cash for a discount. A refund that is taken back while its discount is fixed on a running ride is refused, and the ride ends normally.
- [ ] AC-6: Given a decision, the amount that the team confirms can be lower than what the customer said, never higher; one that leaves no whole ten is refused, also by a request from outside the page. Given an amount at or below the cash that was due, a second complaint of the same side, a ride that no captain accepted or that ended 8 days ago, each is refused with words. Given a price of 160 with a discount of 50 and 160 taken, or cash taken for a ride that broke down, the complaint is possible and gives back 50, or all of it.
- [ ] AC-7: Given a captain who is asked and does not answer in 24 hours, the decision is possible and the customer reads that no answer came. Given 48 hours without a decision, the owner sees it marked and the one who waits reads it.
- [ ] AC-8: Given the page of a complaint, it shows route, times, amounts, both sides and the chat, and the opening of the chat is in the log. The chat is there 90 days after the end of the complaint and then gone.
- [ ] AC-9: Given a captain who complains, the customer is asked and the captain gets a written answer.
- [ ] AC-10: Given a forgotten thing, the captain is asked at once, the team after an hour. What the captain says on the phone is recorded as found or not found, and the return is recorded and read by both.
- [ ] AC-11: Given a warning, it stays on top until «قرأته» and stops no request. The words are those that were sent.
- [ ] AC-12: Every screen of the drawings for this, by day and night, on a small phone with the largest text, without internet too.

## Merged tests that change

Approved by the owner on 2026-12-31.

- `apps/admin/acceptance/frame.spec.ts`, «AC-5 support»: one entry more in the menu, «الشكاوى», straight after «المحادثات» as in the drawing (`decideComplaints`). Accountant and captain reviewer stay as they are. It lets nothing more through.

The tests of money that a discount could touch are looked at when S-024 has merged.

## Out of scope

- The automatic price guarantee (F128).
- Penalties of customers: M1.5.

## Notes

- Postings use the corrections of S-022; read "Corrections by the team" in the M1.3 spec first.

### Plan (T0)

**Data and constraints.** Migration 0019, only added to:

- `complaints`: one per ride and side by a unique constraint. A trigger refuses one on a ride that no captain accepted, that has not ended or that ended longer ago than `complaintDays`; an amount at or below the cash that was due; and every change of what somebody wrote. A decision is written once.
- `lost_items` (one open per ride by a partial unique index) and `warnings` (words fixed, read once).
- `ride_discounts`: written by the trigger that sees the first price of a ride, so no order can forget it; what is used is set once, by the end of the ride. A deferred trigger from both sides demands exactly the entry that the row says.
- Ledger: account `customer_discount`, which a trigger keeps from falling below zero, and the kinds `discount_granted` and `discount_used`.
- `corrections` gets the kinds `refund` and `refundBack`. The limit, the second person, refusing and withdrawing are the ones of M1.3 (MON-15).

**How the discount of a running ride is held**, the part that is hard to change later:

| | Post it with the order and give it back when the ride ends without use | Fix it beside the ride and post it once at the end (chosen) |
| --- | --- | --- |
| Cancelled, broken off, no car, a lower price | an entry back each time, and seven ends that could forget it | nothing was posted, so nothing can be forgotten |
| What the ledger says during the ride | the discount is gone from the customer and is nobody's | still the customer's, which is true |
| A refund that is taken back meanwhile | fails by itself, because the account is empty | has to look at what is fixed on the running ride, behind the lock of the customer |
| The end of the ride | cannot fail | cannot fail, because of that look |

**Locks.** Ride, offer, captain; then customer, complaint, correction; then the ledger's own accounts by kind and owner. An order takes the customer before it reads the discount, the end of a ride before it posts, and a refund too.

**Order.** Server and its tests; the whole path once in the running application; panel; customer app; captain app; pictures and films; proof.

**What could go wrong.** Money: a refund twice (unique per complaint, and the complaint closes in the same transaction); a ride that cannot end because its discount is gone (the look above); cash and discount rounded apart (whole tens, MON-3, checked by the database). Privacy: the name of the one who complains reaches the other side (no answer to a phone holds it); the chat of a ride read out of curiosity (only from an open or closed complaint on that ride, and the log is written first); a chat that is never erased (its time counts from the end of the complaint).

**Undo.** Reverting the merge hides complaints and stops new discounts. Rides that carry one end by the triggers of the database, so nothing posted is lost; the migration stays.
