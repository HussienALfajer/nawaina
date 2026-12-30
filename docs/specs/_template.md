# Title

- **Status:** draft | approved on YYYY-MM-DD
- **Features:** F000
- **Tier:** T0 | T1 | T2
- **Rules it relies on:** link each file and list the IDs

## Problem and result

Who has which problem today, and what they can do afterwards. Name a person from the [vision](../product/vision.md).

## Behaviour

The flow step by step from the user's side, then what the server guarantees. Cover: the normal path, empty, slow and lost connection, repeated tap, two people at the same moment, expired time, no permission, cancelled halfway.

## Screens

The link to the clickable drawing and the date the owner approved it (D-021), then one line per screen: its name, its main action and the states drawn for it. "None" if nobody will see anything new.

## Data and interfaces

What the approved screens show and send decides this part. New or changed records, their constraints, and the requests that change them. Put what is expensive to change first.

## Texts

The exact Arabic wording of buttons, messages and errors that matter.

## Acceptance criteria

Numbered, observable from outside, able to fail.

## What the tests will prove

Tier T0 only, in Arabic: one plain sentence per criterion, with its numbers. Approved with the spec (D-038).

## Merged tests that change

Acceptance tests on `main` that the feature makes untrue, in Arabic: file and test, what it says today, what it will say, and whether it lets anything through that it stopped before. The owner approves them with the spec, before the build. "None" after looking, not without.

## Attackers

Tier T0 only: the rows of [SECURITY.md](../SECURITY.md) that this feature meets, and what stops each.

## Settings

Every number the owner may change: name, starting value, scope.

## Out of scope

## Questions

Answered ones with the answer and date; open ones with a recommendation.

## Slices

In build order, each with its result in one sentence, and which can run at the same time.
