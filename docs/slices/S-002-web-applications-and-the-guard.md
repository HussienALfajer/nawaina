# S-002: Every web application works on any computer, and nothing broken slips past the check

- **Status:** building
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

- [ ] AC-1: Given the project was started, when the button is pressed in the office system and in the customer web version, then a number and a Syrian time appear, and the database holds the record with that application's own name. A second press after the success shows a greater number.
- [ ] AC-2: Given the server is stopped, both show the "not reachable" message, and a retry succeeds once it is back.
- [ ] AC-3: A text or a time limit changed in the shared place changes in all three web applications.
- [ ] AC-4: The customer web version sends at most 150 KB of compressed files on the first visit, and the check fails above that.

Any computer:

- [ ] AC-5: On a fresh clone with only the requirements named in `README.md`, `pnpm bootstrap`, `pnpm start` and `pnpm check` succeed in that order with nothing done by hand in between, on Windows and on Linux. The check on GitHub uses the same `pnpm bootstrap`.
- [ ] AC-6: Given `pnpm bootstrap` already ran and `.env` was changed by hand, a second run succeeds and leaves `.env` as it was.
- [ ] AC-7: Given Docker is missing, `pnpm bootstrap` fails and says so. Given Docker is not running, `pnpm start` and `pnpm check` stop within 30 seconds and say so, with what to do and no stack trace.
- [ ] AC-8: Given a port is taken, `pnpm start` stops, names the port and the setting that changes it, and leaves nothing half started.
- [ ] AC-9: Given Ctrl+C, everything `pnpm start` started has ended, and records saved before are there after the next start.

The guard:

- [ ] AC-10: On GitHub, a run in which one part fails, is cancelled or is skipped ends with a failed `check`. Each case is shown once with a throwaway commit on a draft pull request without auto-merge.
- [ ] AC-11: Given two copies of `pnpm check` run at the same time, both pass, and the developer's own database is unchanged.
- [ ] AC-12: Given a field of the answer is renamed in the server only, then `pnpm check` fails and says how to regenerate the contract and the client.
- [ ] AC-13: Given an answer with an unknown field and an unknown `app` value, the TypeScript client still returns the number.
- [ ] AC-14: Given a new folder in `apps/` without tests, `pnpm check` fails and names it.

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
