# S-027: The team sees who cheats, and whoever wants to leave deletes the account

- **Status:** building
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

Approved by the owner on 2026-12-31.

- `apps/admin/acceptance/frame.spec.ts`, «AC-5 support» and «AC-5 captainReviewer»: one entry more in both menus, «الإشارات» (`readSignals`). The reviewer sees «الكباتن» alone today. The accountant stays as is. It lets nothing more through.

Approved by the owner on 2026-12-31, when the slice began:

- `apps/admin/acceptance/frame.spec.ts`, «AC-5 support»: «الزبائن» as well, between «الرحلات» and «الكباتن», because the approved drawing has it in the menu and support finds there whom to suspend or whose phone was lost (`suspendCustomers`).
- `packages/mobile/acceptance/sign_in_test.dart`, the account of a new customer: the app sends the new version of the consent, 2026-12-31 instead of 2026-12-26 (AC-16).

## Out of scope

- Automatic suspension: decided against (D-080).
- Erasing people from backups: M1.6.
- Bookings (phase 2) will block a deletion like a ride.

## Notes

- Acceptance tests first: `d40da8d`. Corrected since: `act` in `packages/test-environment/acceptance/rides.ts` threw away the reason with which a captain gives a ride back, so the test of «a dangerous area does not count» sent none. No expectation changed.
- Corrected since, second one: in `apps/server/acceptance/leaving/captain.test.ts` a captain who left and asks for a code hears 403 `not_a_captain` while joining is closed, like every other number that belongs to no captain. The test expected a code. No criterion changed.
- Two parts that work, in this order: signals and suspension, then deletion. Commit and review them one after the other.
- The thresholds are proposals. Each needs an invented story in the test data, one above and one below.
- If calls (S-025) come later than this slice, they bring their own tables into the deletion; the test of AC-7 finds them if that is forgotten.
- A race that only a cold server showed, about once in four starts: a message to the team that met the deletion was refused by the database, and the server answered 500, because this one place did not expect a refusal. The common filter now understands every refusal of the database (`refusedByDatabase`).
- An alarm of the other side that is still open blocks a deletion too, but the phone reads only «something about your last ride»: nobody learns from us that the other one pressed.
- What the person wrote in a complaint, about a lost thing or in an appeal becomes «حُذف النص مع الحساب.», because the row with its decision stays. Messages are removed, so their numbers have gaps.
- The phone's own name (`phoneId`) is asked for when the app starts, and nobody waits for it. A phone that never answered would otherwise have kept somebody from signing in.
- The sheet that asks for the consent again was not drawn. It stands over the first page alone, once each time the app starts, never during a ride.
- For trying: `pnpm play` makes three accounts on one phone, which is a signal, two on another, which is none, and a suspended customer. The other patterns have their stories in the tests alone.
- Closes the row of S-009 in the [backlog](../backlog.md).
- Before the first real person, L-09 has to confirm what stays.

### Plan (T0)

**Data and constraints.** Migration 0020, only added to:

- `signals` (one open per person and pattern by a partial unique index; the evidence is a copy, because the facts are erased), `signal_facts` (metres or speed, no place), `phone_marks`.
- No table for the places after a cancellation, although the first plan had two. A trigger compares each place with the destination while it arrives and writes down metres. What is never kept needs no erasing.
- `customer_suspensions`: one open per customer. A trigger on `rides` refuses the order, so no way into a ride can forget it.
- `suspended_numbers`: fingerprint, app, reason, until. One per fingerprint and app, and the first date stays.
- `customers` and `captains` get `gone_at`. Triggers refuse every new row of somebody who is gone, after waiting for the row of the person.
- Ledger: account `lapsed_discounts` and kind `discount_lapsed`. When a transaction ends, nobody who is gone holds a discount.

**What stays of the person**, the part that is hard to change later:

| | Remove the row and point rides and ledger at a common «nobody» | Empty the row in place (chosen) |
| --- | --- | --- |
| Ledger | the owner of accounts would have to change, and it is append-only (INV-4) | untouched, so every sum is the same by itself |
| Rides, ratings, complaints | every ended ride is rewritten, although it is locked | they keep a number that belongs to nobody |
| Two rides of the same former captain | cannot be told apart any more, so signals and disputes are lost | still one person, without a name |
| What can be forgotten | nothing in the row, much around it | a column that is added later; the test of AC-7 searches all of them |

The name of the emptied row is «زبون سابق» or «كابتن سابق», so every page, receipt and list says it without knowing about deletions.

**Order of the deletion.** The server holds the person like every other decision does (ride, offer, captain, customer), then calls one function of the database. It looks again at what stands in the way, marks the person as gone, moves the discount, empties the named columns and ends the sessions. The locks of ended rides, messages, alarms and complaints let go of exactly those columns, only to empty them, and only when the person is gone.

**What could go wrong.** Money: a discount or a paid-in balance that disappears (the function refuses above zero, and a deferred check wants the discount on the other account). Privacy: a request that is on its way writes a name after the deletion (the triggers wait for the row and refuse); a column that nobody thought of (AC-7). Fraud: whoever is suspended starts again with the same number (the kept fingerprint). An order and a deletion together (both want the row of the customer; the second one sees the first). The phone never hears that it worked (the session that asked stays, ended as `account_deleted`, for 30 days).

**Undo.** Reverting the merge takes the pages and requests away; the migration stays and hurts nothing. A deletion itself cannot be undone, not by us either, except from a backup.
