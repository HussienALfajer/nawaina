---
paths:
  - "docs/**/*.md"
---

# Editing documents

- One fact, one place. Link or cite the ID instead of repeating, because repeated facts drift apart.
- A new rule needs an ID, a status (A, P or C) and its reason or feature ID. Never renumber: tests and commits cite the old number.
- Only the owner turns **P** into **A**. Use the `record-decision` skill, which also finds what else depends on it.
- Something learned outside the project carries its date and source, because laws and providers here change within months.
- New concept: add it to `docs/domain/glossary.md` first.
- Run `node scripts/check.mjs` after editing; it finds broken links, unknown IDs and features without a place in the roadmap.
