# Decisions

What the owner has decided, newest last. An entry is never rewritten: a change of mind is a new entry that names the one it replaces. Technical decisions with alternatives and consequences get an ADR in [architecture/adr/](architecture/adr/README.md) and one line here.

The numbers 021 to 029 are kept free for M0.3, which is decided in another session at the same time.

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
| D-008 | 2026-12-24 | The technology stack is the one in ADR-0001: Flutter for the customer and captain apps, web applications for the office system and the admin panel, a light web version for customers, and one TypeScript server with PostgreSQL. Closes Q-01 | [ADR-0001](architecture/adr/0001-stack.md) |
| D-009 | 2026-12-24 | The build order: taxi in Azaz, then coaches with the office system, then tourism and Umrah, then the second stage and the creative features. Closes Q-02 | [roadmap.md](roadmap.md) |
| D-010 | 2026-12-24 | The project lives in a private GitHub repository, [HussienALfajer/nawaina](https://github.com/HussienALfajer/nawaina), and the check runs on every pull request. Closes Q-03. D-011 makes the repository public | M0.2, `.github/workflows/check.yml` |
| D-011 | 2026-12-24 | The repository becomes public. The owner decided it after being told that the features, the build order, the proposed commissions, the open legal questions and the not yet reserved name become visible for good. Replaces "private" in D-010 | What may be committed: [CLAUDE.md](../CLAUDE.md) |
| D-012 | 2026-12-24 | A pull request opened for the owner's work merges by itself as soon as its check passes; the owner no longer presses merge. Production deploys still need the owner's word | [workflow.md](process/workflow.md#git), M0.2 |
| D-013 | 2026-12-24 | Shipping goods, inside Syria or abroad, is not part of the project. It is kept as a proposed study for after every phase is finished, and no shipping features are approved. The parcel features approved earlier (F096, F112, F122) stay as they are | [roadmap.md](roadmap.md#after-the-project-proposed-studies) |
| D-014 | 2026-12-24 | The M0.2 spec is approved, and with it the API conventions of ADR-0005 and the app identifiers `com.nawaina.customer` and `com.nawaina.captain`. The owner asked for fewer slices than the five proposed; there are three | [M0.2 spec](specs/M0.2-skeleton.md), [ADR-0005](architecture/adr/0005-api-conventions.md) |
| D-015 | 2026-12-24 | Nawaina's colours are yellow and black, with three adjustments to the design they come from: darker grey, blue and red so that they can be read; yellow as an area with black text, never as text or a thin line on white; a different dose for each service, and never as the warning colour. Answers the colour part of Q-16 | [brand.md](product/brand.md), M0.3 |
| D-016 | 2026-12-24 | Every number people read is written with the digits 123, not ١٢٣: in the apps, on tickets and in prices. Closes Q-15 | [money.md](domain/money.md) MON-6, [brand.md](product/brand.md), M0.3 |
| D-017 | 2026-12-24 | Nawaina's symbol is a passenger sitting back in a seat, drawn as the first letter of the name, «نـ»: the letter is the body and its dot is the head. The owner chose the shape and had only the dot enlarged, by a fifth, keeping it slightly left of the back. Answers the logo part of Q-16 | [brand.md](product/brand.md), M0.3 |
| D-018 | 2026-12-24 | One typeface, Alexandria, for everything people read: the apps, the web pages and tickets. Chosen over Alexandria for headings with IBM Plex Sans Arabic for text. Answers the typeface part of Q-16 | [brand.md](product/brand.md), M0.3 |
| D-019 | 2026-12-24 | The slogan is «نوينا… ووصلنا». Chosen over «لوين ناويين؟» and «مكانك محفوظ» | [brand.md](product/brand.md), M0.3 |
| D-020 | 2026-12-24 | The logo is kept in the repository, in every form. The owner was told that the repository is public and the mark is not registered yet, and chose this over keeping the drawing private | [packages/brand](../packages/brand/README.md), [brand.md](product/brand.md) |
| D-030 | 2026-12-24 | The ledger of ADR-0003 is approved with its five rules: an event and its amounts are saved together, every amount has two sides, nothing saved is changed or deleted, a repeated request counts once, and every balance is recomputed daily. A captain sees a wrong deduction and, under it, the line that gives the amount back with the reason; nothing is hidden | INV-4, MON-10 to MON-14, [ADR-0003](architecture/adr/0003-money-and-ledger.md) |
| D-031 | 2026-12-24 | One employee may add a ledger line by hand up to a limit, starting at 200 SYP; above it a second person approves. Name and reason are kept in every case | MON-15 |
| D-032 | 2026-12-24 | A top-up agent may owe Nawaina without a limit and hands the cash over periodically, starting with every week. Chosen over a limit per agent, prepaid agents and crediting the captain after the cash arrives. The owner was told that Nawaina then loses what an agent who disappears has collected | MON-16, F044 |
| D-033 | 2026-12-24 | A ride or booking keeps the commission rate of the moment it was ordered, however late it ends or departs | MON-5 |
| D-034 | 2026-12-24 | Fractions of a pound in a commission are kept to a hundredth of a pound; what is smaller is dropped in favour of the captain or the company | MON-2, MON-4 |
| D-035 | 2026-12-24 | The seat record understands parts of a line from the first version. Selling them (F111) stays in the second stage | COACH-14 |
| D-036 | 2026-12-24 | The M0.4 spec is approved with its two slices, and with it three choices made for the owner: the limit for lines by hand counts the whole day of one person on one account, a commission of zero posts nothing, and a hold that ran out has to be claimed again even if the seat is still free | [M0.4 spec](specs/M0.4-money-and-seat-record.md), MON-15 |
