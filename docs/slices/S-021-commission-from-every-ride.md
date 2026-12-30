# S-021: Every ride shows what we take, and never takes more

- **Status:** building
- **Milestone:** M1.3
- **Features:** F043, F045, F012, F078
- **Rules:** CAP-11 to CAP-14, CAP-16, CAP-17, MON-4, MON-5, MON-10, MON-13, MON-19, RIDE-25
- **Tier:** T0
- **Spec:** [M1.3](../specs/M1.3-balance-and-commission.md), sentences 10 to 17 of what the tests prove
- **Depends on:** S-020

## Result

Before he accepts, Ahmad reads what stays with him. Afterwards exactly that was deducted, he can open the calculation, and he sees what he earned. The owner sets rate, caps, margin and the free period.

## Acceptance criteria

- [ ] AC-1: Given 10% and caps of 100, 200 and 3,750 SYP, a ride of 150 costs 15, one of 1,200 costs 100. After 192 on a day a ride of 150 costs 8 and the next one nothing; the same at the cap of the month.
- [ ] AC-2: Given an accepted ride, the deduction equals what the offer showed while the price stays, also when midnight, before or after the acceptance, or new terms come in between. A new destination shows the new deduction with the new price.
- [ ] AC-3: Given a failure while a ride ends, neither state nor cash nor commission is saved, and the database refuses a completed ride without its commission. Given a ride that ended without internet and is sent several times, one commission.
- [ ] AC-4: Given thousands of random rides, withdrawals and changes of terms, no cap of a ride's own terms is exceeded, none is below zero, and every balance equals its lines.
- [ ] AC-5: Given a ride that was stopped midway because the customer wanted out, the commission follows the lower price. Cancelled, no-show and broken down: none.
- [ ] AC-6: Given waived terms, nothing is posted, and «رصيدي» shows the sum it would have been, never above the caps. A ride ordered before the end of the free period stays free.
- [ ] AC-7: Given terms that cost more, the database refuses a start in less than 7 days, and a free period that ends before the latest end ever announced, also after that was taken back. A smaller margin counts as costing more. Captains read old and new until the start. Terms that cost less start at once. After an announcement was taken back nobody reads it any more.
- [ ] AC-8: Given −199 SYP, offers come; given −200, none and the app says why; after a top-up of 10, they come at once. An open offer and a running ride are never stopped.
- [ ] AC-9: Given a balance for 2 rides or fewer, below zero and at the margin, the app warns each time in its own words.
- [ ] AC-10: Given a day, week or month, also an earlier one, «دخلي» and the rides listed under it equal the rides and the ledger, with a week from Saturday and Syrian days.
- [ ] AC-11: Given a session that is not the owner's, terms and shares cannot be changed.
- [ ] AC-12: Given the receipt of a ride that ended without internet, it says that commission and balance come later, and shows them afterwards.
- [ ] AC-13: Given captains who are paused, below zero or low, the panel finds and filters them, and whoever needs attention stands first.
- [ ] AC-14: Every screen of the drawing for this, in app and panel, by day and night, on a small phone with the largest text, without internet too.

## Out of scope

- «أخبر نوينا» on the receipt, and giving a commission back: S-022.

## Notes

- With a walk on the owner's phone (D-061): offer, ride and receipt with a commission, the pause and its end, a ride that ends without internet.
- The migration starts with waived terms without an end, so that merged tests and invented rides cost nothing. The invented data of `pnpm play` sets an end.
- **Decided by the owner on 2026-12-30:** S-020 was merged before it was tried on their phone. Its trial happens together with the one of this slice, so the walk covers both: the points above, and what S-020 still waits for (its AC-7 and AC-14, and "The walk has to show" in [its notes](S-020-top-up-at-an-agent.md)). This pull request is opened without auto-merge until that walk has been done.

- Acceptance tests of the server written before the code: `acbe3cc`. All eight files failed, because there were no commission terms.
- Acceptance tests of the captain app written before its screens: `c71649f`. All 46 failed, because no page spoke of a commission.
- Acceptance tests of the panel written before its pages: `cd255ce`. All 10 failed, because nothing there spoke of terms, a free period or states.
- Tests of the server corrected afterwards, each in the commit after the first one. None lets anything through that the first version stopped, except the last one:
  - A helper raised prices "now", which the server refuses (PRICE rules). It now announces them and moves the clock of the row.
  - `ride.test.ts` and `earnings.test.ts` forgot that a captain at −200 is paused (AC-8). They now use a margin that nobody reaches.
  - `pause.test.ts` used the ID of the ride as the key of an entry by hand, which is the key of its commission, and forgot the cap of the day. It now waits a day.
  - Orders that nobody took rang for the captain of the next test. They are cleared.
  - Two of the captain app: one looked for the name of a place after the sign-out, but the public landmarks stay on the phone, so it now looks for the earnings themselves; the other measured a chip of which its own press had scrolled a half out of view.
  - One of S-020 in the panel expected «يكفي» while nothing is taken, where the approved drawing says «مجاني». It now begins with a commission.
  - `always.test.ts` compared the receipt on the phone also when the phone shows another ride, because the test had put the moments of this one back. It now compares only when this ride is shown, and counts that this happened more than 500 times. The ledger is compared for every ride, as before.

### Plan (2026-12-30)

**Data and what the database refuses by itself** (migration 0015, which only adds)

- `commission_terms`, a line of time like `setting_changes`: whoever starts last counts. A trigger reads the clock itself. It refuses a start in the past, terms that cost more than the ones just before them with less than 7 days of notice, an end of the free period before the latest end ever announced, and every change except taking back before the start. It looks again at all that wait whenever one is added or taken back, because each of these changes what stands "just before" another one.
- `ride_quotes.terms_id`, filled by a trigger. The server has no right to write it. Empty only on quotes from before this migration, which cost nothing.
- `ride_offers`: Syrian day, room of the day and of the month, filled by a trigger too.
- `ride_commissions`: made by the step to `accepted`, gone with a withdrawal, and filled with the price and the deduction by the step to `completed`. All by triggers, so no path of the server can forget it.
- One function of the database says what a price costs under a rate, a cap and two rooms. The offer, the ride, the receipt and the saved deduction use it. The ledger's function works it out a second time, and a deferred trigger compares the saved deduction with the entry when the transaction ends.
- The key of the entry is the ride, so the ledger's own unique key refuses a second commission.

**Order of the locks:** nothing new. Ride, offer, `captain_work`, `captains`, then the ledger. The rooms are read while an offer is saved, behind the lock of its captain; no commission can be on its way then, because the captain has no ride.

**Compared:** working out rooms and deductions in the server, or in the database. The database: three places have to show the same number that is saved later, and a mistake in one of them would break a promise to a captain. Terms as rows that hold everything, or rate and free period apart: rows that hold everything (spec), so that a ride points at one row. The server then writes the line of time anew when either changes.

**What could go wrong:** a commission twice or not at all (key, deferred trigger, five times the same request); an offer that promises another amount than is taken (one function, midnight and new terms tested in between); a cap passed by rides that end late (the day of the offer everywhere); captains paused by mistake (only by a deduction at the margin, never while it is free); costlier terms in secret (7 days, in the database); merged tests that know no commission (the migration starts free, and every new field for phones is optional).

**How to undo:** the owner makes it free again at once, on «العمولة والحدود», which takes effect with the next quote. The server before this one does not run with the new trigger, because it ends rides without an entry; as long as the terms are waived it does, and saves the same.

**Order:** tests of the server, server, one ride with a commission through every layer, then app and panel with their tests first, reviews, the full check.
