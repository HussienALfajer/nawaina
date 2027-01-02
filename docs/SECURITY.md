# Security

**Found a hole?** Report it privately with "Report a vulnerability" on the [Security tab](https://github.com/HussienALfajer/nawaina/security) of this repository. Please do not open an issue.

What Nawaina protects, from whom, and by which rule. This file is public, so it lists only what is decided. A weakness or a missing rule is never written here: it goes to the owner and, when it is in merged code, to a private security advisory. The rules live in [domain/](domain/README.md) with their status; here they are only cited.

## What we protect

| What | Harm if it is lost | Rules |
| --- | --- | --- |
| Personal documents: identity card, criminal record, passport | Cannot be taken back, and the law punishes it | INV-10, INV-12, LAW-7, TRVL-21, TRVL-22 |
| Where people are, and their phone numbers | Danger to a person | INV-12, LAW-7 |
| The captain's balance | Captains leave when a deduction cannot be explained | INV-4, MON-10 to MON-16 |
| One owner for each seat, bed and place | Two people with one ticket | INV-1, COACH-1 |
| A company's sales and customers | Companies leave | CO-2, CO-6 |
| The record of who did what | No dispute can be settled | INV-9, CO-4 |

## Who might attack, and what stands against it

| Who | What they would try | What stops it, or brings it to light |
| --- | --- | --- |
| A captain who cheats | Start without the customer, charge more, fake the location, open a second account | RIDE-21, INV-2, RIDE-3, RIDE-22, CAP-22 |
| A customer who cheats | Cancel again and again, claim a transfer that never arrived | CAP-22, RIDE-31, COACH-4 |
| Somebody who looks for our captains | Ask for a captain near many places until it is clear where one stands | Yes or no only, without who or where; few questions a minute and a day, and an order counts as one (RIDE-43) |
| An office clerk | Sell outside the system, change a price, cancel an app booking and sell the seat again | CO-3, CO-4, CO-23, COACH-11 |
| A top-up agent | Keep the cash, or credit a captain without cash | Every top-up is a debt of the agent in the ledger (MON-10, MON-16), and both sides confirm every hand-over (MON-18) |
| Our own support staff | Credit a friend, look at documents out of curiosity | MON-15, INV-9, INV-10 |
| Another company | See or change a competitor's data | CO-2, enforced below the screens ([architecture](architecture/README.md)) |
| An office without a licence | Take money and disappear | INV-6, TRVL-30 to TRVL-32, TRVL-41 |
| Someone on the same network | Read or change what is sent | Released apps refuse connections that are not encrypted |

A T0 spec names the rows it meets and adds the ones it discovers.

## For whoever writes code

1. Who is acting comes from the signed-in session, never from the request.
2. What must never happen is refused by the database, not only by the application, because two requests pass a check in the application together.
3. Logs and error messages hold no request body and no personal data ([ADR-0005](architecture/adr/0005-api-conventions.md)).
4. A new kind of personal data needs a purpose, a consent and an end (INV-12) before it needs a table.

## Risks the owner accepted

- The repository is public (D-011), the logo included (D-020).
- A pull request merges without a person reading the code (D-012). The check and the reviews stand in for that, which is why neither may be thinned out quietly.

## If personal data leaks

LAW-7 gives 72 hours to report it.
