# S-022: The team puts a mistake right, and nobody does it alone

- **Status:** merged
- **Milestone:** M1.3
- **Features:** F043, F078, F012
- **Rules:** CAP-14, CAP-25, MON-10, MON-12, MON-13, MON-15, MON-18, MON-19, INV-9
- **Tier:** T0
- **Spec:** [M1.3](../specs/M1.3-balance-and-commission.md), sentences 18 to 22 of what the tests prove
- **Depends on:** S-021

## Result

When a customer did not pay, a top-up was wrong or we deducted by mistake, the captain gets it back with a line and a reason. Whoever leaves takes their remaining balance home in cash.

## Acceptance criteria

- [x] AC-1: Given a customer who paid 100 of 150, the commission of 15 is taken. After the report and the team's yes it comes back once, with a reason; after a no the captain reads the words. The ride and the customer's receipt stay. *`reports.test.ts`, `corrections.spec.ts`, `corrections_test.dart`.*
- [x] AC-2: Given a second report on a ride, one after 48 hours, one on another captain's ride or two decisions at once, only the first valid one counts. A yes above the limit of the person waits for the second one, and the captain reads the answer only then. *`reports.test.ts` (two decisions sent at the same moment too), `corrections_test.dart`.*
- [x] AC-3: Given a person who added 150 to a captain today, another 60 waits for a second person. The one who asked cannot approve it, the owner neither, and maker and approver come from the sessions. *`second-person.test.ts`, `corrections.spec.ts`.*
- [x] AC-4: Given two approvals, or an approval together with a withdrawal, one counts. *`second-person.test.ts` (sent at the same moment), `corrections.spec.ts` (a colleague who was faster).*
- [x] AC-5: Given a top-up that was wrong, taking it back leaves both accounts as if it had not been, the share included, with a new line in each. A second time is refused, and so is a top-up that was paid out since. A wrong settlement or payout is taken back in the same way, and «النقد في المكتب اليوم» follows. *`taking-back.test.ts`, `corrections.spec.ts` of the panel and of the agent's page.*
- [x] AC-6: Given a ride with a mark, its commission can be given back with a reason, once, also when a report on it exists; whichever is posted first closes the other. The ride in «رحلاتي» carries the state of its report. *`second-person.test.ts`, `corrections.spec.ts`, `corrections_test.dart`.*
- [x] AC-7: Given a captain who topped up 300, got 50 as a gift and then paid 100 commission, at most 250 can be returned; one who topped up 300, paid 300 and then got 200 as a gift gets nothing back. The balance falls only after the captain confirmed, and is checked again then. *`payout.test.ts`, `corrections.spec.ts`, `corrections_test.dart`.*
- [x] AC-8: Given support, they correct and decide reports, but approve nothing, return nothing and see no agent. *`who.test.ts`, `corrections.spec.ts`.*
- [x] AC-9: Every action has a line in the log with who, what and why, and the captain sees the reason and the first name, as drawn. *`who.test.ts`, `corrections.spec.ts`, `corrections_test.dart`.*
- [x] AC-10: Every screen of the drawing for this, in app and panel, by day and night, on a small phone with the largest text, without internet too. *(Panel, page of the agent, and the captain app on a real phone on 2026-12-31, in the walk of [S-025](S-025-call-in-the-app.md).)*

## Out of scope

- What Nawaina pays beyond the commission (F105): second stage.

## Notes

- With a walk on the owner's phone (D-061): report, answer, and the confirmation of returned cash.
- It closes two rows of the backlog: maker and approver from the sessions (S-004), and what the staff can do with a marked ride (D-057).

### Plan (T0, written before the code)

**Data.** One migration, 0016. `non_payment_reports` and `corrections` as the spec has them; `cash_handovers` gets the kind `payout`, which has a captain and no agent; the ledger gets the entry kind `payout`. Nothing that exists changes its meaning, so the server before this one goes on working with it.

- A correction is the source of its entries, and at the end of the transaction a posted one has exactly the entries that it says, another one none (deferred trigger from both sides, like hand-overs in 0014).
- Whether a correction is posted at once or waits is decided by `post_ledger_entry` alone: the request tries to post without a second person, and on `second_person_required` everything goes back to a savepoint and the correction waits. So no second calculation of the limit can disagree with the first.
- One waiting or posted correction per hand-over and per ride (partial unique indexes); the approver is not the one who asked (check constraint, and MON-15 in the ledger).
- What may be paid out is one function of the database, worked out from the lines in their order. It is asked when a payout is written, and again behind the lock of the balance when the captain confirms.

**Order.** Migration and ledger; server; `pnpm generate`; one path through the running server; captain app; panel and the agent's page; walks; reviews.

**What could go wrong.**

| Danger | What stops it |
| --- | --- |
| A commission comes back twice: by a report, from the ride and by two people at once | one reversal per entry in the ledger, one open correction per ride, and whichever is posted first closes the other in the same transaction |
| One person moves more than the limit in small steps, or by taking back a top-up with its share | the ledger counts per person, account and Syrian day; entries that belong together are tried together |
| A gift is paid out as cash | a payout takes only from the part that was paid in |
| Cash leaves twice, or after the balance fell | one waiting hand-over per captain, and the comparison behind the lock |
| A captain reads more than they should | reason and first names only; the number of a customer is shown on request and written into the log |
| Two orders of locks | report, correction, hand-over, ledger, everywhere |

