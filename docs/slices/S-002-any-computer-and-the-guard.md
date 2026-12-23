# S-002: The project starts on a fresh computer, and nothing broken slips past the check

- **Status:** ready
- **Milestone:** M0.2
- **Features:** none
- **Rules:** ADR-0001, ADR-0005, D-012
- **Tier:** T1
- **Spec:** [M0.2](../specs/M0.2-skeleton.md)
- **Depends on:** S-001

## Result

Whoever clones the project runs `pnpm bootstrap` and `pnpm start` and has it working, or reads in one sentence what is missing. On GitHub the parts of the check run side by side, and a part that did not run counts as a failure.

## Acceptance criteria

- [ ] AC-1: On a fresh clone with only the requirements named in `README.md`, `pnpm bootstrap`, `pnpm start` and `pnpm check` succeed in that order with nothing done by hand in between, on Windows and on Linux. The check on GitHub uses the same `pnpm bootstrap`.
- [ ] AC-2: Given `pnpm bootstrap` already ran and `.env` was changed by hand, a second run succeeds and leaves `.env` as it was.
- [ ] AC-3: Given Docker is not running, `pnpm start` and `pnpm check` stop within 30 seconds and say so, with what to do and no stack trace.
- [ ] AC-4: Given a port is taken, `pnpm start` stops, names the port and the setting that changes it, and leaves nothing half started.
- [ ] AC-5: Given Ctrl+C, everything `pnpm start` started has ended, and records saved before are there after the next start.
- [ ] AC-6: On GitHub, a run in which one part fails, is cancelled or is skipped ends with a failed `check`. Each case is shown once with a throwaway commit on a draft pull request without auto-merge.
- [ ] AC-7: Given two copies of `pnpm check` run at the same time, both pass, and the developer's own database is unchanged.
- [ ] AC-8: Given a field of the answer is renamed in the server only, then `pnpm check` fails and says how to regenerate the contract and the client.
- [ ] AC-9: Given an answer with an unknown field and an unknown `app` value, the TypeScript client still returns the number.
- [ ] AC-10: Given Docker is missing, `pnpm bootstrap` fails and says so. `pnpm bootstrap --only web` succeeds and is what the web part of the check uses.

## Out of scope

- Installing Docker or the Android SDK for the user.
- The mobile part of the check: S-003.
- Refusing a change that would break installed apps: [backlog](../backlog.md), due before the first store upload. AC-8 notices only forgotten generated files.

## Notes

- `pnpm setup` is a command of pnpm itself, hence `bootstrap`.
- GitHub reports a skipped job as passed, and a job whose predecessor failed is skipped. The last job therefore needs `if: always()` and compares every result with `success`.
