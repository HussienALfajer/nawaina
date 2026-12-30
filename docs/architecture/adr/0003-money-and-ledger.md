# ADR-0003: Money as integers in a double-entry ledger

**Status:** Accepted by D-030 on 2026-12-24, with D-031 to D-034 for the details.

## Context

Captains pay commission from money they deposited in advance, so each deduction must be provable. Nawaina also invoices companies, records penalties and settles a price guarantee that touches three people across two rides (MON, F128). The currency lost two zeros recently (1 new pound = 100 old), and people still quote both.

## Decision

1. An amount is an integer count of minor units plus a currency code: 1 new Syrian pound = 100 units, so one unit equals one old pound. Amounts that people pay in cash are multiples of 10 pounds (MON-3).
2. Every movement is a journal entry with at least two lines whose debits equal credits. Accounts are typed: captain balance, commission earned, top-up agent, company receivable, cash received, customer entitlement, and a cost account for what Nawaina itself gives away. Whether non-payment is covered from it is open (Q-17). Since D-068 also the share that Nawaina pays its agents.
3. Entries are append-only. The database role the application uses has no right to update or delete them. Mistakes are corrected by a reversing entry, which the captain sees (D-030).
4. The business event, its journal entry and its idempotency key are written in one transaction.
5. A stored balance is a convenience. A scheduled job recomputes it from the lines and raises an alert on any difference.
6. Rates, caps and tariffs have effective dates. An entry keeps the values it used.

## Alternatives

| Alternative | Why not |
| --- | --- |
| A balance column that is increased and decreased | Cannot explain itself, and two simultaneous updates lose money |
| Decimal numbers | Works, but every language and JSON treats them differently; integers cannot be rounded by accident |
| Storing old pounds | Same number, but every reader would ask which pound it is |

## Consequences

- Agents owe without a limit (D-032). The ledger shows at any moment what each one holds, but does not stop them; an agent who disappears is Nawaina's loss.
- Property tests generate thousands of random event sequences and check: entries balance, balances equal their lines, repetition changes nothing, caps are never exceeded.
- Reports and exports read the ledger, never recalculate from rides.
- Showing old pounds, if people ask for it, is a display choice and does not touch stored data.
