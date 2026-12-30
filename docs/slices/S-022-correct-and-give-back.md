# S-022: The team puts a mistake right, and nobody does it alone

- **Status:** ready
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
