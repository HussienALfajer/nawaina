# S-001: One press in the admin panel reaches the database and comes back

- **Status:** merged
- **Milestone:** M0.2
- **Features:** none
- **Rules:** INV-11, INV-12, ADR-0001, ADR-0005
- **Tier:** T1
- **Spec:** [M0.2](../specs/M0.2-skeleton.md)
- **Depends on:** none

## Result

The owner runs `pnpm start`, opens the admin panel, presses «جرّب الاتصال» and sees the number and time under which the server saved the request. `pnpm check` tests that whole path, and every pull request runs it before it can merge.

## Acceptance criteria

- [x] AC-1: Given the project was started, when the button is pressed in the browser, then the screen shows a number and a Syrian time, and the database holds a record with that number and `admin`. A second press after the success shows a greater number.
- [x] AC-2: Given the first answer was lost on the way, when the user presses «أعد المحاولة», then the number shown is the one already saved, and there is one record.
- [x] AC-3: Given 50 requests with the same key at the same moment, then there is one record and all 50 answers carry the same number.
- [x] AC-4: Given a used key, when it arrives with another `app`, then the answer is `409` with `idempotency_key_reused`, and the record is unchanged. An unknown `app` or a missing key gives `400`.
- [x] AC-5: Given the database is stopped, when the button is pressed, then the screen shows the database message; when the database is back, a retry succeeds without restarting the server.
- [x] AC-6: Given the server is stopped, the screen shows the "not reachable" message and no endless progress. Given an answer that takes 5 seconds, the slow message appears before the result.
- [x] AC-7: Given the computer's clock is set to another time zone, the time shown is still Syrian.
- [x] AC-8: Given the role the server uses, when it tries to change or drop a table, then PostgreSQL refuses.
- [x] AC-9: Given `pnpm start` is running, the database, the server and the admin panel do not answer on the computer's address in the local network.
- [x] AC-10: On GitHub, `check` runs `pnpm check` with the browser and a real PostgreSQL, and fails when one of its tests fails.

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

### Evidence

| Criterion | Where it is proved |
| --- | --- |
| AC-1, AC-2, AC-5, AC-6, AC-7 | `apps/admin/acceptance/connection-check.spec.ts`, in a real browser against a real server and PostgreSQL |
| AC-3, AC-4, AC-8 | `apps/server/acceptance/connection-checks.test.ts` |
| AC-9 | `acceptance/start.test.mjs` runs the real `pnpm start` and tries every IPv4 address of the computer |
| AC-10 | A throwaway draft, [pull request 5](https://github.com/HussienALfajer/nawaina/pull/5), removed the success text on purpose |

Used by hand on Windows as well: two presses, the database stopped and started again, a retry, Ctrl+C, and the records still there afterwards.

### For the next session

- NestJS 12 validates and documents Zod schemas itself (`@Body({ schema })`, `standardSchema`), so `nestjs-zod` is not used; it does not accept version 12 yet. `@Headers` takes no schema, hence the `@IdempotencyKey()` decorator, for every request that writes.
- Without `emitDecoratorMetadata` the request body silently disappears from the contract.
- Hey API fails on TypeScript 7. `packages/api-client` therefore has TypeScript 6 of its own; everything else uses 7.
- Vite refuses a second process for the same project. The tests and `pnpm start` pass `--bypass-lock`, and the port decides instead.
- Docker allows one `container prune` at a time. Test environments start side by side, so that answer is expected and ignored.
- `pnpm start` compiles into the folder the tests run from. The build is incremental so that it writes nothing when nothing changed. Two `pnpm check` at the same time still share that folder and `pnpm generate`: S-002 AC-11 has to solve it.
- On Windows a refused connection to the computer's own network address takes two seconds, so AC-9 takes about 30 seconds there. Asking all addresses at once would shorten it; that changes an acceptance test, which the owner has to approve.
- Correction after the merge, approved by the owner on 2026-12-25: the test of AC-9 waits until `pnpm start` says that Nawaina is running. It used to wait for the address of the admin panel, which appears before the server answers, and failed 5 of 5 times on a fast computer. The criterion is unchanged, and nothing passes now that failed before for a real reason.
- Claude Code may not touch `.env` here. To run the project from a session, set the variables of `.env.example` in the command.
