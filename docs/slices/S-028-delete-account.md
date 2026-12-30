# S-028: Whoever wants to leave deletes the account

- **Status:** draft
- **Milestone:** M1.4
- **Features:** F018
- **Rules:** RIDE-41, CAP-25, MON-12, INV-4, INV-10, INV-12, D-066, D-077, D-079
- **Tier:** T0
- **Spec:** [M1.4](../specs/M1.4-safety-and-trust.md), sentences 26 to 29 of what the tests prove
- **Depends on:** S-027

## Result

A customer or captain deletes the account in the app. Name, number, photo, places and papers are gone; rides and ledger stay without a name.

## Acceptance criteria

- [ ] AC-1: Given a deletion, a search through every column of the database finds neither name nor number, except the number in the lists of sign-in codes for two days and texts that somebody else wrote. The test reads the list of tables from the database, so that a table added later is searched too.
- [ ] AC-2: Given a deletion, all balances and sums are the same as before, rides and receipts of the other side open, and «كابتن سابق» or «زبون سابق» stands there.
- [ ] AC-3: Given a captain whose last ride ended 6 days ago, the deletion is refused with the day from which it works. Given a running ride, an open complaint, alarm, hand-over or waiting correction, the deletion is refused and says which. An order and a deletion at the same moment: one of them wins, never both.
- [ ] AC-4: Given a captain who paid in 260 and got 52 as a gift, the account can be deleted only after 260 were paid out and confirmed. Given one who owes 80, it can be deleted and the debt stays in the ledger.
- [ ] AC-5: Given a discount, the sheet names it; after the deletion it stands on the account for lapsed discounts, and nobody can use it.
- [ ] AC-6: Given a suspended customer who deletes and returns with the same number within a year, the account is suspended with the old reason; after the year, or with another number, it is an ordinary one. Deleting again does not extend the year. An application as a captain with that number shows the reason to the reviewer.
- [ ] AC-7: Given the kept fingerprint and a copy of the database, without the secret of the server the number cannot be found by trying all numbers.
- [ ] AC-8: Given one number with an account as customer and as captain, deleting one leaves the other as it was. Given files, live connections and links of that person, pictures are gone, the phone is signed out and a shared link opens nothing.
- [ ] AC-9: Given a deletion that breaks off halfway or is sent twice, everything or nothing has happened, and the phone reads which.
- [ ] AC-10: «ماذا نحفظ ولماذا» says what is kept and how long, the version of the consent has risen, and whoever agreed to the old one is asked again.
- [ ] AC-11: Every screen of the drawing for this, by day and night, on a small phone with the largest text.

## Out of scope

- Erasing people from backups: M1.6.
- Bookings (phase 2) will block a deletion like a ride.

## Notes

- Closes the row of S-009 in the [backlog](../backlog.md).
- Before the first real person, L-09 has to confirm what stays.
