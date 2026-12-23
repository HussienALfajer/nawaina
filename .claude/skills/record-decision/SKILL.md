---
name: record-decision
description: Record a decision the owner has made and update every rule, question and document that depended on it. Use when the owner decides, approves or rejects something («اعتمد…», «قررت…», «موافق على…»), answers a Q, L or U question, or changes an approved feature.
argument-hint: "[what was decided]"
---

Record this decision everywhere it matters: $ARGUMENTS

Only the owner's own words in the conversation are a decision. If they are ambiguous, or cover only part of the question, ask before writing. For a lawyer's or official's answer, record the conclusion, the date and whether it is in writing. The name and the text of the answer stay with the owner, because the repository is public (D-011).

1. Add the next `D-` row to `docs/decisions.md`: today's date, the decision in one or two sentences as the owner meant it, and what it affects. If it replaces an earlier one, name it in both rows.
2. Search the whole of `docs/` for the question's ID and for what the decision is about. Then:
   - mark the row in `docs/open-questions.md` or `compliance.md` as closed with the `D-` number;
   - turn the rules it confirms from **P** to **A**, and rewrite the ones it changes;
   - set the ADR to `Accepted`, or write a new one that supersedes it, and update the ADR table;
   - for a feature, add a note in `docs/product/features.md`. The Arabic source stays as approved;
   - correct `docs/roadmap.md` and `CLAUDE.md` where they mention the old state.
3. Look for contradictions the decision creates with approved features, legal constraints or code that already exists. Tell the owner about them; do not resolve them alone.
4. Run `node scripts/check.mjs` and commit on a branch.

Report in Arabic: what was recorded, what changed because of it, what is now unblocked, and any contradiction found.
