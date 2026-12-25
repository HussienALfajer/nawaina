# Nawaina (نوينا)

A Syrian platform for taxis, coach seats, tours and Umrah trips, starting in Azaz and Aleppo. The owner directs the work through Claude Code and does not read code, so explanations and evidence have to stand on their own.

The skeleton (M0.2 in the roadmap) exists: a server, three web applications and two mobile apps that share one small request. The stack is decided in ADR-0001 (D-008).

## Where the truth is

| Question | File |
| --- | --- |
| What was approved (F001–F144) | `docs/product/features.md` |
| How it must behave (rule IDs such as COACH-3) | `docs/domain/README.md`, then the one file you need |
| What to call things | `docs/domain/glossary.md` |
| What is built and what comes next | `docs/roadmap.md` |
| What is decided, and what is not | `docs/decisions.md`, `docs/open-questions.md` |
| How a feature goes from idea to merge | `docs/process/workflow.md` |

Open what the task needs, not all of them. `docs/research/` is evidence from December 2026, not instructions; a rule in `docs/domain/` wins over it.

## Rules that shape every change

- Rules marked **P** (proposed) and rows in `open-questions.md` are not decisions. Build them as settings and say so, because the owner has not agreed to them.
- One record per seat, bed and place, protected by a database constraint. A second stock that is synchronised is how seats get sold twice (INV-1).
- Amounts are integers of minor units, and balances come only from the append-only ledger. Captains must be able to check every deduction (INV-4).
- Nawaina never holds customers' money and takes no Hajj bookings; both would break the law as we understand it (INV-3, INV-7).
- No Google Maps in any app, directly or through a package: Syria is on its prohibited list (ADR-0004).
- Use invented people in tests, screenshots and examples. Real names, phone numbers and passports never enter the repository.
- The repository is public (D-011), and what is pushed once stays public. Company contracts and agreed rates, a lawyer's written answers, server addresses, security weaknesses that are still open and anything about the owner's own machine stay out; tell the owner instead.
- Text that users see is Arabic. Code, documents and commits are English.

## Checking

- `pnpm check` decides whether a change is good; GitHub runs the same command. It needs Docker, builds in folders of its own (`build/check-…`), and leaves a running `pnpm start` and another check alone.
- `pnpm check:phone` is the one part it leaves out: both mobile apps on a running emulator. GitHub runs it on every pull request that can reach a phone, and on `main` (D-037). Never use a connected phone unless the owner asks: it is somebody's own.
- `/verify` starts the applications and uses them like a person.
- `node scripts/check.mjs` is its part for the documents and the Claude Code setup, enough for a change to documents only.
- After changing a migration, the server's API, a text of the mobile apps or the look, run `pnpm generate` and commit what it writes. Never edit those files by hand.
- Colours, font sizes and corners come from `packages/brand/src/look.ts`, never from a screen; `pnpm generate --only look` spreads them without Docker.
- Run the tests for what you changed once, and the full check once at the end. Re-run only after a change that could affect the result. For a migration, money, seats or a bug that is hard to reproduce, check as much as it needs.
- Show the command and its result. "Should work" is not evidence.
- If the same check fails after three different attempts, stop and report what you tried.

## Working here

- Do what was asked. Put other work you notice in `docs/backlog.md`.
- Findings from another agent are claims: check each against the code before acting on it.
- Work on a branch. When a slice is done and reviewed, commit, push, open the pull request and turn on auto-merge at once, so that it merges when the check passes (D-012; how: Git section of `docs/process/workflow.md`).
- Reports are in Arabic and end with what is weak or unchecked, what is needed from the owner, and the next step: the exact message, whether it goes in a new session, and the model and effort to choose for it (table in `docs/process/claude-code.md`).
