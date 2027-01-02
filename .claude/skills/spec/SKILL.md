---
name: spec
description: Interview the owner about a feature or milestone and write its spec, acceptance criteria and slices, without building anything. Use when the owner wants to define, plan or detail a feature («حدّد ميزة…», «اكتب مواصفات…», «خطّط لـ…»), or when a request could reasonably be built in two different ways.
argument-hint: "[F020 | M2.2 | a few words]"
effort: high
---

Produce a spec that a fresh session can build from without asking the owner anything: $ARGUMENTS

Finished when the owner has approved the drawn screens and `docs/specs/<IDs>-<name>.md`, its slices exist in `docs/slices/`, both index tables list them, and everything is committed on a branch.

## Before the interview

Read the features in `docs/product/features.md`, the domain files they belong to, and the open questions they touch. Read the research note behind them when a rule is marked **P**. Look at the code that already does something similar.

Then list for yourself what is still unclear. Drop what the documents answer and what has an obvious default.

## The interview

- In Arabic, one question at a time, most consequential first: what would change the data, the money or the flow comes before what would change a label.
- Each question explains in a sentence why it matters, offers three or four realistic answers with the recommended one first, and avoids technical words. The owner knows the market, not the code.
- Bring up what they may not have thought of: two people at the same moment, no internet, someone who changes their mind halfway, someone who cheats, the clerk's mistake.
- For something people will see, show a quick clickable draft with invented data before asking about details. It is faster to react to than a description.
- Stop when the answers no longer change the design. Usually five to ten questions are enough.

If an answer settles an open question or a **P** rule, record it with the `record-decision` skill.

## The screens

The owner approves every new screen before anything behind it is built (D-021). Skip this part when nobody will see anything new.

- Draw them after the interview and before the data and interfaces, because what a screen shows decides what the server has to send.
- A private page the owner can click through on a phone, in the style and with the components of the design system, moving as the `motion` skill says, with invented people. Include the states that change the layout: empty, loading, error, offline.
- Look at it as rendered first. Then ask for changes and repeat until the owner approves in their own words. Silence is not approval.
- Draw a whole journey on one page, from the first tap to the end, and ask for one approval of all of it. Screen by screen, the owner answers the same question many times and never sees how the parts fit.
- Save a copy of the page in the archive of boards each time the owner is asked to look ("Boards and pages" in `docs/process/claude-code.md`, D-097).
- Put the link and the date under Screens in the spec. A later change to an approved screen goes back to the owner.

## Writing

Use `docs/specs/_template.md`. Put what is expensive to change first: data, constraints, interfaces. Every acceptance criterion can be observed from outside and can fail. Every number the owner may change goes under Settings.

Cut it into the fewest slices that one session each can finish and prove, with `docs/slices/_template.md` and the slice and tier rules in `docs/process/workflow.md`. Start from one slice and give the reason for every further one, from the list there. The first goes through every layer, however thin. Settle a technical unknown with a short trial now, when that can be done, instead of leaving it to the build.

For tier T0, add two lists to the spec:

- **What the tests will prove**, in Arabic: one plain sentence per criterion, with its numbers, so that the owner can say «هذا خطأ» without reading code. It is approved with the spec and not asked again (D-038). When the build needs a rule that is not in it, that rule goes back to the owner.
- the attackers of `docs/SECURITY.md` that this feature meets, and what stops each.

For every tier, look for the merged acceptance tests that the feature makes untrue, and list them in the spec and in their slice, each with what it says today and what it will say. Search the `acceptance` folders for the pages, texts, lists and counts that change, with the approved drawing beside them: for S-024 only the drawing showed that «تمام» on the receipt becomes «لاحقًا». The usual ones: the entries of the menu by role (`frame.spec.ts`), the list of settings and their starting values (`settings.test.ts`), a button that gets another word or a second one of the same name, a walk that presses through the page. S-016 and S-020 stood still for four hours over one question of this kind.

## Before showing it

Have a fresh agent read only the spec and the domain files it cites, and answer: what would you have to guess to build this, and which rule does it contradict? Fix what is real. One round.

Then give the owner a short Arabic summary: what the person will be able to do, the choices made on their behalf, what the tests will prove for T0, which merged tests change and how, what is left out, the slices in order. Ask for one approval of all of it, and give the next step in the five parts at the end of the workflow document.

## Gotchas

- A long spec is not a better one. If it repeats a domain rule, cite the ID instead.
- "The seat is held" is not a criterion. "A second customer who taps the same seat within ten minutes sees it as taken" is.
