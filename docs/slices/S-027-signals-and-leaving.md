# S-027: The team sees who cheats, and whoever wants to leave deletes the account

- **Status:** ready
- **Milestone:** M1.4
- **Features:** F018, F081
- **Rules:** RIDE-41, CAP-22, CAP-25, MON-12, INV-4, INV-9, INV-10, INV-12, D-066, D-077, D-079, D-080
- **Tier:** T0
- **Spec:** [M1.4](../specs/M1.4-safety-and-trust.md), sentences 24 to 29 of what the tests prove
- **Depends on:** S-026

## Result

The team sees patterns of fraud with their evidence and decides, and can suspend a customer or end the session of a lost phone. A customer or captain deletes the account in the app: name, number, photo, places and papers are gone; rides and ledger stay without a name.

## Acceptance criteria

- [ ] AC-1: Given each of the six patterns, a signal appears within an hour with its evidence; given the same just below its threshold, none. A closed one returns only with new evidence.
- [ ] AC-2: Given any signal or average, requests, their order and accounts stay as they are until a person decides.
- [ ] AC-3: Given places that were kept after a cancellation, they are gone within the hour, and three drives within 14 days still make a signal. None is kept of a captain who is off work.
- [ ] AC-4: Given a suspended customer, an order is refused also from outside the page, the running ride ends normally, and reading, writing, calling the team work. The reason is read as written.
- [ ] AC-5: Given «ضاع هاتفه», the old phone is out with its next request, and the log says who did it.
- [ ] AC-6: Given support, it can suspend customers and no captain; given the captain reviewer, the other way round.
- [ ] AC-7: Given a deletion, a search through every column of the database finds neither name nor number, except the number in the lists of sign-in codes for two days and texts that somebody else wrote. The test reads the list of tables from the database, so that a table added later is searched too.
- [ ] AC-8: Given a deletion, all balances and sums are the same as before, rides and receipts of the other side open, and «كابتن سابق» or «زبون سابق» stands there.
- [ ] AC-9: Given a captain whose last ride ended 6 days ago, the deletion is refused with the day from which it works. Given a running ride, an open complaint, alarm, hand-over or waiting correction, the deletion is refused and says which. An order and a deletion at the same moment: one of them wins, never both.
- [ ] AC-10: Given a captain who paid in 260 and got 52 as a gift, the account can be deleted only after 260 were paid out and confirmed. Given one who owes 80, it can be deleted and the debt stays in the ledger.
- [ ] AC-11: Given a discount, the sheet names it; after the deletion it stands on the account for lapsed discounts, and nobody can use it.
- [ ] AC-12: Given a suspended customer who deletes and returns with the same number within a year, the account is suspended with the old reason; after the year, or with another number, it is an ordinary one. Deleting again does not extend the year. An application as a captain with that number shows the reason to the reviewer.
- [ ] AC-13: Given the kept fingerprint and a copy of the database, without the secret of the server the number cannot be found by trying all numbers.
- [ ] AC-14: Given one number with an account as customer and as captain, deleting one leaves the other as it was. Given files, live connections and links of that person, pictures are gone, the phone is signed out and a shared link opens nothing.
- [ ] AC-15: Given a deletion that breaks off halfway or is sent twice, everything or nothing has happened, and the phone reads which.
- [ ] AC-16: «ماذا نحفظ ولماذا» says what is kept and how long, the version of the consent has risen, and whoever agreed to the old one is asked again.
- [ ] AC-17: Every screen of the drawings for this, by day and night, on a small phone with the largest text.

## Merged tests that change

Proposed on 2026-12-31, not approved yet.

- `apps/admin/acceptance/frame.spec.ts`, «AC-5 support» and «AC-5 captainReviewer»: one entry more in both menus, «الإشارات» (`readSignals`). The reviewer sees «الكباتن» alone today. The accountant stays as is. It lets nothing more through.

The tests of the consent, whose version rises (AC-16), are looked at when S-026 has merged.

## Out of scope

- Automatic suspension: decided against (D-080).
- Erasing people from backups: M1.6.
- Bookings (phase 2) will block a deletion like a ride.

## Notes

- Two parts that work, in this order: signals and suspension, then deletion. Commit and review them one after the other.
- The thresholds are proposals. Each needs an invented story in the test data, one above and one below.
- If calls (S-025) come later than this slice, they bring their own tables into the deletion; the test of AC-7 finds them if that is forgotten.
- Closes the row of S-009 in the [backlog](../backlog.md).
- Before the first real person, L-09 has to confirm what stays.
