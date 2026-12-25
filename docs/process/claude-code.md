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
| 10 | Move repeated procedures into skills, and grow their "gotchas" from real failures | [8] | Six skills, with gotchas only from real failures |

## What is in `.claude/`

| Part | Purpose | Enforced? |
| --- | --- | --- |
| `settings.json` | Opus as the project's model; secrets cannot be read by the file tools; approved features and research cannot be edited; the guards themselves need the owner's yes to change | Yes |
| `hooks/guard-command.mjs` | Refuses commands that lose work or skip the pull request: forced push; push, commit or merge on `main`; merging a pull request directly instead of through auto-merge; hard reset and overwriting files; deleting the documents or history; deleting Docker volumes; dropping a database | Yes, by the text of the command |
| `hooks/guard-edit.mjs` | Refuses edits to merged migrations; asks before an acceptance test that has merged changes | Yes |
| `rules/` | Reminders that load only when a matching file is opened: documents, money and seats, screens | No |
| `skills/` | `/next`, `/spec`, `/build-slice`, `/build-milestone`, `/verify`, `/record-decision` | No |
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

## Working in the cloud

A [cloud session](https://code.claude.com/docs/en/claude-code-on-the-web) works without the owner's computer. A trial on 2026-12-25 ran this repository there without changing it: 4 processors, 15 GB of memory, Docker, no `/dev/kvm`.

| Work | In the cloud |
| --- | --- |
| Documents, research, specs, reviews | Works as it is |
| Server, database, web applications | Works after the preparation below: `pnpm check --only web` passed in 89 seconds, with an older test browser that was already there |
| Logic and tests of the mobile apps | Works after the same preparation, except the part that downloads the test browser |
| Looking at a phone screen, `/verify` of a mobile app | Not possible: without `/dev/kvm` no emulator runs. GitHub still tests both apps on every pull request that can reach a phone |

What the environment needs. The pieces were tried one by one, never together in a fresh environment:

- `cdn.playwright.dev` among the allowed domains, in addition to the default list;
- the setup script: `apt-get update && apt-get install -y adb && mkdir -p /root/.local/bin && ln -sf /opt/node24/bin/node /root/.local/bin/node`, because the default is Node 22;
- the variable `ANDROID_HOME=/usr/lib/android-sdk`, and `NODE_ENV` not set to `development`: that makes the web pages larger than their limit allows;
- `dockerd` started in the background at the beginning of each session.

`gh pr` does not work there; `gh api` does. Nobody has opened a pull request or turned on auto-merge from there yet. The guards, skills and agents of this repository load, the owner's personal instructions do not.

Until a slice has been built there from start to finish, slices with phone screens stay on the owner's computer.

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
| Working on several slices at once | `/build-milestone` builds them one after another. Side by side only when they touch different files, share no migration, API change or generated file, and at most one of them needs an emulator |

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
