---
name: build-slice
description: Build one approved slice from docs/slices end to end - acceptance tests first, then code, proof in the running app, review and pull request. Use when the owner says «ابنِ الشريحة S-004», «نفّذ…», «ابدأ البناء», or names a slice that is ready.
argument-hint: "[S-004]"
---

Build the slice $ARGUMENTS and open its pull request. "Done" is defined in `docs/process/workflow.md`; the criteria are in the slice file.

## Start

Read the slice, its spec and the rules it cites. Check that what it depends on is merged, that no open question decides its outcome and, when it has a new screen, that the spec links a drawing the owner approved (D-021). If something is missing, say what and stop.

Tell the owner in two sentences what they will have at the end and how you will prove it. Create the branch. Set the slice to `building`.

For tier T0, remind the owner to set the effort to high if they have not, then write the plan first: the data and constraints, the order of the steps, what could go wrong with money, seats or privacy, and how to undo the change. Compare two approaches where the choice is hard to reverse.

## Tests that define done

Write the acceptance tests in a folder named `acceptance`, one or more per criterion, from the outside, so that any correct solution passes. Run them and check that each fails because the behaviour is missing, not because of a typing error. Commit them.

For T0, describe to the owner in plain Arabic what each test checks and wait for approval, because these tests decide what "correct" means for money and seats. For T1 and T2, go on.

## Build

How is up to you. A thin version through every layer first, then fill it in; commit whenever a part works. Real errors are handled where they happen and explained to the user in Arabic that says what to do next.

If building shows that the spec is wrong, change the spec in the same branch and mention it. If it shows the slice is really two, stop at the first one.

## Prove

Run the tests for what you changed. Then start the app and use the flow as the person in the spec would, with a slow or lost connection and a mistake included. The project's `verify` skill says how to start and drive it.

For screens, look at screenshots of every state on a small phone, right-to-left, put them beside the approved drawing, then have the `critic` agent review them. Two rounds at most. Where the screen has to differ from the drawing, show the owner both.

## Review

Run in parallel, on the committed change:

- the `spec-reviewer` agent, given the slice path and the base branch;
- `/code-review` (`high` for T0);
- `/security-review` for T0.

Check each finding against the code. Fix the real ones, note why the others were dropped, and review only the new changes afterwards. Two rounds at most; what is still open goes to the owner.

## Close

Run the full check once. In the same branch: tick the criteria with their evidence, set the slice to `merged` (it becomes true when the branch lands), update `docs/roadmap.md`, and write in Notes what the next session should know, failed attempts included. If a mistake happened twice, turn it into a test, a rule or a gotcha below.

Open the pull request: what a person can do now, evidence, risks, how to undo it, what the owner must do. Turn on auto-merge at once, as the Git section of `docs/process/workflow.md` describes. Report in Arabic as described at the end of the workflow document.

## Gotchas

Grown from real failures. None yet.
