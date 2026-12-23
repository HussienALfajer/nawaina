# S-004: The captain app, the office system and the customer web version join

- **Status:** ready
- **Milestone:** M0.2
- **Features:** none
- **Rules:** INV-11, ADR-0001, ADR-0005
- **Tier:** T1
- **Spec:** [M0.2](../specs/M0.2-skeleton.md)
- **Depends on:** S-003

## Result

All five applications exist, start with the same commands and pass the same flow, so the first feature of each has a place to go.

## Acceptance criteria

- [ ] AC-1: Given the project was started, when the button is pressed in each of the three new applications, then a number and a Syrian time appear, and the database holds the record with that application's own name. A second press after the success shows a greater number.
- [ ] AC-2: Given the server is stopped, each of the three shows the "not reachable" message, and a retry succeeds once it is back.
- [ ] AC-3: The customer app and the captain app are installed on the same phone at the same time, each with its own name.
- [ ] AC-4: The check runs the flow of all five applications: three in a browser, two on the emulator.
- [ ] AC-5: Given a new folder in `apps/` without tests, `pnpm check` fails and names it.
- [ ] AC-6: A text or a time limit changed in the shared place changes in every web application, or in both mobile apps.
- [ ] AC-7: The customer web version sends at most 150 KB of compressed files on the first visit, and the check fails above that.

## Out of scope

- Installing the office system and selling offline: phase 2.
- Shared components and appearance: M0.3. Share the client, the texts and the behaviour of the request only.

## Notes

- 150 KB is a starting value, not a measurement from Syria: ADR-0001 asks for light pages, and React with its renderer takes roughly 60 KB. Raise it on purpose, in a pull request that says why.
