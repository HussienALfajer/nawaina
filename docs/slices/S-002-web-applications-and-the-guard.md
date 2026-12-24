# S-002: Every web application works on any computer, and nothing broken slips past the check

- **Status:** merged
- **Milestone:** M0.2
- **Features:** none
- **Rules:** INV-11, ADR-0001, ADR-0005, D-012
- **Tier:** T1
- **Spec:** [M0.2](../specs/M0.2-skeleton.md)
- **Depends on:** S-001

## Result

Whoever clones the project runs `pnpm bootstrap` and `pnpm start` and has the admin panel, the office system and the customer web version working, or reads in one sentence what is missing. On GitHub the parts of the check run side by side, and a part that did not run counts as a failure.

## Acceptance criteria

The other web applications:

- [x] AC-1: Given the project was started, when the button is pressed in the office system and in the customer web version, then a number and a Syrian time appear, and the database holds the record with that application's own name. A second press after the success shows a greater number.
- [x] AC-2: Given the server is stopped, both show the "not reachable" message, and a retry succeeds once it is back.
- [x] AC-3: A text or a time limit changed in the shared place changes in all three web applications.
- [x] AC-4: The customer web version sends at most 150 KB of compressed files on the first visit, and the check fails above that.

Any computer:

- [x] AC-5: On a fresh clone with only the requirements named in `README.md`, `pnpm bootstrap`, `pnpm start` and `pnpm check` succeed in that order with nothing done by hand in between, on Windows and on Linux. The check on GitHub uses the same `pnpm bootstrap`.
- [x] AC-6: Given `pnpm bootstrap` already ran and `.env` was changed by hand, a second run succeeds and leaves `.env` as it was.
- [x] AC-7: Given Docker is missing, `pnpm bootstrap` fails and says so. Given Docker is not running, `pnpm start` and `pnpm check` stop within 30 seconds and say so, with what to do and no stack trace.
- [x] AC-8: Given a port is taken, `pnpm start` stops, names the port and the setting that changes it, and leaves nothing half started.
- [x] AC-9: Given Ctrl+C, everything `pnpm start` started has ended, and records saved before are there after the next start.

The guard:

- [x] AC-10: On GitHub, a run in which one part fails, is cancelled or is skipped ends with a failed `check`. Each case is shown once with a throwaway commit on a draft pull request without auto-merge.
- [x] AC-11: Given two copies of `pnpm check` run at the same time, both pass, and the developer's own database is unchanged.
- [x] AC-12: Given a field of the answer is renamed in the server only, then `pnpm check` fails and says how to regenerate the contract and the client.
- [x] AC-13: Given an answer with an unknown field and an unknown `app` value, the TypeScript client still returns the number.
- [x] AC-14: Given a new folder in `apps/` without tests, `pnpm check` fails and names it.

## Out of scope

- Installing Docker or the Android SDK for the user.
- The mobile apps and their part of the check: S-003.
- Installing the office system and selling offline: phase 2.
- Shared components and appearance: M0.3. Share the client, the texts and the behaviour of the request only.
- Refusing a change that would break installed apps: [backlog](../backlog.md), due before the first store upload. AC-12 notices only forgotten generated files.

## Notes

- `pnpm setup` is a command of pnpm itself, hence `bootstrap`.
- GitHub reports a skipped job as passed, and a job whose predecessor failed is skipped. The last job therefore needs `if: always()` and compares every result with `success`.
- 150 KB is a starting value, not a measurement from Syria: ADR-0001 asks for light pages, and React with its renderer takes roughly 60 KB. Raise it on purpose, in a pull request that says why.
- This slice passes the guide of 25 files: every web application needs its own configuration, screen and tests. The screen and its styles are copied on purpose, because shared components and appearance belong to M0.3.

### Evidence

| Criterion | Where it is proved |
| --- | --- |
| AC-1, AC-2 | `packages/test-environment/acceptance/web-application.ts`, run by the acceptance folder of each new application in a real browser |
| AC-3 | `acceptance/shared-place.test.mjs`. Also seen on 2026-12-24: one changed text and one changed limit appeared in all three running applications |
| AC-4 | `apps/customer-web/acceptance/first-visit.spec.ts`, with a page made too heavy on purpose |
| AC-5 | Windows: a fresh clone, the three commands in order; it had ports and a database name of its own from the environment, to leave the owner's project alone. Linux: [this run](https://github.com/HussienALfajer/nawaina/actions/runs/51472610827) on a new GitHub machine, Ctrl+C included |
| AC-6, AC-12, AC-14 | `acceptance/fresh-copy.test.mjs`, in a copy without anything Git ignores |
| AC-7, AC-8, AC-9 | `acceptance/start-any-computer.test.mjs` with the real commands and a real Ctrl+C on both systems; a missing Docker in `acceptance/fresh-copy.test.mjs`. "Not running" is a Docker address that refuses and one that never answers; Docker Desktop itself was not stopped, because other projects use it |
| AC-10 | Throwaway [pull request 7](https://github.com/HussienALfajer/nawaina/pull/7): a part that [failed](https://github.com/HussienALfajer/nawaina/actions/runs/51473004501), was [skipped](https://github.com/HussienALfajer/nawaina/actions/runs/51473087315) and was [cancelled](https://github.com/HussienALfajer/nawaina/actions/runs/51473219558) |
| AC-11 | Two `pnpm check` in the same folder at once, both passed; the content of the developer's `connection_checks` was the same before and after |
| AC-13 | `packages/api-client/acceptance/tolerance.test.ts` |

### For the next session

- pnpm 12 installs missing packages by itself before it runs any script, so `pnpm bootstrap` finds them there already.
- Every run of the check builds in `build/check-<id>` inside each application (`BUILD_FOLDER`). Whatever S-003 builds must go there too, or two checks disturb each other again.
- S-003 adds its part as a group in `scripts/check-all.mjs`, a job in `check.yml` and a name in `needs`. `scripts/check-workflow.test.mjs` fails when one of the three is missing. `pnpm bootstrap --only …` does not exist yet; it is AC-10 of S-003. "Every application has tests" knows Playwright and Vitest only, so the Flutter apps need a runner there.
- On Windows a program inherits whether it ignores Ctrl+C, and Claude Code's shell switches it off. The test switches it on again; a Ctrl+C that "does not work" in a session may be only that.
- A test that expects the check to fail cannot tell why it failed. Look at the message, as AC-12 and AC-14 do.
- A test run that is killed can leave a container and a volume named `nawaina-test-…`. A guard refuses to delete volumes, so ask the owner.
