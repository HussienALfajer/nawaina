# S-020: A captain tops up at a shop, and the shop hands the cash over

- **Status:** merged
- **Milestone:** M1.3
- **Features:** F044, and the statement of F043
- **Rules:** CAP-10, CAP-14, CAP-15, CAP-19, MON-2, MON-3, MON-10 to MON-14, MON-16 to MON-18, INV-9, INV-11
- **Tier:** T0
- **Spec:** [M1.3](../specs/M1.3-balance-and-commission.md), sentences 1 to 9 of what the tests prove
- **Depends on:** S-018

## Result

Ahmad gives Maher cash, confirms it on his phone and has it in his balance. Maher sees what he owes, and hands it over to the office with a confirmation of his own.

## Acceptance criteria

- [x] AC-1: Given an agent who was added in the panel, they sign in on the web page with number and code. A number that is no agent gets no message, and a stopped agent gets in but cannot top up. *Evidence: `agent.test.ts`, `top-up.spec.ts`, `money.spec.ts` (added in the panel, signs in at once).*
- [x] AC-2: Given a captain's number, the agent sees name, car and plate; given another number, that nobody has it. The 61st look of a Syrian day is refused, and each look is stored. *Evidence: `agent.test.ts` (also at midnight in Syria, and a lost answer), `top-up.spec.ts`.*
- [x] AC-3: Given a top-up of 1,000 SYP, nothing is in the ledger until the captain confirms. Then the balance is 1,000 higher and the agent owes 980, with an own share of 0% 1,000. *Evidence: `top-up.test.ts`, `top-up.spec.ts`, `money_test.dart`.*
- [x] AC-4: Given a refusal, a cancellation or 15 minutes, nothing was posted and both read what to do with the cash. An answer after that is refused with `handover_over`, also after a standstill of the server. *Evidence: `top-up.test.ts`, `together.test.ts` (standstill), `top-up.spec.ts`, `settlement.spec.ts`, `money.spec.ts`, `money_test.dart`.*
- [x] AC-5: Given 50 confirmations at once, or a confirmation together with a cancellation, one counts. The database refuses a second waiting hand-over of the same captain, a confirmed one without its entries, a top-up between the same phone number, and a settlement of our office written by its own member of the team. *Evidence: `together.test.ts`, in rounds and in the database alone; `money.spec.ts` for our own office.*
- [x] AC-6: Given a lost answer on either phone, repeating the request shows the result and posts nothing new. *Evidence: `top-up.test.ts`, `top-up.spec.ts`, `settlement.spec.ts`, `money.spec.ts`, `money_test.dart` (the same key once more).*
- [x] AC-7: Given an offer, a ride or a receipt on the captain's phone, the question does not cover it and the yellow line shows it afterwards. *Evidence: `money_test.dart` (offer, ride, receipt, three pages with the yellow line), and the walk on a real phone on 2026-12-30: an order came while the question was open, nothing lay over the offer, the way, the code, the cash or the receipt, and the yellow line stood on «العمل» afterwards and opened the question again.*
- [x] AC-8: Given a settlement, what the agent owes falls only after the agent confirmed. More than is owed is refused, also when the debt fell while the settlement waited, and a part is possible. *Evidence: `settlement.test.ts`, `settlement.spec.ts`, `money.spec.ts`.*
- [x] AC-9: Given a new share for everybody or for one agent, earlier and waiting top-ups keep theirs. *Evidence: `top-up.test.ts`, `money.spec.ts`.*
- [x] AC-10: Given another person's session or a role without the permission, balances, statements and hand-overs are refused below the screens. *Evidence: `office.test.ts`, `money.spec.ts`.*
- [x] AC-11: Given at least 10 SYP that are still owed from a top-up older than 7 days, the panel marks the agent, also after a part was handed over. The page «المال» shows sums that equal the ledger, and the result of its daily check. «النقد في المكتب اليوم» equals the settlements confirmed on this Syrian day. *Evidence: `settlement.test.ts`, `money.spec.ts` (also a check that found a difference).*
- [x] AC-12: Given `topUpsOpen` off, no top-up can be written, and both pages say it. Only the owner switches it, in the panel. Turning it off, or stopping an agent, cancels the top-ups that wait, also against a confirmation at the same moment. *Evidence: `office.test.ts`, `together.test.ts` (a yes at the same moment), `top-up.spec.ts`, `money.spec.ts`, `money_test.dart`.*
- [x] AC-13: Given an agent's hours and closed day, the captain reads «مفتوح حتى …» or when it opens, right at both limits and on the closed day, and calls the shop from there. *Evidence: `office.test.ts`, `money_test.dart` (both limits, the closed day, the call).*
- [x] AC-14: Every screen of the drawing for this, in app, agent's page and panel, by day and night, on a small phone with the largest text, without internet too. *Evidence: `money_test.dart`, `pages.spec.ts` and `money.spec.ts` (day, night, small, largest text, offline), every state looked at in pictures of 360 × 640, and the walk on a real phone on 2026-12-30 (below).*

