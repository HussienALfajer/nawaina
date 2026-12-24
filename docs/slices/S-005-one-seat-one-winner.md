# S-005: One seat, one winner

- **Status:** building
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

- [ ] AC-1: Given a free seat, when 50 claims through all four channels arrive at once, then one succeeds, 49 get `seats_taken` with the seat's number, and the database holds one claim.
- [ ] AC-2: Given code that skips every check and lock and inserts two overlapping claims with the server's own role, PostgreSQL refuses the second.
- [ ] AC-3: Given 40 simultaneous claims for seats 1 and 2, half of them asking for 2 and 1, one gets both seats, nobody gets one of them, and no request ends in a deadlock.
- [ ] AC-4: Given seat 5 is sold, a claim for seats 4, 5 and 6 takes none of them and names 5.
- [ ] AC-5: Given 50 simultaneous claims with one key, there is one claim, and all answers name it. The same key for another seat is refused with `idempotency_key_reused`, also when both arrive at once. Given a clerk's confirmation of a payment whose answer was lost, the same request again answers `sold` and leaves one line in the trace. The first claim repeated after the sale answers with the sold seat.

Time:

- [ ] AC-6: Given a hold whose countdown ended and nothing that cleans up, the next customer gets the seat. When the first customer then finishes, they get `claim_expired`, and the second keeps the seat.
- [ ] AC-7: Given a customer declared a payment and the deadline passed a week ago, the seat is still taken. The database refuses an end by time for `payment_submitted`, `sold` and `allotted`, and refuses `held`, `awaiting_payment` and `blocked` without one. After a cancellation the sold seat is free, and the next person gets it.
- [ ] AC-8: Given a claim that waits while the seat is being released, it gets the seat.
- [ ] AC-9: Given the hold time is changed from 10 to 5 minutes, a new hold lasts 5 minutes, and a running one keeps its 10.

Parts of a line:

- [ ] AC-10: Given a departure Aleppo, Homs, Damascus and seat 12 sold from Aleppo to Homs, another person can take it from Homs to Damascus, and nobody can take it for the whole line. A segment that the departure does not have, an empty range of segments and a seat that is not on its map are refused.

States and trace:

- [ ] AC-11: Every transition in the table of [coach.md](../domain/coach.md) works, and every other pair of states is refused with `transition_refused` and changes nothing. A device cannot sell a seat allotted to another device. A block without a reason is refused, and so is every release by an employee without one; a customer who leaves a hold needs none.
- [ ] AC-12: Every claim, change and release leaves one line with from, to, time, person, channel and, where required, the reason. The role of the server cannot edit or delete such a line.

Always:

- [ ] AC-13: For at least 1,000 random sequences of claims, changes, releases and ended countdowns on a small coach, part of them simultaneous: at no moment do two valid claims overlap, a claim succeeds exactly when a simple model says that all its seats are free, and a refused one changes nothing. Simultaneous claims are compared with every order in which they could have run. A failure prints the shortest sequence that causes it.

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

**Who may end what.** `payment_submitted` and `allotted` never end by themselves (COACH-3, COACH-20), so the maker `system` can neither sell nor release them, and only the device that holds an allotted seat, or an employee, gives it back. The spec said this only for the sale; it is now in its point 4.

**Order.** Tables and rights with the tests that use the database alone; claiming; change and release; repetition; random sequences.

**What could go wrong.**

- Seats: two winners (constraint, AC-1, AC-2); one of two seats taken (AC-3, AC-4); an old hold that comes back over the new owner (AC-6); a clock read too early (AC-8); a time cut to milliseconds by JavaScript, which would lie before the release of the same millisecond (the time stays in the database's own form).
- Payments: a declared payment that runs out (constraint, AC-7) or that a program cancels (AC-11).
- Repetition: a repeated confirmation that looks like an error (AC-5).
- Privacy: only IDs are stored.

**Undo.** Nothing calls this part and no real seat exists, so reverting the pull request is enough for the code. The tables would stay behind empty; a new migration can remove them.
