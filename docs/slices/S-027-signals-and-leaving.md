# S-027: The team sees who cheats, and whoever wants to leave deletes the account

- **Status:** merged
- **Milestone:** M1.4
- **Features:** F018, F081
- **Rules:** RIDE-41, CAP-22, CAP-25, MON-12, INV-4, INV-9, INV-10, INV-12, D-066, D-077, D-079, D-080
- **Tier:** T0
- **Spec:** [M1.4](../specs/M1.4-safety-and-trust.md), sentences 24 to 29 of what the tests prove
- **Depends on:** S-026

## Result

The team sees patterns of fraud with their evidence and decides, and can suspend a customer or end the session of a lost phone. A customer or captain deletes the account in the app: name, number, photo, places and papers are gone; rides and ledger stay without a name.

## Acceptance criteria

- [x] AC-1: Given each of the six patterns, a signal appears within an hour with its evidence; given the same just below its threshold, none. A closed one returns only with new evidence. *(`patterns.test.ts`, each pattern with one above and one below its threshold)*
- [x] AC-2: Given any signal or average, requests, their order and accounts stay as they are until a person decides. *(`patterns.test.ts`, `places.test.ts`)*
- [x] AC-3: Given places that were kept after a cancellation, they are gone within the hour, and three drives within 14 days still make a signal. None is kept of a captain who is off work. *(`places.test.ts`. No place is kept at all: the metres are measured while each one arrives, which is stricter than asked)*
- [x] AC-4: Given a suspended customer, an order is refused also from outside the page, the running ride ends normally, and reading, writing, calling the team work. The reason is read as written. *(`suspension.test.ts`, also past our code in the database; `signals.spec.ts`, `leaving_test.dart`)*
- [x] AC-5: Given «ضاع هاتفه», the old phone is out with its next request, and the log says who did it. *(`suspension.test.ts`, `signals.spec.ts`)*
- [x] AC-6: Given support, it can suspend customers and no captain; given the captain reviewer, the other way round. *(`suspension.test.ts`, `signals.spec.ts`)*
- [x] AC-7: Given a deletion, a search through every column of the database finds neither name nor number, except the number in the lists of sign-in codes for two days and texts that somebody else wrote. The test reads the list of tables from the database, so that a table added later is searched too. *(`customer.test.ts`, `captain.test.ts`; the tables are read from the database)*
- [x] AC-8: Given a deletion, all balances and sums are the same as before, rides and receipts of the other side open, and «كابتن سابق» or «زبون سابق» stands there. *(`customer.test.ts`, `captain.test.ts`)*
- [x] AC-9: Given a captain whose last ride ended 6 days ago, the deletion is refused with the day from which it works. Within 24 hours after a ride with a captain it is refused for everybody with the same words, whether the other side has pressed the button or not (D-086). Given a running ride, an open complaint, own alarm, hand-over or waiting correction, the deletion is refused and says which. An order and a deletion at the same moment: one of them wins, never both. *(`customer.test.ts` with 12 pairs at the same moment and both orders forced, `captain.test.ts`, `leaving_test.dart`)*
- [x] AC-10: Given a captain who paid in 260 and got 52 as a gift, the account can be deleted only after 260 were paid out and confirmed. Given one who owes 80, it can be deleted and the debt stays in the ledger. *(`captain.test.ts`, `leaving_test.dart`)*
- [x] AC-11: Given a discount, the sheet names it; after the deletion it stands on the account for lapsed discounts, and nobody can use it. *(`customer.test.ts`, `leaving_test.dart`)*
- [x] AC-12: Given a suspended customer who deletes and returns with the same number within a year, the account is suspended with the old reason; after the year, or with another number, it is an ordinary one. Deleting again does not extend the year. An application as a captain with that number shows the reason to the reviewer. *(`comes-back.test.ts`, also with numbers that were changed before; `signals.spec.ts`)*
- [x] AC-13: Given the kept fingerprint and a copy of the database, without the secret of the server the number cannot be found by trying all numbers. *(`comes-back.test.ts`)*
- [x] AC-14: Given one number with an account as customer and as captain, deleting one leaves the other as it was. Given files, live connections and links of that person, pictures are gone, the phone is signed out and a shared link opens nothing. *(`customer.test.ts`, `captain.test.ts`, `leaving_test.dart`)*
- [x] AC-15: Given a deletion that breaks off halfway or is sent twice, everything or nothing has happened, and the phone reads which. *(`customer.test.ts`, `captain.test.ts`, `leaving_test.dart`)*
- [x] AC-16: «ماذا نحفظ ولماذا» says what is kept and how long, the version of the consent has risen, and whoever agreed to the old one is asked again. *(`customer.test.ts`, `leaving_test.dart`, `sign_in_test.dart`)*
- [x] AC-17: Every screen of the drawings for this, by day and night, on a small phone with the largest text. *(`leaving_test.dart`, `films_leaving_test.dart`, `leaving_meets_test.dart`, `signals.spec.ts` and the pictures. Not tried on a phone: a row in the list of [S-025](S-025-call-in-the-app.md))*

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
- Corrected since, in one round after the reviews: the customers of `customer.test.ts` wait a day before they delete (D-086); the count of 12 decided races was always true and became two tests that force each order; the shared link is looked for in its table, because it has run out by then; the ride is moved back into today before the list is read.
- The walk in the running panel found what no test and no review saw: the file of any customer could show the suspension of another one, because `a is null or b` went into a join without parentheses. Kysely adds none around `sql`. AC-12 in `comes-back.test.ts` now reads the file of somebody else too.
- `apps/server/test/rides.test.ts` counts six invented customers more, whom `pnpm play` makes for the signals.
- Two parts that work, in this order: signals and suspension, then deletion. Commit and review them one after the other.
- The thresholds are proposals. Each needs an invented story in the test data, one above and one below.
- If calls (S-025) come later than this slice, they bring their own tables into the deletion; the test of AC-7 finds them if that is forgotten.
- A race that only a cold server showed, about once in four starts: a message to the team that met the deletion was refused by the database, and the server answered 500, because this one place did not expect a refusal. The common filter now understands every refusal of the database (`refusedByDatabase`).
- An alarm of the other side blocked a deletion with words that stood nowhere else, so they gave away that somebody had pressed. Now everybody waits 24 hours (D-086). The day is a constant in `what_blocks_a_deletion`, not a setting. The sentence says until when; the drawing had «جرّب بعد قليل».
- A suspension stays on every number of the account: on the one it had when it was deleted, and on each that a suspended customer had before changing it. It comes back with a sign-up and with «غيّر رقمك». When the team gives the account back, all of them are free, and so is an open account that was suspended only because it has one of them. The year of a number starts when the account loses it. Giving back whoever has one of these numbers now frees the others too.
- When one of several accounts on a phone is deleted, a closed signal about that phone can come once more, because the mark goes from the old signal.
- The phone of somebody who applies as a captain on it is marked, too. The mark waits with the session and moves to the captain with it.
- What is driven off work counts for nothing: whoever stops working is not looked after any more for that ride.
- Own cash of a captain below a whole ten is named as that, and lost with the account; it was called a gift before.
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
