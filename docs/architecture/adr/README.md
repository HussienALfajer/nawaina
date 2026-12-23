# Architecture decision records

One file per technical decision that would be expensive to reverse. Status: `Proposed` (waits for the owner), `Accepted`, `Superseded by ADR-nnnn`. Code may rely only on an accepted record. An accepted record is not rewritten; a new one supersedes it.

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-stack.md) | Technology stack | Proposed (Q-01) |
| [0002](0002-single-inventory-record.md) | One inventory record, protected by the database | Accepted (D-004, D-005) |
| [0003](0003-money-and-ledger.md) | Money as integers in a double-entry ledger | Proposed with ADR-0001 |
| [0004](0004-maps.md) | OpenStreetMap instead of Google Maps | Accepted as a constraint (LAW-9); the components are proposed |

New record: copy the headings of an existing one (Status, Context, Decision, Alternatives, Consequences), take the next number and add a row here.
