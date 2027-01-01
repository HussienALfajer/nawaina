# Money

Features F003, F012, F013, F025, F034, F043–F045, F053, F069, F078 and, later, F090, F101, F105, F118, F128. Everything here is risk tier T0 ([workflow.md](../process/workflow.md)).

## Amounts

| ID | Status | Rule |
| --- | --- | --- |
| MON-1 | C | One currency: the new Syrian pound (LAW-6). Never show a second currency, not even as an "equivalent", before the lawyer agrees |
| MON-2 | A | An amount is an integer of minor units (1 SYP = 100) together with its currency code (D-034). No floating point anywhere, tests and reports included |
| MON-3 | C | The smallest banknote is 10 SYP, so anything paid in cash to a captain is a multiple of 10 SYP |
| MON-4 | A | A commission is rounded down to the minor unit, in favour of the captain or the company (D-034). 5% of 890 SYP is 44.50 SYP |
| MON-5 | A | Every percentage and cap is stored with the date it takes effect. A ride or booking keeps the values of the moment it was ordered; a later change never touches it (D-033). A taxi ride keeps the values of the price the customer saw, which is at most 5 minutes older than the order (D-055) |
| MON-6 | P | Amounts are formatted in one shared place, with «ل.س». The digits are 123 (decided, D-016) |

## Who pays whom

| Service | The customer pays | How Nawaina earns |
| --- | --- | --- |
| Taxi | the captain, in cash | deducted from the captain's prepaid balance |
| Coach | the company, at the office or by transfer | weekly invoice for app seats |
| Tourism and Umrah | the licensed office | invoice after the group travels |
| Hajj | the official body only | nothing |

How customers pay is approved: cash to the captain (F012), at the office or by transfer to the company (F025), at the licensed office (F033). So is the captain's prepaid balance (F043, F044). When companies are invoiced is **P** (CO-24).

## Ledger

Details and reasons in [ADR-0003](../architecture/adr/0003-money-and-ledger.md), approved by D-030.

| ID | Status | Rule |
| --- | --- | --- |
| MON-10 | A | A business event and its ledger entry are saved in one database transaction |
| MON-11 | A | Every entry balances: debits equal credits |
| MON-12 | A | Posted lines are never edited or deleted; the database role the application uses cannot do it. A correction is a new reversing entry with a reason and a name. The captain sees both, the wrong line and its correction |
| MON-13 | A | Every money request carries an idempotency key. Repeating it returns the first result and posts nothing new |
| MON-14 | A | A displayed balance can always be recomputed from the ledger. A daily check compares the two and raises an alert if they differ |
| MON-15 | A | One person of the support team may correct or credit by hand alone up to a limit, at first 200 SYP. Above it a second person approves (D-031). The limit counts everything the same person did by hand on the same account that Syrian day, so that it cannot be split into small amounts (D-036) |
| MON-16 | A | A top-up agent owes Nawaina what it collected, without a limit, and settles periodically, at first every week (D-032). The employee who receives the cash records it (D-069) |
| MON-17 | A | Nawaina pays the agent a share of every top-up, at first 2%, changed for everybody or for one agent. The captain's balance gets the full amount; the share lowers what the agent owes (D-068) |
| MON-18 | A | Cash that passes from one hand to another is posted when both have confirmed it: a top-up by the captain, a settlement by the agent, a returned balance by the captain (D-068, D-069) |
| MON-19 | A | Commission is taken on the price of the ride, whatever the captain received. When the team has confirmed that the customer paid less, all of it is reversed (D-070) |
| MON-20 | A | A discount is an amount in the ledger that the customer has with Nawaina for a next ride. It comes from the balance of the captain at fault and goes to the balance of the captain who collects less cash. The locked price and the commission stay as they are (D-075) |
| MON-21 | A | A penalty is an amount the customer owes for a next ride. The next captain receives it in cash, it leaves that captain's balance and enters the balance of the captain who was let down, whole. No commission is taken on it (D-087) |

## Cases the approved features create

| Case | Status | What must happen |
| --- | --- | --- |
| Price guarantee (F128) | A | The difference is deducted from the captain at fault and becomes a discount on the customer's next ride. The next captain collects less cash, so the same amount is credited to that captain's balance. Three parties, two rides, nothing lost |
| Cancellation penalty (F013) | A | MON-21. Three parties, two rides, the mirror of the price guarantee |
| Customer pays less or nothing | A | MON-19 |
| Non-payment cover (F105) | P | A credit to the captain's balance is approved; that Nawaina pays for it is not. Second stage (D-070) |
| Change credit (F090) | P | The customer paid more than the price. It is a debt to the customer, so it waits for legal advice (L-04) |
| Top-up (F044) | A | Cash sits with the agent until settled. The agent is an account in the ledger, not a note (MON-16 to MON-18) |
| Refund of a booking (F055) | P | The company returns the money itself. Commission follows CO-26 |

A discount or a penalty is an entitlement on a next ride. It cannot be withdrawn, transferred or turned into cash; otherwise it becomes a wallet (INV-3).
