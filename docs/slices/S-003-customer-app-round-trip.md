# S-003: The customer app on Android reaches the database and comes back

- **Status:** ready
- **Milestone:** M0.2
- **Features:** none
- **Rules:** INV-11, ADR-0001, ADR-0004, ADR-0005
- **Tier:** T1
- **Spec:** [M0.2](../specs/M0.2-skeleton.md)
- **Depends on:** S-002

## Result

`pnpm phone customer` opens the customer app on an emulator or a phone connected by cable. One press shows the number and time under which the server saved the request, and the check drives the same flow on a running emulator before anything merges.

## Acceptance criteria

- [ ] AC-1: Given the project was started, when the button is pressed on a running Android emulator, then the app shows a number and a Syrian time, and the database holds a record with that number and `customer`. A second press after the success shows a greater number.
- [ ] AC-2: Given the first answer was lost on the way, when the user presses «أعد المحاولة», then the number shown is the one already saved, and there is one record.
- [ ] AC-3: Given the connection between the app and the server is cut, the app shows the "not reachable" message within the time limit; when it is back, a retry succeeds without restarting the app.
- [ ] AC-4: Given an answer that takes 5 seconds, the slow message appears before the result, and a second press sends nothing.
- [ ] AC-5: Given a phone set to another time zone, the time shown is still Syrian.
- [ ] AC-6: Given an answer with an unknown field and an unknown `app` value, the Dart client still returns the number.
- [ ] AC-7: Given a field of the answer is renamed in the server only, then `pnpm check` fails for the Dart client as well.
- [ ] AC-8: Given a small phone (360 × 640) and the largest text size of Android, every state is right-to-left, and no text is cut off.
- [ ] AC-9: `pnpm bootstrap` installs the pinned Flutter for this project and leaves a Flutter installed elsewhere unchanged. Without an Android SDK it succeeds, and its last line says what is missing and that the apps cannot run on a phone.
- [ ] AC-10: The flow on the emulator runs in the required check; a build in which the app cannot reach the server fails it.
- [ ] AC-11: Given an `http` address that a development build reaches, a release build with the `INTERNET` permission refuses it.
- [ ] AC-12: `pnpm phone customer` without a connected device stops and says what to do.

## Out of scope

- The captain app: S-004. iPhone, maps, push notifications: see the spec.
- Publishing or signing with a real key. No key is created here.

## Notes

- The pinned Flutter is a download of about 2 GB; tell the owner before it starts.
- `adb reverse` lets the emulator and a cabled phone reach the server under the same local address. That traffic goes through the cable, so flight mode does not cut it: remove the mapping or stop the server instead.
- Flutter puts the `INTERNET` permission only in the development manifests. Without adding it, a release build refuses everything and AC-11 passes for the wrong reason.
- If the emulator in the check is unreliable, find the cause. No retries that hide it (Tests section of the workflow).
- If `swagger_parser` cannot pass AC-6, try OpenAPI Generator before writing anything by hand.
