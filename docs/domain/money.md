# Money

Features F003, F012, F013, F025, F034, F043–F045, F053, F069, F078 and, later, F090, F101, F105, F118, F128. Everything here is risk tier T0 ([workflow.md](../process/workflow.md)).

## Amounts

| ID | Status | Rule |
| --- | --- | --- |
| MON-1 | C | One currency: the new Syrian pound (LAW-6). Never show a second currency, not even as an "equivalent", before the lawyer agrees |
| MON-2 | P | An amount is an integer of minor units (1 SYP = 100) together with its currency code. No floating point anywhere, tests and reports included |
| MON-3 | C | The smallest banknote is 10 SYP, so anything paid in cash to a captain is a multiple of 10 SYP |
| MON-4 | P | A commission is rounded down to the minor unit, in favour of the captain or the company |
| MON-5 | P | Every percentage and cap is stored with the date it takes effect. A ride or booking keeps the values it was made with; a later change never touches it |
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

Details and reasons in [ADR-0003](../architecture/adr/0003-money-and-ledger.md).

| ID | Status | Rule |
| --- | --- | --- |
| MON-10 | P | A business event and its ledger entry are saved in one database transaction |
| MON-11 | P | Every entry balances: debits equal credits |
| MON-12 | P | Posted lines are never edited or deleted; the database role the application uses cannot do it. A correction is a new reversing entry with a reason and a name |
| MON-13 | P | Every money request carries an idempotency key. Repeating it returns the first result and posts nothing new |
| MON-14 | P | A displayed balance can always be recomputed from the ledger. A scheduled check compares the two and raises an alert if they differ |

## Cases the approved features create

| Case | Status | What must happen |
| --- | --- | --- |
| Price guarantee (F128) | A | The difference is deducted from the captain at fault and becomes a discount on the customer's next ride. The next captain collects less cash, so the same amount is credited to that captain's balance. Three parties, two rides, nothing lost |
| Cancellation penalty (F013) | P | The next captain collects it in cash with the next ride, so that amount leaves the next captain's balance. Its amount and who receives it are open (Q-12) |
| Customer pays less or nothing | P | Commission is posted on the locked price. If the captain reports non-payment and support confirms it, the commission is reversed (Q-17) |
| Non-payment cover (F105) | P | A credit to the captain's balance is approved; that Nawaina pays for it is not (Q-17) |
| Change credit (F090) | P | The customer paid more than the price. It is a debt to the customer, so it waits for legal advice (L-04) |
| Top-up (F044) | P | Cash sits with the agent until settled. The agent is an account in the ledger, not a note |
| Refund of a booking (F055) | P | The company returns the money itself. Commission follows CO-26 |

A discount or a penalty is an entitlement on a next ride. It cannot be withdrawn, transferred or turned into cash; otherwise it becomes a wallet (INV-3).