## Out of scope

- Any deduction from a ride, warnings and the pause: S-021. Until then «رصيدي» shows no caps.
- Returning a balance, corrections, taking back a top-up: S-022. The panel shows no button for them yet.

## Notes

- With a walk on the owner's phone (D-061): the question while the app is open, over a ride, and without internet.
- `apps/agent` is new: it has to join `pnpm start`, `pnpm check`, `scripts/parts.mjs` and `scripts/changes.mjs`, which are T0 themselves.
- The drawing's wallet becomes an icon of the system.
- Commits, each group of tests seen failing first: server `293fe9c` (tests), `4b92308`; the agent's page `c7a3aef` (22 tests), `e42cc88`; the panel `57cb98a` (17), `c550972`; the captain app `156a61e` (31), `75f3641`; the fixes after the first reviews `33a2589`, after the second `db58f69`.
- **Decided on the way:** D-074, who may add an agent and change its number, share and member of the team.
- **Proposed, not decided:** `unconfirmedTopUpsPerHour`, 5. After so many top-ups that a captain refused or the shop cancelled, this shop waits up to an hour for this captain, and every other shop can go on. It does not stop a shop that lets each question run out: at 15 minutes each, five do not fit into an hour. Then the office stops the shop.
- **The spec changed with the build:** an agent has no field for a person; the ledger's function takes the flag `only_what_is_owed` instead of a number; D-074; the setting and its error code. The form offers all seven days as the closed one, the drawing only three.
- **More than the drawing has:** on the agent's page, a settlement that was put aside stays as a row, and a top-up that was refused, late or cancelled stays on the home page until it was read; the keypad offers «+» while it is empty; the phone field at the sign-in has no button for the country. In the captain app, «أكّدتها أنت» with its time, a button to call each shop, and a line for an empty list. The tab «العمولة والحدود» holds only the share and the switch until S-021.
- **Own acceptance tests that were corrected** before the merge, because they expected something that neither the spec nor the drawing says:
  - Server: AC-3 read only the last live message; AC-5 (yes against cancel) used one captain for all rounds and met the new limit.
  - Agent's page: the sheet of a line expected the plate of the captain, and expects the amount now (this one lets more through); spelling and spaces; a session that ended is noticed without a press; the lost answer blocks the live line earlier.
  - Panel: «المال» accepted «غير مطابق» as well as «مطابق» and is exact now; D-074 changed who adds a shop and one label; the wording of hours; choices pressed by their words.
  - Captain app: «أغلق» and «تسجيل الخروج» are the app's own words.