**Two ways that were compared.** For what may be paid out: a stored pair of columns beside each balance, or working it out from the lines. The pair is faster and a second truth that can drift; the lines are read once per page of a captain and once per payout, and a captain has a few thousand of them in a year. The lines win; a stored pair can be added later without changing a rule.

**Undo.** The migration only adds. Before a payout or a correction was made, the server of S-021 runs on it unchanged. After that the entries stay, because the ledger is never rewritten, and only the pages that make new ones go.

### What the next session should know

- **Merged before the walk, by the owner's decision of 2026-12-30.** It is an exception for this slice; the order of D-061 stays for the others. What the captain app has instead until then: its widget tests and the phones of GitHub. A fault that the walk finds is repaired in a pull request of its own.
- **AC-10 was open until the walk on a real phone** (D-061), which was done on 2026-12-31 with [S-025](S-025-call-in-the-app.md). It had to show: a customer who paid less, from the receipt to «وصلنا بلاغك»; the answer, a yes and a no, on «رحلاتي» and «رصيدي»; cash that goes back, confirmed, and one that the office took back; the same without internet. `pnpm try correct` and `pnpm try team yes | no | payout <pounds> | cancel` are written for it and **have never run**, because no phone was at hand. Panel and agent's page are done: `corrections.spec.ts` of both by day and night, on 360 pixels, offline, also with a processor eight times slower, pictures of every state beside the drawing, and a walk through the running applications.
- Acceptance tests written before the code: `3084717`. 39 of 40 failed on the server (the nightly check already passed), and all of the panel, the agent's page and the captain app.
- Tests corrected afterwards. None lets more through:
  - Panel: a hidden number keeps its last three digits, so the test looks for `+963` with a digit behind it; an entry of the menu is a button; the line of a settlement is called «تسليم إلى نوينا».
  - Captain app: the button without internet reads «ينتظر الإنترنت», an amount that is too high «اكتب أقل من السعر»; the tests wait until a sheet has risen, and 9 seconds for an answer off work. The words for a report that is too late no longer name 48 hours, because that is a setting.
  - Server: the token of a customer gets 404 on the captain's address, as everywhere; a ride is compared without the clock of its page.
  - After the critic, words of the panel changed and the tests with them: «بطلب من», «اطلب الموافقة», «تصحيحات تنتظر موافقة ثانية», the kind of a correction in the log.
- Tests added after the reviews: a commission that comes back after a no, the sum of a day with a report in it, a top-up of 200 whose share needs the second person, a balance that fell while the captain counted, an accountant who may not correct, a request that a report closes, and the sum of a day whose only top-up was taken back while the page was open.
- **Changed with the owner's approval on 2026-12-30 (D-040):** two tests that are on `main`, because support now has «المال» with the decisions alone (AC-8). In `frame.spec.ts` (AC-5) the row of support names that entry; the log stays closed. In `money.spec.ts` (AC-10) support sees the decisions and «رصيده» of a captain, and neither sums, agents, settings nor the cash of the office. The owner also allowed a change in `office.test.ts`; it was not needed, because support reads a balance at an address of its own.
- **A third test of `main` was changed with the owner's approval on 2026-12-30:** `joining_test.dart` (AC-13 of S-017, the walk through every page). It failed once on GitHub, because it pressed the row of a picture that had reached the server while the phone still said «نرسلها», when the row cannot be pressed. It now waits for the end of that. Seen by making that moment three seconds long: the old test fails in the same way, the new one passes. It lets nothing more through.
- **The spec was changed in this branch, and the owner agreed on 2026-12-30** to the two sentences that carry meaning: the button for a correction that needs the second person reads «اطلب الموافقة» instead of «سجّله», and a ride without a mark gives its commission back only through a report that waits for its decision. Three others only describe what was built: the card above the ticket, `refundable` for a payout, `changeMoney` for taking a hand-over back.
- The second look at the fixes found two more, both repaired with a test: a report on a ride whose commission had already come back read as answered, and hid the words of a no; and on lines of an older page the panel did not announce the second person after the same person had corrected something since. Still open there: when the limit is reached only on the account of the agent, through its share, and only by corrections made after that page was read, the panel announces it after the press instead of before. The server decides rightly in every case.
- **Different from the drawing:**
  - The card «لم يدفع كاملًا؟» and its answer stand above the ticket of the receipt. Below it, at 360 × 640, the fixed buttons covered «أخبر نوينا», and at the largest text the whole card.
  - «طلبته دعاء» became «بطلب من دعاء», which fits everybody. «تصحيحات فوق 200» became «تصحيحات تنتظر موافقة ثانية», because 60 after 150, and a top-up of 200 with its share, wait too.
  - When more cash left the box than came in, the page says so instead of a sum below zero.
- Added without being asked, because a state was otherwise without words: a refused request stays with the one who asked for a day; a hand-over that ended because the account changed says so on both sides; a report that joins the waiting correction of a colleague; «تأكدنا من بلاغك» when nothing had been taken.
- A report that waits for the second person goes back to «sent» when that person refuses, and can be decided again. The captain reads nothing of it.
- Settings of this slice that are proposals and can be changed without code: `nonPaymentHours` (48) and `manualEntryLimit` (200 SYP).
- An app that is older than this slice would show a payout as the question about a top-up. No app has been given to anybody yet.
