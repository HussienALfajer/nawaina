# S-001: One press in the admin panel reaches the database and comes back

- **Status:** building
- **Milestone:** M0.2
- **Features:** none
- **Rules:** INV-11, INV-12, ADR-0001, ADR-0005
- **Tier:** T1
- **Spec:** [M0.2](../specs/M0.2-skeleton.md)
- **Depends on:** none

## Result

The owner runs `pnpm start`, opens the admin panel, presses «جرّب الاتصال» and sees the number and time under which the server saved the request. `pnpm check` tests that whole path, and every pull request runs it before it can merge.

## Acceptance criteria

- [ ] AC-1: Given the project was started, when the button is pressed in the browser, then the screen shows a number and a Syrian time, and the database holds a record with that number and `admin`. A second press after the success shows a greater number.
- [ ] AC-2: Given the first answer was lost on the way, when the user presses «أعد المحاولة», then the number shown is the one already saved, and there is one record.
- [ ] AC-3: Given 50 requests with the same key at the same moment, then there is one record and all 50 answers carry the same number.
- [ ] AC-4: Given a used key, when it arrives with another `app`, then the answer is `409` with `idempotency_key_reused`, and the record is unchanged. An unknown `app` or a missing key gives `400`.
- [ ] AC-5: Given the database is stopped, when the button is pressed, then the screen shows the database message; when the database is back, a retry succeeds without restarting the server.
- [ ] AC-6: Given the server is stopped, the screen shows the "not reachable" message and no endless progress. Given an answer that takes 5 seconds, the slow message appears before the result.
- [ ] AC-7: Given the computer's clock is set to another time zone, the time shown is still Syrian.
- [ ] AC-8: Given the role the server uses, when it tries to change or drop a table, then PostgreSQL refuses.
- [ ] AC-9: Given `pnpm start` is running, the database, the server and the admin panel do not answer on the computer's address in the local network.
- [ ] AC-10: On GitHub, `check` runs `pnpm check` with the browser and a real PostgreSQL, and fails when one of its tests fails.

## Out of scope

- `pnpm bootstrap`, helpful messages when something on the computer is missing, a check split into parts, and proof that a stale contract is noticed: S-002. Until then `pnpm install` and a copied `.env.example` are enough.
- The other web applications: S-002. The mobile apps: S-003.
- Any look beyond readable, right-to-left and usable on a small phone: M0.3.

## Notes

- T1 stands although `.claude/rules/money-and-inventory.md` calls every migration T0: there is no real data, no money and no seat here (risk tiers in the workflow).
- This slice passes the guide of 25 files, because the first one carries the configuration of the whole repository. That is accepted: a slice without the screen would prove nothing a person can see. The TypeScript client is generated here already; do not write one by hand to save time.
- `node scripts/check.mjs` stays as it is and becomes one part of `pnpm check`. It runs without installing anything, so keep it that way. Changing it is T0.
- The required result on GitHub is named `check`. The job must keep exactly that name, or no pull request can ever merge.
- `ON CONFLICT DO NOTHING` returns no row for the loser; it has to read the winner's record afterwards.
- Update in the same pull request: the "no application code yet" sentences in `CLAUDE.md` and `README.md`, "Checking" in `CLAUDE.md`, and point 3 of "Done means" in the workflow.
