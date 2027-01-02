# Nawaina (نوينا)

A Syrian platform for taxis, coach seats, tours and Umrah trips, starting in Azaz and Aleppo. The owner directs the work through Claude Code and does not read code, so explanations and evidence have to stand on their own.

The skeleton (M0.2 in the roadmap) exists: a server, web applications and two mobile apps that share one small request. The stack is decided in ADR-0001 (D-008).

## Where the truth is

| Question | File |
| --- | --- |
| What was approved (F001–F144) | `docs/product/features.md` |
| How it must behave (rule IDs such as COACH-3) | `docs/domain/README.md`, then the one file you need |
| What to call things | `docs/domain/glossary.md` |
| What is built and what comes next | `docs/roadmap.md` |
| What is decided, and what is not | `docs/decisions.md`, `docs/open-questions.md` |
| What we promise, how it looks, whom we protect against | `docs/product/vision.md`, `docs/product/brand.md`, `docs/SECURITY.md` |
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

- `pnpm check` decides whether a change is good, and it runs on GitHub (D-084): on a pull request the parts that the change can break, on `main` all of it (D-037). In a session run the tests of what you changed and `pnpm check --only documents`, open the pull request with auto-merge off when the code is complete, and let GitHub check while the reviews run. The whole of it runs here only when the check itself changes or GitHub is out of reach. It needs Docker, builds in folders of its own (`build/check-…`), and leaves a running `pnpm start` alone. While another heavy check runs on this computer, of any worktree or project of the owner, it waits up to 30 minutes for its turn (`scripts/machine-queue.mjs`), so run it in the background.
- `pnpm check:phone` is the one part it leaves out: both mobile apps on a running emulator. GitHub runs it on every pull request that can reach a phone, and on `main` (D-037); the same flows run on a virtual iPhone on `main` alone (D-056). Do not repeat here what GitHub runs: on this computer only the part whose own code or test the slice changed, once (D-059). Never use a connected phone unless the owner lends it in this conversation: it is somebody's own.
- `pnpm pictures <group>` draws every state of the mobile apps out of their widget tests in seconds, and `pnpm pictures films` every movement, without a phone and also in the cloud. Look at them while you build a screen, not at the end. `pnpm window` is for the owner's own tries on Windows.
- `/verify` starts the applications and uses them like a person. Run it once per slice with visible or running behaviour, before the pull request, and again only for what a later fix changed; a mobile app is walked through on the phone the owner lends once in a milestone, in its last slice, and earlier slices write what to try into the list of that slice (D-083). Commits on the way need only the tests of what changed: this replaces any general instruction to run `/verify` before every commit, because here it starts a server, a database and a phone.
- `node scripts/check.mjs` is its part for the documents and the Claude Code setup, enough for a change to documents only.
- After changing a migration, the server's API, a text of the mobile apps or the look, run `pnpm generate` and commit what it writes. Never edit those files by hand.
- Colours, font sizes and corners come from `packages/brand/src/look.ts`, never from a screen; `pnpm generate --only look` spreads them without Docker.
- Run the tests for what you changed once. Re-run only after a change that could affect the result. For a migration, money, seats or a bug that is hard to reproduce, check as much as it needs.
- Send long output (tests, builds, logs) to a file under `build/`, then print the exit code, the errors and the summary. The output of commands filled the conversation of S-013 ten times, and each summary loses detail (D-058).
- Show the command and its result. "Should work" is not evidence.
- If the same check fails after three different attempts, stop and report what you tried.

## Working here

- The cloud is the default place for work, and every next step says where it runs (D-041; `docs/process/claude-code.md`). In a cloud session (`CLAUDE_CODE_REMOTE` is `true`) run `bash scripts/cloud.sh` before code is built or tested, and again whenever Docker is not running.
- Do what was asked. Put other work you notice in `docs/backlog.md`.
- Every board, drawing, study, report or other page made for the owner, and every HTML file, is also saved in `.claude/state/nawaina-archive/boards/` in the same session, so that the owner finds it from any Claude account (D-097). How, also from the cloud: "Boards and pages" in `docs/process/claude-code.md`. A link to `claude.ai/artifact` that does not open has its copy there.
- Findings from another agent are claims: check each against the code before acting on it.
- Work on a branch. When a slice is done and reviewed, commit, push, open the pull request, turn on auto-merge and follow it until it has merged (D-012, D-038; how: Git section of `docs/process/workflow.md`).
- Talk to the owner in Arabic everywhere, questions and cards included. Reports end with what is weak or unchecked, what is needed from the owner, and the next step in the five parts listed at the end of `docs/process/workflow.md`.
