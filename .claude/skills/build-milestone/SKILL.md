---
name: build-milestone
description: Build every approved slice of a milestone, one after another, until all are merged, and speak to the owner only when a person is needed. Use when the owner says «ابنِ المرحلة M1.1», «ابنِ كل الشرائح الجاهزة», «نفّذها كلها دون أن تسألني», or wants to come back and find the work merged. For one slice use build-slice.
argument-hint: "[M1.1 | S-008 S-009 …]"
---

Bring these slices to `main`: $ARGUMENTS

Finished when every slice is merged and the last run on `main` has passed, or when what is left needs the owner and you have said exactly what.

## Before the first slice

Collect everything only the owner can give, in one card, while they are still here: open questions that decide an outcome, accounts, downloads, money. Then check that the spec is approved, that every new screen has an approved drawing (D-021), and that each T0 slice has its approved list of what the tests prove (D-038). A slice that lacks one of these stays out of the run, because work built on something nobody approved gets thrown away.

Say in at most ten lines what is built, in which order, and what is left out and why. If the owner already said to start, start.

In M1.1, start only after two of its slices were built with `/build-slice` without a question to the owner between them. Until then say so and offer `/build-slice`.

## The run

- You coordinate and keep your own context small. Each slice goes to a fresh subagent in its own worktree that follows the `build-slice` skill up to its pull request. Give it the slice path, its own ports and `COMPOSE_PROJECT_NAME` (see the `verify` skill), and what the slice before it learned. Start the subagent of a T0 slice with `effort: high`; the others inherit yours.
- One after another. Two at once only when they touch different files, share no migration, API change or generated file. Only the last slice with a mobile app waits for the owner's phone, with the list of the whole milestone (D-083).
- You, not the subagent, turn on auto-merge and the monitor once its reviews are done, but not for the last slice, which waits for the walk; when `mcp__ccd_pr__get_status` does not show the pull request, bind it first with `mcp__ccd_pr__bind_pr`. In a cloud session both are done as the Git section of `docs/process/workflow.md` describes. Follow each one until it has merged. The app wakes you for a failed check or a conflict, not for a merge: look yourself before the next slice. The next one starts from the updated `origin/main`.
- Leave the owner's checkout alone during the run. Update it once, at the end.

## Decisions

Take the recommended option for anything that can be undone and write it in the slice file under Notes. Stop that slice, not the run, for a business rule, money, permissions, personal data, a change to an approved screen, to a criterion, to the approved list of what the tests prove or to a merged acceptance test, or a check that reached the limit of attempts in `CLAUDE.md`. Then go on with a slice that does not depend on it.

## Report

As described at the end of `docs/process/workflow.md`, for the whole run: what a person can do now; a table of slice, pull request and state; every acceptance test that was corrected, with those that let more through marked; the decisions you took, numbered so that they can be answered «أوافق على الكل عدا 3»; what stopped and why.

## Gotchas

Grown from real failures in the owner's other projects.

- A watcher that ends on a failed check leaves the run standing still for hours.
- Two builders with the same fixed port fail each other's tests.
- The first run of this skill is a trial: build two slices, then compare questions asked, time and faults with the slices built by hand, and correct this file.
