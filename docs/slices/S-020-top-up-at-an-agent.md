# S-020: A captain tops up at a shop, and the shop hands the cash over

- **Status:** draft
- **Milestone:** M1.3
- **Features:** F044, and the statement of F043
- **Rules:** CAP-10, CAP-14, CAP-15, CAP-19, MON-2, MON-3, MON-10 to MON-14, MON-16 to MON-18, INV-9, INV-11
- **Tier:** T0
- **Spec:** [M1.3](../specs/M1.3-balance-and-commission.md), sentences 1 to 9 of what the tests prove
- **Depends on:** S-018

## Result

Ahmad gives Maher cash, confirms it on his phone and has it in his balance. Maher sees what he owes, and hands it over to the office with a confirmation of his own.

## Acceptance criteria

- [ ] AC-1: Given an agent who was added in the panel, they sign in on the web page with number and code. A number that is no agent gets no message, and a stopped agent gets in but cannot top up.
- [ ] AC-2: Given a captain's number, the agent sees name, car and plate; given another number, that nobody has it. The 61st look of a Syrian day is refused, and each look is stored.
- [ ] AC-3: Given a top-up of 1,000 SYP, nothing is in the ledger until the captain confirms. Then the balance is 1,000 higher and the agent owes 980, with an own share of 0% 1,000.
- [ ] AC-4: Given a refusal, a cancellation or 15 minutes, nothing was posted and both read what to do with the cash. An answer after that is refused with `handover_over`, also after a standstill of the server.
- [ ] AC-5: Given 50 confirmations at once, or a confirmation together with a cancellation, one counts. The database refuses a second waiting hand-over of the same captain, a confirmed one without its entries, a top-up between the same phone number, and a settlement of our office written by its own member of the team.
- [ ] AC-6: Given a lost answer on either phone, repeating the request shows the result and posts nothing new.
- [ ] AC-7: Given an offer, a ride or a receipt on the captain's phone, the question does not cover it and the yellow line shows it afterwards.
- [ ] AC-8: Given a settlement, what the agent owes falls only after the agent confirmed. More than is owed is refused, also when the debt fell while the settlement waited, and a part is possible.
- [ ] AC-9: Given a new share for everybody or for one agent, earlier and waiting top-ups keep theirs.
- [ ] AC-10: Given another person's session or a role without the permission, balances, statements and hand-overs are refused below the screens.
- [ ] AC-11: Given at least 10 SYP that are still owed from a top-up older than 7 days, the panel marks the agent, also after a part was handed over. The page «المال» shows sums that equal the ledger, and the result of its daily check. «النقد في المكتب اليوم» equals the settlements confirmed on this Syrian day.
- [ ] AC-12: Given `topUpsOpen` off, no top-up can be written, and both pages say it. Only the owner switches it, in the panel. Turning it off, or stopping an agent, cancels the top-ups that wait, also against a confirmation at the same moment.
- [ ] AC-13: Given an agent's hours and closed day, the captain reads «مفتوح حتى …» or when it opens, right at both limits and on the closed day, and calls the shop from there.
- [ ] AC-14: Every screen of the drawing for this, in app, agent's page and panel, by day and night, on a small phone with the largest text, without internet too.

## Out of scope

- Any deduction from a ride, warnings and the pause: S-021. Until then «رصيدي» shows no caps.
- Returning a balance, corrections, taking back a top-up: S-022. The panel shows no button for them yet.

## Notes

- With a walk on the owner's phone (D-061): the question while the app is open, over a ride, and without internet.
- `apps/agent` is new: it has to join `pnpm start`, `pnpm check`, `scripts/parts.mjs` and `scripts/changes.mjs`, which are T0 themselves.
- The drawing's wallet becomes an icon of the system.
