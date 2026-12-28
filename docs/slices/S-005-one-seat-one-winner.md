# S-005: One seat, one winner

- **Status:** merged
- **Milestone:** M0.4
- **Features:** none (foundation for F022, F023, F049, F050, F056, F063, F111)
- **Rules:** INV-1, INV-9, INV-11, COACH-1, COACH-2, COACH-3, COACH-6, COACH-7, COACH-11, COACH-14, COACH-20
- **Tier:** T0
- **Spec:** [M0.4](../specs/M0.4-money-and-seat-record.md)
- **Depends on:** S-004

## Result

When customers, clerks and a phone agent want the same seat at the same moment, exactly one gets it, and the others learn at once which seat is taken. A seat whose countdown ended can be taken by the next person immediately.

## Acceptance criteria

The same moment:

- [x] AC-1: Given a free seat, when 50 claims through all four channels arrive at once, then one succeeds, 49 get `seats_taken` with the seat's number, and the database holds one claim.
- [x] AC-2: Given code that skips every check and lock and inserts two overlapping claims with the server's own role, PostgreSQL refuses the second.
- [x] AC-3: Given 40 simultaneous claims for seats 1 and 2, half of them asking for 2 and 1, one gets both seats, nobody gets one of them, and no request ends in a deadlock.
- [x] AC-4: Given seat 5 is sold, a claim for seats 4, 5 and 6 takes none of them and names 5.
- [x] AC-5: Given 50 simultaneous claims with one key, there is one claim, and all answers name it. The same key for another seat is refused with `idempotency_key_reused`, also when both arrive at once. Given a clerk's confirmation of a payment whose answer was lost, the same request again answers `sold` and leaves one line in the trace. The first claim repeated after the sale answers with the sold seat.

Time:

- [x] AC-6: Given a hold whose countdown ended and nothing that cleans up, the next customer gets the seat. When the first customer then finishes, they get `claim_expired`, and the second keeps the seat.
- [x] AC-7: Given a customer declared a payment and the deadline passed a week ago, the seat is still taken. The database refuses an end by time for `payment_submitted`, `sold` and `allotted`, and refuses `held`, `awaiting_payment` and `blocked` without one. After a cancellation the sold seat is free, and the next person gets it.
- [x] AC-8: Given a claim that waits while the seat is being released, it gets the seat.
- [x] AC-9: Given the hold time is changed from 10 to 5 minutes, a new hold lasts 5 minutes, and a running one keeps its 10.

Parts of a line:

- [x] AC-10: Given a departure Aleppo, Homs, Damascus and seat 12 sold from Aleppo to Homs, another person can take it from Homs to Damascus, and nobody can take it for the whole line. A segment that the departure does not have, an empty range of segments and a seat that is not on its map are refused.

States and trace:

- [x] AC-11: Every transition in the table of [coach.md](../domain/coach.md) works, and every other pair of states is refused with `transition_refused` and changes nothing. A device cannot sell a seat allotted to another device. A block without a reason is refused, and so is every release by an employee without one; a customer who leaves a hold needs none.
- [x] AC-12: Every claim, change and release leaves one line with from, to, time, person, channel and, where required, the reason. The role of the server cannot edit or delete such a line.

Always:

- [x] AC-13: For at least 1,000 random sequences of claims, changes, releases and ended countdowns on a small coach, part of them simultaneous: at no moment do two valid claims overlap, a claim succeeds exactly when a simple model says that all its seats are free, and a refused one changes nothing. Simultaneous claims are compared with every order in which they could have run. A failure prints the shortest sequence that causes it.

## Out of scope

- Bookings, passengers, prices, tickets, moving to another seat, permissions, limits per customer: see the spec.
- Selling without internet: only the state `allotted` exists here; M2.3 builds the rest.

## Notes

- The exclusion constraint needs the extension `btree_gist`, which the pinned image contains. It creates its own index.
- Without locks in a fixed order AC-3 ends in deadlocks and takes about 19 seconds (tried on 2026-12-24). `select … for update` needs the right to update at least one column of `departure_seats`: that is what the extra column is for. Do not give the right to rename a seat.
- Read the clock after taking the locks (`clock_timestamp()`). `now()` is the start of the transaction, which may lie before the end of the claim that has just been released; the constraint would then refuse a free seat.
- Do not wait in tests. Move the period of a claim into the past as the owner of the tables.
- "Free" must have one definition in the code, or a list of seats and the claim itself will disagree.
- Before the build the owner approves in plain Arabic what the acceptance tests check (T0).
- Mark M0.4 as `done` in the roadmap in the same pull request.

### Plan (T0, written before the code)

**Data.** One migration: the starting value of `seatHoldMinutes`, then `departures`, `departure_seats`, `seat_requests`, `seat_claims` and `seat_claim_changes`. The database itself refuses two overlapping claims, a state with the wrong end, a released claim that has not ended, a range that is empty or open, a block or a release by an employee without a reason, and every change of the trace. The server's role may add requests, claims and lines, and change three columns of a claim: state, period and time of release. It cannot make departures or seats yet; M2.1 brings that right together with the feature.

