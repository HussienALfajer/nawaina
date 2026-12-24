# S-003: Both mobile apps work on Android, and Claude can show every application running

- **Status:** building
- **Milestone:** M0.2
- **Features:** none
- **Rules:** INV-11, ADR-0001, ADR-0004, ADR-0005
- **Tier:** T1
- **Spec:** [M0.2](../specs/M0.2-skeleton.md)
- **Depends on:** S-002

## Result

`pnpm phone customer` and `pnpm phone captain` open the app on an emulator or a phone connected by cable, and one press reaches the database and comes back. The check drives both on a running emulator before anything merges. In any session, `/verify` starts the applications a change touches, uses them like a person and shows the owner screenshots with a verdict.

## Acceptance criteria

The apps. Unless it says otherwise, each holds for both:

- [ ] AC-1: Given the project was started, when the button is pressed on a running Android emulator, then the app shows a number and a Syrian time, and the database holds a record with that number and the app's own name. A second press after the success shows a greater number.
- [ ] AC-2: Given the first answer was lost on the way, when the user presses «أعد المحاولة», then the number shown is the one already saved, and there is one record.
- [ ] AC-3: Given the connection between the app and the server is cut, the app shows the "not reachable" message within the time limit; when it is back, a retry succeeds without restarting the app.
- [ ] AC-4: Given an answer that takes 5 seconds, the slow message appears before the result, and a second press sends nothing.
- [ ] AC-5: Given a phone set to another time zone, the time shown is still Syrian.
- [ ] AC-6: Given a small phone (360 × 640) and the largest text size of Android, every state is right-to-left, and no text is cut off.
- [ ] AC-7: Both apps are installed on the same phone at the same time, each with its own name. A text or a time limit changed in the shared place changes in both.
- [ ] AC-8: Given an `http` address that a development build reaches, a release build with the `INTERNET` permission refuses it.

The commands and the check:

- [ ] AC-9: Given an answer with an unknown field and an unknown `app` value, the Dart client still returns the number. Given a field is renamed in the server only, `pnpm check` fails for the Dart client as well.
- [ ] AC-10: `pnpm bootstrap` installs the pinned Flutter for this project and leaves a Flutter installed elsewhere unchanged. Without an Android SDK it succeeds, and its last line says what is missing and that the apps cannot run on a phone. `--only web` does not download Flutter, and the web part of the check uses it.
- [ ] AC-11: The flow of both apps on the emulator runs in the required check; a build in which an app cannot reach the server fails it.
- [ ] AC-12: `pnpm phone customer` without a connected device stops and says what to do.
- [ ] AC-13: On a fresh clone on Windows, `pnpm bootstrap`, `pnpm start` and `pnpm check` succeed with all five applications.

The `verify` skill:

- [ ] AC-14: Given a fresh session that knows only the skill, when it is asked to verify the connection check, then it returns a screenshot of each of the five applications with the number, confirms the records in the database, and shows the "not reachable" state and the recovery of one web application and one mobile app.
- [ ] AC-15: Given the success text was removed from one application on purpose, the run reports that application as failed and does not call the change verified.
- [ ] AC-16: Given an emulator cannot start, the report says that the mobile apps were not checked. It does not replace them with the result of the automatic tests.
- [ ] AC-17: Afterwards nothing it started is still running, the developer's data is still there, and no screenshot is in Git.

## Out of scope

- iPhone, maps, push notifications: see the spec.
- Publishing or signing with a real key. No key is created here.
- Judging the design: the `critic` agent does that.

## Notes

- Build the customer app through to the emulator in the check first, then the captain app, then the skill. If the session runs out, that order leaves a working state to stop at.
- The pinned Flutter is a download of about 2 GB. The owner agreed to it on 2026-12-24.
- `adb reverse` lets the emulator and a cabled phone reach the server under the same local address. That traffic goes through the cable, so flight mode does not cut it: remove the mapping or stop the server instead.
- Flutter puts the `INTERNET` permission only in the development manifests. Without adding it, a release build refuses everything and AC-8 passes for the wrong reason.
- If the emulator in the check is unreliable, find the cause. No retries that hide it (Tests section of the workflow).
- If `swagger_parser` cannot pass AC-9, try OpenAPI Generator before writing anything by hand.
- The skill holds goals and facts that cannot be guessed (addresses, how to cut the connection, where the logs are), not a list of clicks.
- Update in the same pull request: "Left out on purpose" and the skill lists in `docs/process/claude-code.md`, the owner's guide, and M0.2 in the roadmap to `done`.
