# Domain rules

How Nawaina behaves, whatever the code looks like. Specs refine these rules for one feature; they never contradict them. If a spec, a slice or the code disagrees with a rule here, stop and settle it with the owner.

## Status of a rule

Every rule carries an ID and a status:

| Status | Meaning | What to do |
| --- | --- | --- |
| **A** approved | Follows directly from an approved feature or an owner decision | Build it as written |
| **P** proposed | Recommended by the market study, not decided by the owner yet | Build it as a setting or behind the linked question; never present it as decided |
| **C** constraint | Imposed from outside: law, a store, a provider. Verified on the date given, may change | Respect it; re-check the source before launch |

A **P** rule becomes **A** only when the owner says so: use the `record-decision` skill.

## The rules that hold everywhere

| ID | Status | Rule | Why |
| --- | --- | --- | --- |
| INV-1 | A | One record holds every seat, bed and place. The app, the counter, the phone agent and offline devices all sell from it; nothing is synchronised between two stocks (F050) | Double selling comes from a clerk writing in a notebook while the app sells the same seat |
| INV-2 | A | The price shown before a taxi order is the price charged. It changes only for a new destination, an added stop or waiting past the free minutes (F003), and a ride that stops midway never costs more (D-044, D-098) | The most common complaint about the direct competitor in Aleppo is a final price above the quote |
| INV-3 | P | Nawaina never receives or holds customers' money. Customers pay the captain or the licensed company directly; Nawaina collects only its own commission (Q-13) | Holding funds is a licensed activity (LAW-5) |
| INV-4 | A | Every balance is the sum of append-only, double-entry ledger lines. Nothing edits a balance or a posted line; a mistake is corrected by a reversing entry ([ADR-0003](../architecture/adr/0003-money-and-ledger.md)) | Captains pay from their own money in advance, so every deduction must be provable |
| INV-5 | C | Prices are shown and charged in Syrian pounds only (LAW-6) | Azaz circular of 2026-12-16 |
| INV-6 | A | A company whose licence expires, and an Umrah offer whose season contract ends, stop selling by themselves (F074, F131). Captains are different: a person decides (CAP-6) | An unlicensed office took money from more than 100 people |
| INV-7 | A | Hajj is information only: no booking, deposit, lead form or company offer (F036) | Registration is restricted to the official administration |
| INV-8 | A | No surge pricing. A tariff differs by city, hour and vehicle type (F077), busy times included, is announced in advance and does not react to demand (D-043). A price that rises never starts at once (D-055) | Raising prices with demand costs more trust than it earns, and adds no car where every captain is already driving |
| INV-9 | A | Every sensitive action leaves a trace: who, what, when, from which channel, and the reason where one is required (F047, F054, F082) | Staff, captains and companies all need proof |
| INV-10 | A | Personal documents are visible only to permitted staff, and every view is logged (F068, F082) | A leaked passport cannot be taken back |
| INV-11 | A | A state that depends on the network always recovers by itself: requests are safe to repeat, and the server decides who won (F007, F019, F056) | Weak connections are normal here, not an edge case |
| INV-12 | C | Personal data is collected only when a feature needs it, with explicit consent that can be proved, and erased when its purpose ends. Decided: D-066, D-077, D-079. The rest is open (L-09) | Personal-data law (LAW-7) |

## Files

| File | Rules | Covers |
| --- | --- | --- |
| [glossary.md](glossary.md) | — | The one word for each thing, in Arabic, English and code |
| [rides.md](rides.md) | RIDE | Taxi orders, price, dispatch, start code, waiting, cancellation |
| [captains.md](captains.md) | CAP | Onboarding, offers, balance, commission, suspension and appeal |
| [coach.md](coach.md) | COACH | Seat states, holds, payment, tickets, offline selling |
| [travel.md](travel.md) | TRVL | Dated trips, rooms, visas, deposits, licence gates, Hajj |
| [companies.md](companies.md) | CO | Office system, staff, tills, onboarding levels, company commission |
| [money.md](money.md) | MON | Currency, amounts, rounding, ledger, who pays whom |
| [compliance.md](compliance.md) | LAW | Legal and store constraints, and the gates they put on launch |

Open decisions are in [open-questions.md](../open-questions.md); what the owner has decided is in [decisions.md](../decisions.md).

## Settings

A number the owner may want to change (minutes, distances, rates, caps, deadlines) is a named setting with a default, scoped by city or company where the rule says so, and changed only by a permitted person with a log entry. Never hard-code one. The value written beside a **P** rule is a starting value to test, not a market fact.
