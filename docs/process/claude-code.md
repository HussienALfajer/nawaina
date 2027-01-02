# Claude Code in this project

How the setup works, what it is based on and what it does not cover. Researched on 2026-12-24 from Anthropic's documentation and engineering articles; the list is at the end. Review this file when a new main model arrives.

## What the research says

Advice changed during 2026: less effort in the wording of prompts, more in the setup around the model. These ten points decided how this repository is arranged.

| # | Finding | Source | Here |
| --- | --- | --- | --- |
| 1 | Hand over the whole problem with a way to check the result, and leave the method open. Step lists written for older models hold newer ones back | [1], [10] | Specs describe results; skills state goals and what "finished" means |
| 2 | `CLAUDE.md` holds only what Claude cannot see in the repository. Folder tours, capital letters and "think hard" do harm. Every rule says why | [2], [3] | `CLAUDE.md` is one page; the check limits its size |
| 3 | A rule that must never break belongs in a deny rule, a hook or CI, because text is only advice | [2], [3] | `settings.json`, two guards, the database constraints of ADR-0002 and ADR-0003 |
| 4 | Let Claude interview the owner, write a spec, and build it in a fresh session | [3], [5] | `/spec`, then `/build-slice` in a new session |
| 5 | Write acceptance tests before the code, review them, then protect them | [2] | Steps 1 and 2 of the workflow; the guard asks before one that has merged changes |
| 6 | Running the app end to end finds more than unit tests. Property tests suit rules that must always hold, such as balances | [4] | "Prove" in the workflow; M0.4 proves the ledger and the seat record first |
| 7 | One fresh reviewer, tuned to what matters and with a limit on rounds, is better than several | [4], [6] | `spec-reviewer` compares with the spec, `/code-review` looks for bugs; one round, a second only after something Important |
| 8 | `medium` effort is the default for Opus 5.6 and suits features. Raise it where hidden cases are likely; it does not repair a wrong approach | [1], [5], [7] | The table below |
| 9 | Opus 5.6 tests more than earlier models by itself. Say how much checking is wanted, or simple work becomes slow | [1] | "Checking" in `CLAUDE.md` |
| 10 | Move repeated procedures into skills, and grow their "gotchas" from real failures | [8] | Seven skills, with gotchas only from real failures |

## What is in `.claude/`

| Part | Purpose | Enforced? |
| --- | --- | --- |
| `settings.json` | Opus as the project's model; secrets cannot be read by the file tools; approved features and research cannot be edited; the guards themselves need the owner's yes to change | Yes |
| `hooks/guard-command.mjs` | Refuses commands that lose work or skip the pull request: forced push; push, commit or merge on `main`; merging a pull request directly instead of through auto-merge; hard reset and overwriting files; deleting the documents or history; deleting Docker volumes; dropping a database. Also a command that could wait longer than 30 seconds in front of the session (`waits.mjs`): a loop with `sleep`, `gh run watch`, `adb logcat`. In the background it may wait as long as it likes | Yes, by the text of the command |
| `hooks/guard-edit.mjs` | Refuses edits to merged migrations; asks before an acceptance test that has merged changes | Yes |
| `rules/` | Reminders that load only when a matching file is opened: documents, money and seats, screens | No |
| `skills/` | `/next`, `/spec`, `/build-slice`, `/build-milestone`, `/verify`, `/record-decision`, `/motion` | No |
| `.github/workflows/check.yml` | Runs the parts of `pnpm check` that a pull request can break side by side, and all of them on `main` (D-037); the last job, `check`, fails when one of them failed or was cancelled, or was skipped although the change needs it. It lies outside this folder but part of the same protection | Yes, through the rule on `main` |
| `agents/spec-reviewer.md` | Compares a finished change with its spec | No |
| `agents/critic.md` | Looks at a screen or page with fresh eyes before the owner sees it | No |

The owner's `/polish` and `/sync` skills live in their user folder. They work on their computer, not in the cloud, where only this repository is loaded. `critic` is here for that reason.

### What this does not protect

- A guard reads the text of a command. A script that does the same thing inside passes. Branch protection on the server is the real one: GitHub accepts a change to `main` only through a pull request whose `check` passed (D-010). Tested backups do not exist yet (M1.6, before the test rides).
- Deny rules stop the file tools and recognised shell commands. A program that opens `.env` itself is not stopped, and native Windows has no sandbox. Keep only test values in local `.env` files.
- Settings and hooks load from the folder the session starts in. Start it in the root of the repository.
- Skipping permission prompts (`bypassPermissions`) is meant for isolated machines. Deny rules, ask rules and guards still work there, but nothing else checks a command. Auto mode adds a second model that reviews each risky command. The owner chooses the mode, never Claude. Whoever skips the prompts relies on the guards, on the rule on `main` and on work that is pushed early.

