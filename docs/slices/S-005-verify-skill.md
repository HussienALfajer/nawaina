# S-005: Claude starts the real applications and shows what it saw

- **Status:** ready
- **Milestone:** M0.2
- **Features:** none
- **Rules:** none
- **Tier:** T2
- **Spec:** [M0.2](../specs/M0.2-skeleton.md)
- **Depends on:** S-004

## Result

In any session, `/verify` starts the applications a change touches, uses them like a person, tries a lost connection, and shows the owner screenshots with a verdict. `/build-slice` already refers to this skill in its "Prove" step.

## Acceptance criteria

- [ ] AC-1: Given a fresh session that knows only the skill, when it is asked to verify the connection check, then it returns a screenshot of each of the five applications with the number, and confirms the records in the database.
- [ ] AC-2: The same run shows the "not reachable" state of one web application and one mobile app, then the recovery.
- [ ] AC-3: Given the success text was removed from one application on purpose, the run reports that application as failed and does not call the change verified.
- [ ] AC-4: Given an emulator cannot start, the report says that the mobile apps were not checked. It does not replace them with the result of the automatic tests.
- [ ] AC-5: Afterwards nothing it started is still running, and the developer's data is still there.
- [ ] AC-6: Screenshots stay out of Git.
- [ ] AC-7: On a fresh clone on Windows, `pnpm bootstrap`, `pnpm start` and `pnpm check` succeed with all five applications. S-002 proved it before the mobile apps existed.

## Out of scope

- Automatic tests: they exist since S-001 to S-004. This skill is for looking.
- Judging the design: the `critic` agent does that.

## Notes

- Write goals and facts that cannot be guessed (addresses, how to cut the network, where the logs are), not a list of clicks. Flight mode does not cut an app connected through `adb reverse`.
- Update in the same pull request: "Left out on purpose" and the skill lists in `docs/process/claude-code.md`, the owner's guide, and M0.2 in the roadmap to `done`.
