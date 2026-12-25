# Review instructions

A failure in this repository means one of these. They are always Important:

- the same seat, bed or place can be sold twice, or a declared payment can be cancelled automatically;
- an amount is lost, duplicated, rounded in the wrong direction, or cannot be explained from the ledger;
- a customer is charged more than the price they were shown, outside the three allowed cases;
- someone sees another company's data, or a personal document they have no permission for;
- an expired captain, company or licence can still sell;
- a user is left with a blank, frozen or misleading screen when the connection is slow or lost.

How to report:

- Give a file and a line, and the concrete steps or timing that make it fail. No scenario means no finding.
- Name the rule it breaks when there is one, for example COACH-3 (`docs/domain/`).
- If the problem is a pattern, list every place it occurs.
- A value taken from a rule marked **P**, or from an open question, that is hard-coded instead of being a setting is Important.
- For writes, check repetition and two requests at the same moment. For time, check who owns the clock and the Syrian day boundary.
- Skip generated files, lock files and anything the check already enforces.
- Style and naming are nits. Report three at most.
