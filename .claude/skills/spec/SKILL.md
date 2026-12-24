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
- A private page the owner can click through on a phone, in the style and with the components of the design system, with invented people. Include the states that change the layout: empty, loading, error, offline.
- Look at it as rendered first. Then ask for changes and repeat until the owner approves in their own words. Silence is not approval.
- Put the link and the date under Screens in the spec. A later change to an approved screen goes back to the owner.

## Writing

Use `docs/specs/_template.md`. Put what is expensive to change first: data, constraints, interfaces. Every acceptance criterion can be observed from outside and can fail. Every number the owner may change goes under Settings.

Cut it into slices with `docs/slices/_template.md`, following the slice and tier rules in `docs/process/workflow.md`. The first slice goes through every layer, however thin.

## Before showing it

Have a fresh agent read only the spec and the domain files it cites, and answer: what would you have to guess to build this, and which rule does it contradict? Fix what is real. One round.

Then give the owner a short Arabic summary: what the person will be able to do, the choices made on their behalf, what is left out, the slices in order. Ask for approval, and give the model, the effort and the exact message that starts the first slice in a new session.

## Gotchas

- A long spec is not a better one. If it repeats a domain rule, cite the ID instead.
- "The seat is held" is not a criterion. "A second customer who taps the same seat within ten minutes sees it as taken" is.
