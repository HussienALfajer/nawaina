# S-003: Both mobile apps work on Android, and Claude can show every application running

- **Status:** merged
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

- [x] AC-1: Given the project was started, when the button is pressed on a running Android emulator, then the app shows a number and a Syrian time, and the database holds a record with that number and the app's own name. A second press after the success shows a greater number.
- [x] AC-2: Given the first answer was lost on the way, when the user presses «أعد المحاولة», then the number shown is the one already saved, and there is one record.
- [x] AC-3: Given the connection between the app and the server is cut, the app shows the "not reachable" message within the time limit; when it is back, a retry succeeds without restarting the app.
- [x] AC-4: Given an answer that takes 5 seconds, the slow message appears before the result, and a second press sends nothing.
- [x] AC-5: Given a phone set to another time zone, the time shown is still Syrian.
- [x] AC-6: Given a small phone (360 × 640) and the largest text size of Android, every state is right-to-left, and no text is cut off.
- [x] AC-7: Both apps are installed on the same phone at the same time, each with its own name. A text or a time limit changed in the shared place changes in both.
- [x] AC-8: Given an `http` address that a development build reaches, a release build with the `INTERNET` permission refuses it.

The commands and the check:

- [x] AC-9: Given an answer with an unknown field and an unknown `app` value, the Dart client still returns the number. Given a field is renamed in the server only, `pnpm check` fails for the Dart client as well.
- [x] AC-10: `pnpm bootstrap` installs the pinned Flutter for this project and leaves a Flutter installed elsewhere unchanged. Without an Android SDK it succeeds, and its last line says what is missing and that the apps cannot run on a phone. `--only web` does not download Flutter, and the web part of the check uses it.
- [x] AC-11: The flow of both apps on the emulator runs in the required check; a build in which an app cannot reach the server fails it.
- [x] AC-12: `pnpm phone customer` without a connected device stops and says what to do.
- [x] AC-13: On a fresh clone on Windows, `pnpm bootstrap`, `pnpm start` and `pnpm check` succeed with all five applications.

The `verify` skill:

- [x] AC-14: Given a fresh session that knows only the skill, when it is asked to verify the connection check, then it returns a screenshot of each of the five applications with the number, confirms the records in the database, and shows the "not reachable" state and the recovery of one web application and one mobile app.
- [x] AC-15: Given the success text was removed from one application on purpose, the run reports that application as failed and does not call the change verified.
- [x] AC-16: Given an emulator cannot start, the report says that the mobile apps were not checked. It does not replace them with the result of the automatic tests.
- [x] AC-17: Afterwards nothing it started is still running, the developer's data is still there, and no screenshot is in Git.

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

### Evidence

| Criterion | Where it is proved |
| --- | --- |
| AC-1 to AC-6 | `packages/mobile/acceptance/connection_check.dart`, run by `pnpm check:phone` in both apps on an emulator with a server and database of its own. The pictures of all seven states were looked at |
| AC-7 | `acceptance/phone/installed-apps.test.mjs` on the emulator, `acceptance/mobile-shared-place.test.mjs` for the shared place |
| AC-8 | `acceptance/phone/installed-apps.test.mjs`: the same address, a development build that reaches it and a release build that sends nothing |
| AC-9 | `packages/api-client-dart/acceptance/tolerance_test.dart`, `acceptance/mobile-commands.test.mjs` |
| AC-10 | `acceptance/mobile-commands.test.mjs`. The download itself: the job `mobile` on a new GitHub machine. Another Flutter on the owner's computer had the same version and files before and after |
| AC-11 | Throwaway [pull request 11](https://github.com/HussienALfajer/nawaina/pull/11), an app with a wrong address. [The run](https://github.com/HussienALfajer/nawaina/actions/runs/51559293283) failed in `phone`, with "not reachable" on the screen, and therefore in `check` |
| AC-12 | `acceptance/mobile-commands.test.mjs`, with a stand-in for the service of `adb` |
| AC-13 | A new clone on Windows with ports and a database name of its own: the three commands. The first `pnpm start` there gave up too early, which is fixed (see below); a second new clone started at once. `pnpm phone` opened both apps on an emulator, and one press in each was saved |
| AC-14, AC-17 | An agent that knew only the skill: screenshots of all five applications, the records behind them, lost connection and recovery in all five. Afterwards no process, container or changed file was left |
| AC-15, AC-16 | A second agent, with the success text removed from the office system and no emulator to start; it was told neither. Verdict: failed, with the office system named, and the mobile apps "not checked" |

### For the next session

- The first trial of the skill found what no test did: `pnpm phone` could not build, because of a missing import. Biome now refuses names that are declared nowhere. No test runs `pnpm phone` to its end; `/verify` does.
- Flutter builds beside its sources, so the checks work on a copy (`copyMobile` in `scripts/mobile.mjs`). `BUILD_FOLDER` alone does not reach it.
- FVM itself is not used: `pnpm bootstrap` clones the version in `.fvmrc` into the folder where FVM keeps it.
- Android's rule against unencrypted traffic does not reach Dart. The release build refuses it in `encrypted_only.dart`.
- A text can hide another one: «لم تجرّب الاتصال بعد.» contains the words of the button «جرّب الاتصال», and a test pressed the wrong one. Compare the whole text of a button.
- A test that restores the phone must not do it in the step that repairs the line. AC-6 passed on a normal screen until the two were separated.
- An emulator that ran the check many times runs out of storage (`INSTALL_FAILED_INSUFFICIENT_STORAGE`). Start it again with `-read-only`.
- Four corrections to acceptance tests after their first commit, approved by the owner on 2026-12-24: twelve texts instead of thirteen; the small screen checked in every state; AC-9 looks for a generated file of the Dart client; AC-8 presses the button itself.
- In the first new clone `pnpm start` gave up: the server had not begun after 30 seconds, although everything else was ready. The next start took 8 seconds, and a second new clone 10. The likely cause is Windows looking through the new files, which was not proved. It now waits up to 3 minutes and says why.
- Not tried: a real phone, and Linux with an emulator outside GitHub.
