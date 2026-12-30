# S-022: The team puts a mistake right, and nobody does it alone

- **Status:** building
- **Milestone:** M1.3
- **Features:** F043, F078, F012
- **Rules:** CAP-14, CAP-25, MON-10, MON-12, MON-13, MON-15, MON-18, MON-19, INV-9
- **Tier:** T0
- **Spec:** [M1.3](../specs/M1.3-balance-and-commission.md), sentences 18 to 22 of what the tests prove
- **Depends on:** S-021

## Result

When a customer did not pay, a top-up was wrong or we deducted by mistake, the captain gets it back with a line and a reason. Whoever leaves takes their remaining balance home in cash.

## Acceptance criteria

- [ ] AC-1: Given a customer who paid 100 of 150, the commission of 15 is taken. After the report and the team's yes it comes back once, with a reason; after a no the captain reads the words. The ride and the customer's receipt stay.
- [ ] AC-2: Given a second report on a ride, one after 48 hours, one on another captain's ride or two decisions at once, only the first valid one counts. A yes above the limit of the person waits for the second one, and the captain reads the answer only then.
- [ ] AC-3: Given a person who added 150 to a captain today, another 60 waits for a second person. The one who asked cannot approve it, the owner neither, and maker and approver come from the sessions.
- [ ] AC-4: Given two approvals, or an approval together with a withdrawal, one counts.
- [ ] AC-5: Given a top-up that was wrong, taking it back leaves both accounts as if it had not been, the share included, with a new line in each. A second time is refused, and so is a top-up that was paid out since. A wrong settlement or payout is taken back in the same way, and «النقد في المكتب اليوم» follows.
- [ ] AC-6: Given a ride with a mark, its commission can be given back with a reason, once, also when a report on it exists; whichever is posted first closes the other. The ride in «رحلاتي» carries the state of its report.
- [ ] AC-7: Given a captain who topped up 300, got 50 as a gift and then paid 100 commission, at most 250 can be returned; one who topped up 300, paid 300 and then got 200 as a gift gets nothing back. The balance falls only after the captain confirmed, and is checked again then.
- [ ] AC-8: Given support, they correct and decide reports, but approve nothing, return nothing and see no agent.
- [ ] AC-9: Every action has a line in the log with who, what and why, and the captain sees the reason and the first name, as drawn.
- [ ] AC-10: Every screen of the drawing for this, in app and panel, by day and night, on a small phone with the largest text, without internet too.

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
