# S-021: Every ride shows what we take, and never takes more

- **Status:** ready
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
