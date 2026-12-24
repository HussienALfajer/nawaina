# S-004: Every deduction from a captain's balance can be proved

- **Status:** merged
- **Milestone:** M0.4
- **Features:** none (foundation for F043, F044, F078)
- **Rules:** INV-4, INV-9, INV-11, INV-12, MON-2, MON-4, MON-5, MON-10, MON-11, MON-12, MON-13, MON-14, MON-15, MON-16
- **Tier:** T0
- **Spec:** [M0.4](../specs/M0.4-money-and-seat-record.md)
- **Depends on:** S-001

## Result

The server can post top-ups, commissions, settlements, adjustments and corrections, and give a statement in which every line has a reason. `pnpm ledger:check` recomputes every balance and says whether all of them are right.

## Acceptance criteria

What people would see:

- [x] AC-1: Given an invented captain tops up 500 SYP at an agent and drives a ride of 350 SYP at 10%, when the ride turns out not to have taken place and support reverses the commission, then the statement shows three lines, +500, −35 and +35, with the balances 500, 465 and 500, and the third names its reason and the line it corrects. The agent holds 500 SYP, and the commission earned is 0.
- [x] AC-2: Given a coach seat of 890 SYP at 5%, the company owes 44.50 SYP. Given 333.33 SYP at 10%, the commission is 33.33 SYP. Given an amount that is not an integer of minor units, it is refused. Given a rate of 0%, nothing is posted and the event is still saved.

Together or not at all:

- [x] AC-3: Given an event and its entry in one transaction, when the step after the entry fails, or the server is killed before the end, then neither of them exists and the balance is unchanged.
- [x] AC-4: Given the database role of the server, PostgreSQL refuses to update, delete or truncate entries, lines and balances, to add a line to a posted entry and to change a stored balance, each with "insufficient privilege". An entry that does not add up to zero, has one line or a line of zero is refused by the database, without the server's code in between.

Repetition and the same moment:

- [x] AC-5: Given 50 simultaneous posts with one key, there is one entry, and all 50 answers name it. The same key with another amount, or used to reverse another entry, is refused with `idempotency_key_reused`, and nothing changes. A correction and its replacement in one request with one key are both posted, and the repeated request posts neither again.
- [x] AC-6: Given 50 simultaneous reversals of one entry with different keys, one succeeds, the others get `already_reversed`, and the balance moves once. A reversal of a reversal is refused with `not_reversible`.
- [x] AC-7: Given 200 simultaneous entries of all kinds on the same few captains, agents and companies, all succeed without a deadlock, and every stored balance equals the sum of its lines. Given a transaction that posted a commission for one captain and is still open, a commission for another captain does not wait for it.

By hand:

- [x] AC-8: Given a limit of 200 SYP, one person of the support team alone may credit 200 SYP. 200.01 SYP is refused with `second_person_required`, and so are 150 and then 60 SYP on the same account on the same Syrian day. With another person as approver they pass. The maker as approver is refused, and so is an entry by hand without a reason.
- [x] AC-9: Given two simultaneous credits of 150 SYP by the same person on the same account, one succeeds. Given 150 SYP at 23:59 Syrian time, another 150 SYP two minutes later succeeds. A reversal of 5,000 SYP by the system needs no approver.

Settings:

- [x] AC-10: Given a limit that changes at midnight, the value asked for 23:50 is the old one and for 00:20 the new one, today and a year later. A change that takes effect in the past is refused. A change announced for Friday still counts on Saturday when another one for Wednesday is saved after it. The role of the server cannot edit or delete a change.

The check:

- [x] AC-11: `pnpm ledger:check` ends well on a correct database and prints how many accounts and entries it looked at. Given one stored balance was changed as the owner of the tables, it names that account with both amounts and ends with an error, and the balance stays as it was. Given an unbalanced entry was planted the same way, it names the entry.
- [x] AC-12: Given the last check is older than 24 hours, a starting server makes one, saves the result and logs a difference as an error with the code `ledger_difference`; two servers that start together make one. While entries are being posted all the time, the check reports no difference.

Always:

- [x] AC-13: For at least 1,000 random sequences of all kinds, repeated keys, reversals and refused entries included: every entry adds up to zero, every balance equals its lines, the balance after the last line of a statement is the shown balance, and a refused entry changes nothing. A failure prints the shortest sequence that causes it.

## Out of scope

- Requests over the network, screens, permissions, rates and caps: see the spec.
- The alert reaching a person: [backlog](../backlog.md).
- The seat record: S-005.

## Notes