## Models and effort

Start with Opus 5.6 at `medium`. When a result is not good enough, in this order: give Claude a better way to check itself, raise the effort one level, then change the model.

| Work | Model | Effort |
| --- | --- | --- |
| Features, fixes, documents | Opus 5.6 | `medium` |
| Specs, tier T0 (money, seats, permissions, migrations that touch them or real data), a bug that is hard to reproduce, final review | Opus 5.6 | `high` |
| Logo, visual drafts, design system | Opus 5.6 | `medium` |
| Quick exchanges where the owner looks at every result: wording, colours, a first sketch | Opus 5.6 or Sonnet 5.6 | `low` |
| Well-described routine work, when usage limits matter | Sonnet 5.6 | `medium` |
| A side task that reads many files or long logs | A subagent on Haiku 5.5 or Sonnet 5.6 | default |
| Something Opus at `high` failed at, a very large migration, or days of unattended work | Fable 5.2 | `medium`, then `high` |

- `/spec`, `spec-reviewer` and `critic` set `high` themselves, and `/build-milestone` starts a T0 slice with it. `/build-slice` does not, because most slices do not need it: the owner chooses `high` before a T0 slice.
- `xhigh` has no row in the table: visual work ran on it for hours without a reason. A new session does not always take the effort written on its card, so look at the level before the first message.
- `max` is for hard problems worked on without the owner; it can overthink ordinary ones.
- Change the model between tasks, not in the middle: each model has its own cache, so the first message after a switch pays for the whole conversation again.
- Level names do not mean the same amount of work on different models. Do not carry habits over; try again.

Opus 5.6 needs a recent Claude Code. If `opus` still means an older version in the terminal, run `claude update`.

## Cloud or this computer

