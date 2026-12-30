---
name: build-slice
description: Build one approved slice from docs/slices end to end - acceptance tests first, then code, proof in the running app, review and pull request. Use when the owner says «ابنِ الشريحة S-004», «نفّذ…», «ابدأ البناء», or names a slice that is ready.
argument-hint: "[S-004]"
---

Build the slice $ARGUMENTS and open its pull request. "Done" is defined in `docs/process/workflow.md`; the criteria are in the slice file.

## Start

Read the slice, its spec and the rules it cites. Check that what it depends on is merged, that no open question decides its outcome, that a slice with a new screen has a drawing the owner approved, linked in the spec (D-021), and for tier T0 that the spec holds the approved list of what the tests prove (D-038). Look for merged tests that the slice makes untrue and that its list does not name, and ask about them now, in one question. If something is missing, say what and stop.

Tell the owner in two sentences what they will have at the end and how you will prove it. Set the slice to `building`.

Look at the last run on `main` (`gh run list --branch main --limit 1`): when it failed, repair that first, in a pull request of its own. Then `git fetch --prune`, create the branch from `origin/main`, and delete local branches that are already merged with `git branch -d`.

For tier T0, remind the owner to set the effort to high if they have not, then write the plan first: the data and constraints, the order of the steps, what could go wrong with money, seats or privacy, and how to undo the change. Compare two approaches where the choice is hard to reverse.

## Tests that define done

Write the acceptance tests in a folder named `acceptance`, one or more per criterion, from the outside, so that any correct solution passes. Run them and check that each fails because the behaviour is missing, not because of a typing error. Commit them, push that commit and write its hash in Notes. How a wrong test may be corrected later is in the Tests section of `docs/process/workflow.md`.

Then go on. For T0 the owner approved with the spec what these tests prove. Compare each test with that list; when one needs a rule that is not there, or another meaning, ask before building on it, because these tests decide what "correct" means for money and seats.

## Build

How is up to you. A thin version through every layer first, then fill it in; commit whenever a part works. When the slice rests on something technical that nobody has tried, try that first, as small as possible. As soon as the layers are joined, use the whole path once in the running app, before filling it in: tests of single files do not see a mistake between the layers, and it costs least now. Real errors are handled where they happen and explained to the user in Arabic that says what to do next.

As soon as the first screen or text stands, and again before the first commit of the app, run the rules that take seconds: `pnpm check --only documents` (sizes, colours and corners written by hand) and `node --test acceptance/mobile-shared-place.test.mjs` (texts in the code). They are part of the full check, which otherwise finds them last.

If building shows that the spec is wrong, change the spec in the same branch and mention it. A criterion, what it takes from the spec, a rule and the approved list of what the tests prove are the owner's: ask before changing one. If the slice cannot be finished and proved in this session, close the part that works.

## Prove

Run the tests for what you changed. Then start the app and use the flow as the person in the spec would, with a slow or lost connection and a mistake included. The project's `verify` skill says how far to go, how to start and how to drive it with `pnpm try`.

For screens, look at every state on a small phone, right-to-left, put them beside the approved drawing, then have the `critic` agent review them. For a mobile app `pnpm pictures` draws them, and `pnpm pictures films` every movement; draw them while you build, because one group in one look takes about 15 seconds. One round; a second only when the first found something important. Where the screen has to differ from the drawing, show the owner both.

## Review

Run in parallel, on the committed change:

- the `spec-reviewer` agent, given the slice path and the base branch;
- `/code-review` (`high` for T0);
- `/security-review` for T0.

Start the `critic` and these reviewers together, once the flow works and before polishing, and wait for all of them. Then fix everything in one pass, build the app once, and look at every changed state in one walk. Do not build, install and film again for each finding.

Fix the real findings and note why the others were dropped. One round is the rule. A second one only when the first found something Important, and only on the new changes; what is still open goes to the owner. An acceptance test corrected after the review goes back to `spec-reviewer` before the push.

## Close

Run the full check once, after the last change, with no emulator, browser or other tests beside it: it takes about eight minutes, and its tests measure seconds. The flows on a phone are GitHub's work (D-059). In the same branch: tick the criteria with their evidence, set the slice to `merged` (it becomes true when the branch lands), update `docs/roadmap.md`, and write in Notes what the next session should know, failed attempts included. If a mistake happened twice, turn it into a test, a rule or a gotcha below.

Open the pull request: what a person can do now, evidence, risks, how to undo it, what the owner must do. When the slice needs the walk on the owner's phone and it has not been done, leave auto-merge off and give the owner the message for it ("The walk on a phone" in `docs/process/workflow.md`). Otherwise turn on auto-merge and the monitor at once, as the Git section of `docs/process/workflow.md` describes, and follow the pull request until it has merged. Report in Arabic as described at the end of the workflow document.

## Gotchas

Grown from real failures.

- GitHub's computer is several times slower than the owner's. A test that must act while something is under way holds the answer itself, with a promise it resolves, and never relies on seconds (S-006). Run a new browser test once with the processor slowed down (`Emulation.setCPUThrottlingRate`, 8) before the pull request.
- In four of the first six slices an acceptance test measured the wrong thing. Before committing them, look up every count, text and size they expect in the slice or the spec, not in your memory.
- S-013 was built in one hour and took more than two more to prove. What cost time without need: reviews one after another, each with its own round of fixes and builds; the smallest phone with the largest text looked at last, although it changed four pages; the full check as the first look at the rules of the look. In that order: quick rules, smallest phone with the largest text, all reviews at once, one pass of fixes, film once, full check.
- A phone, a server or a location that answers at once in a test hides what happens while somebody waits. Two reviews found orders that began at an old place, because the invented phone always knew where it was. For everything asked over a line or from a sensor, write one test with an answer that takes 5 seconds and one with none.
- What a live message repeats counts every 3 seconds. Measure it for the longest real case before adding a field: the way of a 20 km ride would have cost 580 KB in 15 minutes, against a limit of 300 (S-013).
- A helper script never reads or sources `.env`, not even for a port: give the variables of `verify` by hand.
- A run of more than a few minutes starts after the last change, never before it. A test that can hang gets an end from outside, `timeout 300 flutter test …`: an endless loop in a widget test cost ten minutes in S-014.
- Run `pnpm format` before the full check: the only full check of S-006 failed on formatting alone.
- Never write a commit or a push behind a check with `;` or a new line: join them with `&&`. S-014 pushed a commit that did not compile.
- Where a phone or an emulator is at hand, ride once by hand with both apps before the reviews, not after them; in the cloud the walk comes last (D-061). In S-014 forty tests and two reviews passed over an order that nobody could see behind the end page; the first ride found it.