- `apps/admin/acceptance/frame.spec.ts` was on `main` and expected a menu without «المال» for the accountant. D-073 gives it to them. Changed with the owner's approval on 2026-12-30 (`46ffbd8`).
- **What the reviews found and no test had seen:** another amount could take the place of the one under the finger, in both apps; a balance that was read while news came missed its newest line; an old list of shops was shown as a new one. Each has a test now. The second round, on those fixes only, found that a captain whose yes had counted could read that the shop took it back, when the answer was lost and a newer top-up came: the phone asks again with the same key now, before it says how one ended.
- An amount field in a sheet of the panel pushed the sheet off the screen, because an `input` has a width of its own. `whole(page)` in `money.spec.ts` looks for it.
- `pnpm check` passed whole on `db58f69`: 689 tests of the server, 25 of the agent's page, 152 of the panel, the apps and the commands. Only documents changed after it. `pnpm try money` was never run, because it needs a phone.
- **The walk has to show:** the question while the app is open, put aside and opened again from the yellow line; an order that takes its place, and the yellow line after the receipt; no answer without internet and one when it is back; «رصيدي», one line of it, «كيف أشحن؟» and the call; by day and night and with the largest text.
- **Decided by the owner on 2026-12-30:** this slice was merged before it was tried on their phone. The walk above, and with it AC-7 and AC-14, happens together with the walk of [S-021](S-021-commission-from-every-ride.md).
- **The walk on a real phone, 2026-12-30**, with invented people and a commission that counts (`pnpm try money`, `money --offline`, `ride --asked`): the question, put aside and opened from the yellow line, answered, and taken back by the shop, also while a ride ran; without internet the button says «ينتظر الإنترنت», a press on it changed nothing at the shop, and one answer counted when the line was back; «رصيدي», one line of it, «كيف أشحن؟», and «اتصل», which opened the phone's own dialler with the number of the shop and called nobody. By night as the phone was set, and by day and by night with the text at 200%. Afterwards each of the nine confirmed top-ups had one entry in the ledger, the three cancelled ones none, and `pnpm ledger:check` found nothing. The agent's page and the panel were not part of the walk. Not looked at on the phone: a question that runs out after 15 minutes, a refusal, and by day the usual size of the text; the tests have them.
- For S-021 and S-022: the page «المال», the line sheet and the statement are made for more kinds of lines. A settlement whose debt fell is noted in the [backlog](../backlog.md).

### Plan (2026-12-30)

**Data and what the database refuses by itself** (migration 0014, which only adds)

- `agents`, `cash_handovers`, `agent_lookups`. One waiting hand-over per captain and one waiting settlement per agent are unique indexes. A trigger lets a hand-over go only from waiting to one end, takes no answer after its end, no top-up while top-ups are closed, the agent is stopped or both have one phone number, and no settlement of our office from its own member of the team.
- `expired` needs no clock that somebody has to wind: whoever reads compares the end with the clock of the database, and whoever writes the next one closes the old one first.
- The hand-over is the key of its ledger entries, so the ledger's own unique key makes a second posting impossible. A deferred trigger compares both at the end of each transaction: a confirmed one has exactly its entries, another one has none.
- `post_ledger_entry` takes the most that a settlement may be and compares it after its locks. Without that value it does what it did.

**Order of the locks:** the switch `topUpsOpen` (shared for writing and confirming, alone for changing), agent (the same), hand-over, ledger. Whoever closes or stops therefore waits for a confirmation that is under way, or the confirmation finds its hand-over cancelled.

**Compared:** a session table of its own for agents, or the one of the phones with a third app. The one of the phones: codes, limits, "a new phone ends the old session" and the open connection are tested there already, and only the cookie is new. The share as an own entry or as a third line of the top-up: an own entry (spec), because a captain's statement then never shows it. Asking "how much may still be handed over" in the server or in the ledger's function: the function, because a check before its locks could be overtaken.

**What could go wrong:** a confirmation posted twice (one key, 50 at once); a confirmation against a cancellation, a stop or a closing (tested in rounds, both ways); a settlement above the debt (compared behind the lock); an answer that arrives late (the clock of the database, tested across a standstill); an agent who tops up captains without having looked them up, and so without a trace (refused); numbers in addresses that end up in logs (numbers travel in the body); a merged test that needs a new field of `captain/work` (the field is optional).

**How to undo:** the server before this one runs with the new tables, because nothing of the old was changed: it sees no agents. Entries stay, because the ledger is append-only; top-ups are closed with the switch in the panel, which is the first thing to do when something is wrong.

**Order:** tests of the server, server, tests of the agent's page, panel and app, one top-up through every layer, the rest, reviews.