The cloud is the default (D-041). A [cloud session](https://code.claude.com/docs/en/claude-code-on-the-web) works without the owner's computer, on a machine with 4 processors and 15 GB of memory. The lists follow trials on 2026-12-25 and 2026-12-26: the whole `pnpm check` passed there in 187 seconds, and the admin panel was started and photographed. When a limit falls or a new one appears, change them in the same pull request.

| In the cloud | Only on the owner's computer, and why |
| --- | --- |
| Research, studies, documents, decisions, `/next` | The walk through the mobile apps on the owner's phone, once in a milestone (D-083), with `pnpm phone` and `pnpm try`: the cloud has no cable, and no emulator either, because it has no `/dev/kvm` |
| `/spec`, with the interview and the drawing of the screens on a private page | `pnpm check:phone`, where the slice changed that part itself |
| Server, database, money and seats: code, tests, property tests | Small follow-ups to what the walk showed |
| Admin panel, office system, customer web version: code, browser tests, `/verify`, screenshots | The owner trying the applications and sending small changes one after another |
| The mobile apps: code, logic, screens, widget tests, and with `pnpm pictures` every state by day, by night and with the largest text, and every movement as a film | Both apps in a window, `pnpm window`, for the owner's own tries (Windows). `/polish` and `/sync`, which are in the owner's user folder |
| Reviews: `/code-review`, `/security-review`, `spec-reviewer`, `critic` on pictures of web pages and of the widget tests | What needs a file, a program, a sign-in or a key of that computer: its own Chrome, `ssh` to a server, and later the key that signs the apps |
| The tests of what changed, `pnpm generate`; the full check runs on GitHub (D-084) | A branch that was not pushed, and Claude's memory of earlier sessions |
| Tasks on a schedule | |

GitHub tests both mobile apps on an Android emulator for every pull request that can reach a phone, and on a virtual iPhone after every merge (D-056). That finds what is broken; it does not replace the walk on a phone, which comes once, at the end of a milestone: [workflow.md](workflow.md#the-walk-on-a-phone).

An ordinary cloud session, not a Claude Project: the guards and permission rules of this repository do not run in one.

A change to the server or to the logic of a mobile app that changes no screen stays in the cloud, although it reaches both apps: verify the web applications there, report the mobile apps as "not tried on a phone" and name the phone job of GitHub as the evidence for them.

### In a cloud session

- Before code is built or tested, run `bash scripts/cloud.sh`, and again whenever Docker is not running, for example after a pause. It starts Docker and downloads only what is missing. Documents and research do not need it.
- A command that takes longer than two minutes runs in the background.
- `gh pr` does not work there, because GitHub's GraphQL is refused. `gh api` and `gh run` do. How a pull request is opened and merged from there is in the [Git section](workflow.md#git) of the workflow.
- The guards, rules, skills and agents of this repository load. The owner's personal instructions and Claude's memory do not, so what a task needs from them goes into its first message.
- Push early: a machine that stands idle can be taken away.

### What the pictures and films find

Tried on 2026-12-31 with nine faults that a person had found on a phone or an emulator between S-013 and S-020. Three are still in the app; the others were put back in a copy.

| Fault | First time | Now |
| --- | --- | --- |
| A page is built anew after it has come (S-013) | named by the films | named by the films |
| The strip «بلا إنترنت» hides the phone's clock | in one picture | in the pictures of every page it lies on |
| The name touches the number at the largest text | in the pictures | in the pictures |
| The keyboard covers «أرسل الرمز» | no: the page was drawn where the test had scrolled it to | in the pictures |
| Words break at a text of 130% (S-013) | no: only 100% and 200% were drawn | in the pictures by night |
| An order behind the end of the ride before it (S-014) | no: each page was drawn alone | a test fails (`captain_meets_test.dart`) |
| Waiting time and distance jump (S-014) | no: nobody waits in the invented Nawaina | named by the films (`films_late_test.dart`) |
| The map stays black (S-013) | only a phone shows it | only a phone shows it |
| Android's own message lies over an order (S-014) | only a phone shows it | only a phone shows it |

So a clean set of pictures says nothing about the map, the system's own windows, sound, place, speed and the time a phone needs.

### The environment

The owner creates it once, at [claude.ai/code](https://claude.ai/code) in the menu under the message box, because Claude cannot press anything there.

| Field | Value |
| --- | --- |
| Name | `nawaina` |
| Network access | Full: the owner chose on 2026-12-26 to keep it so |
| Environment variables | none |
| Setup script | the two lines below |

```bash
#!/bin/bash
git clone --depth 1 https://github.com/HussienALfajer/nawaina.git /tmp/nawaina && bash /tmp/nawaina/scripts/cloud.sh setup || true
```

When the setup ends within about five minutes, the files it leaves are kept for about two days and for every session of the environment, so a session starts with Flutter, the browser, the packages and the database already there. The versions come from the repository. Nobody has to paste anything again after an update: `scripts/cloud.sh` fetches the difference.

Tried on 2026-12-26 in the first session of this environment, with nothing repaired by hand: the setup script finished in about 85 seconds, `bash scripts/cloud.sh` found everything in place, the whole `pnpm check` passed in 179 seconds, and a private page was published. The pull request that brought this paragraph was opened there and set to merge by itself. The next session, on a new machine ten minutes later, found the files kept: the script took 20 seconds and downloaded nothing.

## Boards and pages

A page on claude.ai opens only from the account that made it, so a link in these documents is dead for a session of another account. Every page made for the owner therefore gets a copy on disk (D-097): drawings of screens, studies, reports, the page of a milestone, and any other HTML. Pages that belong to the product, and what tests and `pnpm pictures` write under `build/`, are not meant.

The place is `.claude/state/nawaina-archive/` in the main working copy, never in a worktree, because a worktree is thrown away; `git worktree list` names the main one first. Git ignores the folder, because the repository is public and these pages are private (D-011). So it is never added to Git, and `git clean` is never run with `-x` or `-X`.

In the session that makes or changes a page, before it reports:

1. Save everything the page needs in `boards/<number>-<short-name-in-English>/`: `index.html`, its pictures and fonts, and the code it is built from under `source/`. The number is the next free one. A page that changes replaces its own copy instead of getting a second folder.
2. Open the copy from the disk. It has to work without claude.ai.
3. Add or update its line in `START-HERE.md` (link, folder, title, what it is) and in the `index.html` of the archive, where the owner opens boards by their Arabic name.
4. Name the folder to the owner in the report, beside the link.

**In a cloud session** the folder is not there, and what is saved ends with the machine. Hand the owner the same folder as one zip, `boards/<number>-<name>/` with its two lines for the lists, and say in the report that the copy is not saved yet. The next session on the owner's computer puts it in place before its own work. When the archive is missing on a computer, say so and make the folder; do not recreate old boards from memory.

## Writing prompts for this project

A good request has four parts; leave out what the documents already say.

1. **Result:** what a person can do afterwards.
2. **Check:** how we will know, including one thing that could look fine and be wrong.
3. **Limits:** what must not change, and what is out of scope.
4. **Material:** the file, the screenshot, the sketch, the error itself instead of a description of it.

- For something visible, plan a second message with detailed criticism. "Make it better" says nothing; "the price must be the first thing seen, and the button is too close to the map" does.
- When giving several sources, ask what does not match between them.
- When requirements change, say what stays: "everything not marked stays as it was".
- After two corrections that did not help, start a new session with a better request. The failed attempts in the conversation keep pulling the answer back.
- `ultrathink` in a message raises that one message to deeper reasoning. "Think carefully" is ordinary text.

## Left out on purpose

| Not used | Why, and when to reconsider |
| --- | --- |
| A hook that runs all checks at the end of every turn | It would slow the rounds of small changes the owner sends while trying the app. Add it for cloud sessions, where nobody is watching |
| A team of role agents (architect, developer, tester) | Splitting work by job title loses detail at every handover; one session with skills often does better [9], [10] |
| Many MCP servers | Each adds tools to every session. Add one when a task needs it |
| Claude Projects | Not tried yet. Only the owner can start one, with `/send-to-project`. Try it on one task of documents or research, not on code |
| Working on several slices at once | `/build-milestone` builds them one after another. Side by side only when they touch different files, share no migration, API change or generated file |

## Keeping the setup healthy

- A mistake that happens twice becomes, in order of preference: a test or lint rule, a guard, a line in a skill's gotchas, a line in a rule. A mistake that happened once stays a mistake.
- Remove a rule when its reason is gone. After a change of the main model, run `/doctor prompt-audit` and read its proposals.
- `/context` shows what loads at the start; `/permissions` and `/hooks` show the active rules in the terminal.
- Changing a guard means changing its test in the same commit.
- Once a week a cloud task looks at the health of the project and only reports (D-038): the last runs on `main` and how long they took, tests that fail at random, pull requests that wait, documents that disagree with Git or with each other, code that nothing uses any more. It answers on one screen and changes nothing, because nobody is watching when it runs. It is a trial: after the third report, on 2027-01-09, the owner decides whether it stays.
- The aim for the full check on a pull request: the slowest tenth within 8 minutes, then within 7. More important than the number: no failure at random in 30 runs in a row. The weekly report measures both.

## Sources

All by Anthropic. Numbers 1 to 8 and 10 were read in full, 9 in large part; those under "Also used" in part or through summaries.

1. [Getting the most out of Opus 5.6](https://claude.dev/blog/getting-the-most-out-of-opus-5-6/), 21 December 2026
2. [Rethinking Claude Code best practices](https://claude.dev/blog/rethinking-claude-code-best-practices/), 16 December 2026
3. [Best practices for Claude Code](https://code.claude.com/docs/en/best-practices), documentation
4. [How the Claude Code team thinks about verification](https://claude.dev/blog/how-the-claude-code-team-thinks-about-verification/), 16 November 2026
5. [Spending your effort](https://claude.dev/blog/spending-your-effort/), 25 September 2026
6. [How the Claude Code team does code review](https://claude.dev/blog/solving-code-review-at-anthropic/), 15 October 2026
7. [Which Claude model should you build with?](https://claude.dev/blog/which-claude-model-should-you-build-with/), 9 November 2026. It predates Opus 5.6 and speaks of 5.5
8. [How we use skills](https://claude.dev/blog/lessons-from-building-claude-code-how-we-use-skills/), 3 June 2026
9. [When to fold subagents into your main agent loop](https://claude.com/resources/articles/building-agents-when-to-fold-subagents-into-your-main-agent-loop), 22 October 2026
10. [Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses/), 8 December 2026

Also used: [Prompting Claude Opus 5.6](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-6), [Harness design for long-running apps](https://www.anthropic.com/research/harness-design-long-running-apps), [Effective harnesses for long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents), and the documentation pages on [model configuration](https://code.claude.com/docs/en/model-config), [hooks](https://code.claude.com/docs/en/hooks), [permissions](https://code.claude.com/docs/en/permissions), [permission modes](https://code.claude.com/docs/en/permission-modes), [skills](https://code.claude.com/docs/en/skills), [subagents](https://code.claude.com/docs/en/sub-agents) and [memory](https://code.claude.com/docs/en/memory).

Where they disagree, the newer one was followed. Two examples: older guides ask for one feature per session, the December ones for a complete slice; an older prompt guide advises against using subagents to verify, the later articles recommend one fresh reviewer at the end.
