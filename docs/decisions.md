# Decisions

What the owner has decided, newest last. An entry is never rewritten: a change of mind is a new entry that names the one it replaces. Technical decisions with alternatives and consequences get an ADR in [architecture/adr/](architecture/adr/README.md) and one line here.

Only the owner's own words make a decision. A recommendation in the research, a proposal in an ADR or silence is not one.

| ID | Date | Decision | Affects |
| --- | --- | --- | --- |
| D-001 | 2026-12-23 | Nawaina connects customers with taxis, coach companies, tourism and travel companies, and Umrah companies. Hajj companies were part of the first idea; D-005 settles what is built for Hajj | The whole product |
| D-002 | 2026-12-23 | Captains own their cars and work under contract for a commission. The best commission model was left to research (Q-05) | [captains.md](domain/captains.md) |
| D-003 | 2026-12-23 | Launch in Aleppo governorate, starting with the city of Azaz, then expand to the other governorates | Tariffs, landmarks, launch gates |
| D-004 | 2026-12-23 | Companies work on Nawaina's own office system, so a booking made in the office and one made in the app are in the same record and never conflict | INV-1, [ADR-0002](architecture/adr/0002-single-inventory-record.md) |
| D-005 | 2026-12-24 | All 144 features approved exactly as presented: 82 basic, 36 second stage, 26 creative. Hajj is an information page (F036) | [features.md](product/features.md) |
| D-006 | 2026-12-24 | The name is **نوينا**, in Latin letters **Nawaina** | Brand, Q-09 |
| D-007 | 2026-12-24 | The project is built entirely through Claude Code, mainly with Opus 5.6 | [process/](process/workflow.md), `.claude/` |
