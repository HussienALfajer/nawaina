# S-019: The owner decides who of the team may do what

- **Status:** ready
- **Milestone:** M1.2
- **Features:** F082
- **Rules:** INV-9, INV-10, D-049
- **Tier:** T0
- **Spec:** [M1.2](../specs/M1.2-captains-join.md), sentences 18 and 19 of what the tests prove
- **Depends on:** S-018

## Result

The owner invites Jamal from the panel, chooses what he may do, gives him a new phone and stops him, without a developer.

## Acceptance criteria

- [ ] AC-1: Given an invitation, the link is shown once, works once and within 24 hours, and the invited person enters with password and changing code. An e-mail that exists already is refused with a sentence.
- [ ] AC-2: Given a new role or a switched permission, the next request of that person follows it, without a new sign-in, and pages they lost disappear. Reviewing captains cannot be on for a role that may not see them.
- [ ] AC-3: Given «أوقفه», every session and open link of that person ends in that moment, and the right password gets the same message as a wrong one. «أعده» lets them in again.
- [ ] AC-4: Given «غيّر هاتفه», the sessions end, and only the new link opens the account.
- [ ] AC-5: Given anybody but the owner, every request of the team is refused and logged, also for their own account.
- [ ] AC-6: Given a direct request, also by the owner, that opens prices, borders, settings, the log or the permissions to another role, or takes one from the owner, or stops the owner, the server and the database refuse it.
- [ ] AC-7: Given any of these changes, the log says who, whom, what before and what after, without the e-mail.
- [ ] AC-8: Given two changes of the same permission at the same moment, one counts, and the other person reads that something changed and sees the new table.
- [ ] AC-9: The page looks like the drawing by day and night, on 1366 and 390 points, with a long name, empty of invited people, loading, with an error and offline.

## Out of scope

- A second owner. Rows for things that do not exist yet: each milestone adds its own.

## Notes

- No walk on a phone.
