# How work gets done

From an idea to merged code. The reasons behind it, with sources, are in [claude-code.md](claude-code.md). The owner's version, in Arabic, is [the guide](../guide/claude-code-guide.ar.md).

## The loop

| Step | What happens | Who decides | Where |
| --- | --- | --- | --- |
| 1. Spec | Claude interviews the owner about one feature or milestone, one question at a time, starting with the answers that would change the design, and writes the spec with acceptance criteria and a list of slices | The owner approves the spec | `/spec F020`, its own session |
| 2. Acceptance tests | In the build session, before any code: tests that describe the result from outside, seen failing for the right reason, then committed | For tier T0 the owner approves what they check, in plain Arabic. Otherwise Claude continues | `/build-slice S-004`, a fresh session |
| 3. Build | One slice, end to end: data, server, screen | Claude chooses the method | same session |
| 4. Prove | Run the tests for what changed, then use the running app as a person would, including something that should fail | Evidence, not claims | same session |
| 5. Review | A fresh agent compares the change with the spec; `/code-review` looks for bugs; tier T0 adds `/security-review` | Claude fixes what is real and says why it dropped the rest | same session |
| 6. Pull request | What changed, evidence, risks, how to undo it, what the owner must do | The owner merges | GitHub |
| 7. Close | Roadmap updated in the same pull request; repeated mistakes become a test, a rule or a line in a skill | Claude | same pull request |

Small things skip steps: a wording or colour change needs no spec. The test is whether someone could reasonably build it in two different ways. If yes, write the spec.

## Risk tiers

The change decides the tier, not the person in a hurry. When a slice touches two tiers, the higher one counts.

| Tier | What belongs here | Extra care |
| --- | --- | --- |
| **T0 critical** | Money and commissions; seats and places; sign-in and permissions; personal documents; emergency; migrations on real data; anything in `.claude/hooks/`, the settings or `scripts/check.mjs` | Plan first. Property tests and simultaneous requests. Effort `high`. `/code-review high` and `/security-review`. The owner merges after reading the summary of risks |
| **T1 core** | Ordering and matching rides, booking flows, office daily work, notifications | Acceptance tests, reviewer against the spec, `/code-review` |
| **T2 peripheral** | Texts, layout, reports that change nothing, internal tools, documents | The checks that exist, and a look at the result |

## Slices

A slice is the smallest change a person can use or see from start to finish, for example "the customer picks a seat and it is held for ten minutes". Not "all the tables" or "all the screens".

- It fits one session and one pull request that can be reviewed in one sitting. As a guide, more than about 25 hand-written files means two slices.
- Slices that touch the same files run one after another, never at the same time.
- One file per slice in [slices/](../slices/README.md).

## Done means

1. Every acceptance criterion in the slice has a test or a recorded observation, and passes.
2. The app was run and the flow was used. For screens: screenshots of the normal, empty, loading, error and offline states, right-to-left, on a small phone.
3. The project check passes: `node scripts/check.mjs` today, one command that includes it once code exists.
4. The review found nothing important that is still open.
5. The roadmap and any rule that changed are updated.
6. The report names what is weak, what was not checked and what the owner must do.

If one of these cannot be met, the slice is not done, and the report says which one and why.

## Tests

- Choose tests that are hard to fool: first the real flow end to end, then properties that must always hold (balances, one winner per seat, repetition changes nothing), then unit tests for tricky calculations.
- Name the rule in the test: `COACH-3 keeps a declared payment when the deadline passes`.
- Tests use a real PostgreSQL and invented people.
- Acceptance tests live in folders named `acceptance` and are committed before the code. Changing one afterwards needs the owner's approval, and the guard asks for it. If a test is wrong, say so instead of bending the code or the test.
- A flaky test is a bug: find the cause. Do not add waits or retries to hide it.
- Run the tests for what changed once, and the full check once at the end. Repeat only after a change that could affect the result.

## When to stop and ask

- A rule in `docs/domain/` contradicts the request, or an open question (Q, L or U) decides the outcome.
- The same check still fails after three different attempts. Report what was tried and what it showed.
- The step sends something out, spends money, deletes data, or touches production or real people.
- The slice turns out to be two slices.

Everything else that can be undone: decide, continue and mention the choice in the report.

## Sessions

- One session, one purpose. Start a fresh one to build from a spec; continue the same one for corrections to the same slice.
- A session starts from files, not from memory: `/next` reads the roadmap, the open slices and Git, and says what comes next.
- A session that ends mid-slice writes the state in the slice file under **Notes**: what works, what does not, what was tried and why it failed. Then it commits on the branch.
- Work noticed on the way goes to [backlog.md](../backlog.md), not into the change.

## Git

- A branch per slice, `s-004-seat-hold`. Nothing is committed to `main` directly; a guard refuses it.
- Commit after each meaningful part with its tests passing. The message says why. End it with the attribution line Claude Code provides.
- The pull request leaves merging to the owner. A merge must never deploy to production by itself.

## Reports to the owner

In Arabic, in plain words, shortest useful form: what now works, how it was proved, what is weak or unchecked, **what is needed from you**, and the next step. The next step always has four parts, because the owner has to set them before sending:

1. the exact message, in its own code block;
2. here or in a new session;
3. the model, from the table in [claude-code.md](claude-code.md#models-and-effort);
4. the effort, with half a sentence on why this step needs it.