- The posting function in the database runs with the rights of the owner of the tables (`security definer`). Fix its `search_path`, and take the right to execute it away from `public`: PostgreSQL gives it to everybody by default.
- Lock the accounts that belong to somebody, and only those, before numbering the lines and before adding up the entries by hand, always in the same order. AC-7 and AC-9 depend on it.
- PostgreSQL returns `bigint` as text through `pg`. Adding two of them in JavaScript joins the texts.
- Calculate a commission with integers: price times rate in hundredths of a percent, then divide once and round down.
- For AC-9 and AC-12 do not wait for midnight or for a day. Move the stored time as the owner of the tables; no function of the server accepts "now" from outside.
- AC-3 needs a business event, and there is none yet. Use a table that the test creates.
- `fast-check` is the usual library for random sequences with Vitest. Pin the version. Ask the owner before installing anything else.
- The time limit of the server's database connection is 6 seconds. The check may need longer, so it gets a connection of its own.
- Show the owner the statement of AC-1 as the test printed it, and the output of the command for a correct and a wrong database. That is the visible part of this slice.
- Before the build the owner approves in plain Arabic what the acceptance tests check (T0).

### Plan (T0, written before the code)

**Data.** Two migrations, `settings` first because posting reads the limit from it. `ledger_entries` and `ledger_lines` carry every rule a constraint can express: key with position unique, one reversal per entry, reason, approver other than the maker, who may make which kind, amount not zero. What a constraint cannot see (the sum of an entry, the day's sum by hand, the stored balance) is in one function, `post_ledger_entry`. The server's role may read, and execute that function.

**Two ways to call the function, compared.** Thirteen typed parameters, or one `jsonb` with the names of the columns. The second is chosen: a later migration can add a field without changing the signature, so the server that is still running during a deploy keeps working. Its weakness is that a misspelt name would be ignored; so an unknown name is refused.

**Two ways to protect the balance, compared.** Lock the rows of the accounts and then number the lines, or run every transaction as `serializable`. Locks are chosen: nobody has to repeat a transaction, and only entries of the same captain, agent or company wait for each other.

**Order.** Settings, tables and rights, posting function, one function per kind in the server, statement, check, command, daily run. Each step is committed with its tests passing.

**What could go wrong.**

- Money: two entries at once lose an update (locks, AC-7); a repeated request counts twice (unique key, AC-5); amounts joined as text (`bigint`, AC-13); a commission rounded up (AC-2).
- The limit: split into small amounts or sent twice at once (sum under the lock, AC-8, AC-9); the wrong midnight (Syrian day, AC-9).
- Privacy: only IDs are stored, and messages of refusals carry no values.
- Rights: `security definer` with a fixed `search_path`, and `public` may not execute it (AC-4).

**Undo.** Nothing calls these parts and no real amount exists, so reverting the pull request is enough for the code. The tables would stay behind empty; a new migration can remove them.

### Evidence

All in `apps/server/acceptance/ledger/`, run by `pnpm check` against a PostgreSQL of their own.

| Criterion | Where it is proved |
| --- | --- |
| AC-1, AC-2 | `movements.test.ts`. The statement as printed: top-up 500.00 → 500.00; commission −35.00 → 465.00; reversal +35.00 → 500.00 with its reason and the line it corrects |
| AC-3 | `movements.test.ts`: a step that fails, and a process that is killed while its transaction is open |
| AC-4 | `movements.test.ts`, and `test/ledger.test.ts` for code that the server's role brings itself |
| AC-5, AC-6 | `movements.test.ts`, 50 requests at the same moment |
| AC-7 | `movements.test.ts`, 200 entries through 50 connections |
| AC-8, AC-9, AC-10 | `by-hand.test.ts` |
| AC-11, AC-12 | `check.test.ts` with the real command and one or two real servers. Used by hand as well: right, damaged, database stopped, database from before this slice |
| AC-13 | `always.test.ts`, 4 × 250 random sequences against a simple model. 4,000 more passed once during the build |

### For the next session

- An empty `search_path` does not protect a `security definer` function: PostgreSQL still looks for types among the caller's temporary ones first, and a type can run code. Both reviews found it, no test had. Such a function sets `pg_catalog, pg_temp`, and `test/ledger.test.ts` refuses every one in `public` that does not, S-005's included.
- The database cannot know whether the maker or approver it is given is real. The feature that calls the ledger takes both from the signed-in session, never from the request.
- One entry never waits in a circle. A transaction with entries on different people's accounts can, for example a correction that charges somebody else. PostgreSQL ends one of the two, nothing of it is saved, and the caller gets `database_unavailable`: the same request may be sent again.
- `on conflict do nothing` hides which rule was hit. That is why the posting function looks again after a conflict instead of guessing.
- `expect.poll` of Vitest works only inside a test. In `beforeAll` use `vi.waitFor`.
- Decided while building: an adjustment above zero is in favour of the owner of the account; entries with an approver do not use up the limit of the person who made them; the maker of a top-up is always the agent.
- Five corrections to acceptance tests after their first commit. Four were approved by the owner on 2026-12-24: the model of AC-13 allows an adjustment against the owner of an account, and either reason when a used key comes with an impossible amount; AC-10 compares the past with itself; AC-4 uses an insert that PostgreSQL refuses for the missing right. The fifth, before the approval of the criteria, only changed how a test waits.
- Not checked: the mobile apps by hand. Nothing they use changed, and GitHub runs them. Nothing calls the ledger yet, so no person has seen it in an app.