**Where the logic lives, compared.** A function in the database, as in the ledger, or the server's code with narrow rights. The spec chose the second, and it fits: the sum of an entry cannot be a constraint, but "one seat, one claim" can. So code that forgets everything still cannot sell a seat twice.

**How to refuse, compared.** Try to insert and read the violated constraint, or lock, look and then insert. The first cannot name all seats that are taken, ends the caller's transaction and runs into deadlocks. The second is chosen, and the constraint stays behind it.

**One request, in this order.** Lock the seats in one fixed order; look for the key; read the clock; check; save the key; write the claims and the trace. Everything after the first step sees what the request before it did. The key is saved after the checks, so a refused request leaves nothing even when the caller goes on.

**Who may end what.** `payment_submitted` and `allotted` never end by themselves (COACH-3, COACH-20), so only an employee confirms or rejects a declared payment, and only the device that holds an allotted seat, or an employee, gives it back. The spec said this only for the sale of an allotted seat; it is now in its point 4.

**Order.** Tables and rights with the tests that use the database alone; claiming; change and release; repetition; random sequences.

**What could go wrong.**

- Seats: two winners (constraint, AC-1, AC-2); one of two seats taken (AC-3, AC-4); an old hold that comes back over the new owner (AC-6); a clock read too early (AC-8); a time cut to milliseconds by JavaScript, which would lie before the release of the same millisecond (the time stays in the database's own form).
- Payments: a declared payment that runs out (constraint, AC-7) or that a program cancels (AC-11).
- Repetition: a repeated confirmation that looks like an error (AC-5).
- Privacy: only IDs are stored.

**Undo.** Nothing calls this part and no real seat exists, so reverting the pull request is enough for the code. The tables would stay behind empty; a new migration can remove them.

### Evidence

In `apps/server/acceptance/seats/`, run by `pnpm check` against a PostgreSQL of their own.

| Criterion | Where it is proved |
| --- | --- |
| AC-1 to AC-5 | `one-winner.test.ts`: 50 claims at the same moment through four channels, two clients that know nothing of our checks, 40 requests for the same pair of seats, a confirmation whose answer was lost |
| AC-6, AC-7, AC-9 to AC-12 | `states.test.ts`: every pair of states in the table, both ways of ending, a line of two segments, the trace against the server's own role |
| AC-8 | `one-winner.test.ts`. The waiting transaction begins before the release, so a clock read too early fails it |
| AC-13 | `always.test.ts`, 4 × 250 random sequences against a simple model |
| What the criteria leave open | `test/seats.test.ts`: who may decide about a declared payment, a release dated in the future, a move in one transaction, two departures at once, a deadlock, a deadline that passed before the repetition |

Played by hand on a running copy whose database was older than this slice: 40 people wanted seat 12 and one got it; a claim sent twice after a lost answer was one claim; a connection cut in the middle left the seat free; after a restart of the database the claims were still there and the waiting request went through.

### For the next session

- Nothing calls this module yet. The first feature that does takes maker, holder and channel from the signed-in session, never from the request, and checks that this person may act on these claims.
- M2.1 brings the right to insert `departures` and `departure_seats`. It also adds the list `seats` of `SeatsTakenError` to the API contract, or the applications cannot show which seat is taken.
- A list of free seats must use the same condition as `isValidAt`. Another one would show a seat as free that the claim refuses.
- `until` is part of what was asked. A caller that calculates it again for each repetition ("now plus two hours") gets `idempotency_key_reused`. Calculate it once per request.
- A move (F055) is a release and a claim in one transaction, with a key for each. Two moves that cross can end as a deadlock: one is refused with `database_unavailable`, nothing of it is saved, and it may be sent again.
- Two raw inserts at the same moment, without our locks, are refused as often with a deadlock (`40P01`) as with the constraint (`23P01`), after about a second. Both keep the seat to one owner.
- Deliberate mistakes in a copy of the code showed what the tests see. Without locks, without segments and without the expiry AC-13 fails. `now()` instead of `clock_timestamp()` passed everything until AC-8 was made stricter.
- A constraint that names a time given by the caller must also say that this time has come. The database first accepted a release dated in the future, which would have ended a declared payment by itself. The spec review found it.
- Playing it by hand found an older fault: the server ended when the database went away while a query was running, because only idle connections had a listener. Fixed in `database.ts`, with a test in `answers.test.ts`.
- Four corrections to acceptance tests after their first commit, all approved by the owner on 2026-12-24: AC-2 accepts the deadlock as a refusal; in AC-8 the waiting transaction begins before the release; the model of AC-13 recognises the same request when its claims are numbered differently; and in that model only an employee decides about a declared payment. The review found the last one: the code had refused only `system`, so a device or the customer could have confirmed a payment.
- A fifth correction, approved by the owner on 2026-12-28 after the merge: the test of AC-13 asks whether a claim counts as `isValidAt` does, because Docker's clock is set back by some milliseconds. `spec-reviewer` found nothing that it lets through; a claim that begins more than a second later still fails.
- Not checked: the mobile apps by hand. Nothing they use changed, and GitHub runs them.
