# S-017: A captain applies from the phone and follows the answer

- **Status:** merged
- **Milestone:** M1.2
- **Features:** F037
- **Rules:** CAP-1, CAP-4, CAP-7, CAP-8, CAP-23, INV-10, INV-11, INV-12
- **Tier:** T0
- **Spec:** [M1.2](../specs/M1.2-captains-join.md), sentences 4, 5, 7, 11 and 12 of what the tests prove
- **Depends on:** S-016

## Result

Fadi enters his number, photographs his papers at home, reads what is missing and when to come, and starts to work the moment he is activated.

## Acceptance criteria

- [x] AC-1: Given a number without a captain, the code leads to «انضم إلى نوينا»; before «ابدأ الطلب» nothing about the person is stored, and starting stores the consent with its version. While `joiningOpen` is off, nobody can start. A captain's number leads to work as before. _Evidence:_ `start.test.ts` of `apps/server/acceptance/joining`; in the app the group «beginning» of `packages/mobile/acceptance/joining_test.dart`.
- [x] AC-2: Given an applicant's session, every request of a captain and every application of somebody else is refused, and no answer to a phone ever holds a picture of a paper. _Evidence:_ `start.test.ts`: every address of a captain and a customer, somebody else's application, and every answer looked through for pictures.
- [x] AC-3: Given «أوراقك», the button always leads to the next missing paper by name, first to one that did not arrive; a paper with two sides asks for both. _Evidence:_ `joining_test.dart`, two tests AC-3.
- [x] AC-4: Given no internet after the fourth of nine papers, the rest is photographed, kept and sent by itself later, also when the app was closed in between. Nine papers arrive, none twice, and none stays on the phone. A side that was taken again arrives as the newer one. _Evidence:_ `papers.test.ts`, `joining_test.dart`, `packages/mobile/test/paper_phone_test.dart`; on a phone in CI `joining_ride.dart`; and the walk on a real phone, below.
- [x] AC-5: Given a camera that is not allowed, the page leads to the phone's settings and offers «من صوري». _Evidence:_ `joining_test.dart` with an invented camera, and the walk with the question of a real phone, below.
- [x] AC-6: Given «لا، أحضرها معي إلى المقابلة», the application can be sent, and the page of the interview reminds of that paper. _Evidence:_ `papers.test.ts` and `joining_test.dart`, also for whoever agreed first; the new consent at the interview seen in the running panel.
- [x] AC-7: Given a paper that was sent back, the applicant reads the reason and sends that one alone. _Evidence:_ `papers.test.ts`, `joining_test.dart`.
- [x] AC-8: Given an interview, day, hour, place and note are shown; a change by the office appears without a new sign-in. _Evidence:_ `answer.test.ts`, `joining_test.dart`, also while a paper has to be photographed again.
- [x] AC-9: Given an activation while the app is open, the welcome appears without a new code, and «ابدأ العمل» works. _Evidence:_ `answer.test.ts`, `joining_test.dart`, also activated while the app was closed.
- [x] AC-10: Given «احذف الطلب» or «اسحب الطلب», pictures, names, plate and number are gone from the database in that moment, except that the number alone stays for at least two days in the lists of sign-in codes and messages (D-066), and the same number can begin again. A draft without a change is erased the same way after 30 days. _Evidence:_ `answer.test.ts`: every table but those two lists; `joining_test.dart`.
- [x] AC-11: Given a withdrawal and an activation at the same moment, exactly one of them happens, and pictures that still wait on the phone are deleted. _Evidence:_ `answer.test.ts`: six rounds in both orders; the folder of the phone in `joining_test.dart`.
- [x] AC-12: Given a car that another captain is at work with, «سيارتك في العمل الآن» appears instead of a general error. _Evidence:_ `answer.test.ts`, `joining_test.dart`.
- [x] AC-13: Every screen looks and moves like the drawing, by day and night, on 360 × 640 with the largest text and with "reduce motion". _Evidence:_ every page and sheet in `joining_test.dart` at 360 × 640, by day and night, text × 1 and × 2, with still motion; pictures of all states looked at beside the drawing.

## Out of scope

- Warnings, new papers, another car, suspension: S-018.

## Notes

- First the camera: a build with the package `camera` and one picture, before the rest rests on it. The spec says what was tried and what happens if it fails.
- With a walk on the owner's phone (D-061): the camera with a real paper, a lost connection in the middle, «من صوري», and the app closed and opened again. Invented papers only.
- The virtual iPhone has no camera: there the flow uses «من صوري». The sentences why the app asks come with this slice (backlog, 2026-12-28).

### Plan (2026-12-29)

**Data and what the database refuses by itself** (migration 0012)

- `phone_sessions` belongs to exactly one of customer, captain or application, with one open session per application. The activation hands the open session to the captain in its own transaction; whatever empties an application ends its session (`ended_why = 'over'`).
- Everything else stands since 0011: one open application per number, the way of the states, no picture of a criminal record without a consent, one row per paper and part.
- Two settings: `joiningOpen` (off) and `officeHours` (none).

**Who may do what.** A session of an application is no captain: `personIn` refuses it with `not_a_captain` at every address of a captain, the open connection included, and like any stranger at those of a customer. The requests under `joining` take their application from the session and never from the request, so there is no ID that somebody could change. No answer of them has a picture, an ID of a paper or a date that a reviewer read.

**Safe to repeat.** Each picture travels with a key made when it was taken; the server keeps the key with a hash that needs a secret, and nothing of the person. The start repeats like the sign-up of a customer. Whoever withdraws twice hears that it is done.

**Two at once.** Everything holds the row of the application first, as the panel does; what makes or continues an application holds the number before it, in the order of the office.

**On the phone.** One folder in the private storage holds the pictures that wait, one file per side, and a list that is written before the file is deleted and after it is saved. A side taken again takes the place of the old file with a key of its own. The list belongs to one sign-in and is emptied when that ends, and it knows the car of each paper, so nothing is ever sent to another application or for another car. What camera and gallery write for themselves is deleted as soon as it was read.

**Order:** camera trial, acceptance tests, server, one paper through every layer in the app, the queue, the other pages, the sheet of the busy car, native settings, reviews.

**What could go wrong:** a picture of a paper stays on the phone or in the database (proved by looking at every table and at the folder); a consent that arrives after its picture (the queue keeps the order, the database refuses the rest); an application that ends twice (one row, one lock).

**How to undo:** set `joiningOpen` to off, and no stranger begins; who has begun can still withdraw. The migration only adds.

### What was built, for the next session (2026-12-29)

- Acceptance tests before the code: `77e4431`. Corrected since then: words of three buttons that the tests had wrong («ينتظر الإنترنت», «اكتب رقمك أولًا», «أغلق»), waits before a press, a wait after «واضحة» until the phone has kept the picture (GitHub's computer was once slower than the fixed time; four seconds put into the shrinking of a picture made the same two tests fail, and they passed after the correction), `joining` left out of an answer instead of null, plates compared without spaces, and one page more in the walk through every page («بقيت ورقة «لا حكم عليه»»). The spec-reviewer compared them: none lets more through. They lie in the commits of the code, not in commits of their own.
- **Camera trial:** `camera` 0.12.2 builds for Android in debug and release, brings nothing of Google's services, and asks for neither microphone nor storage once the manifest removes them.
- **Packages leave originals behind.** Camera and gallery write the whole photograph into a file in the cache of the app, and nobody deletes it. `readOnce` does, and `forgetOriginals` sweeps what a crash left. An invented phone that hands over bytes never shows this.
- **A consent is a line, not a state.** `has_record_consent` in the database looks at the last one. Whoever needs to know asks this function and never looks for "any" consent.
- **The question about the camera makes the app inactive and resumed.** Only `paused` means that the person was away.
- **A read that began during a write is older than its answer.** `JoiningSession._change` counts before and after.
- The spec got additions while this was built, all named in the pull request: a stranger's number is refused before a message is paid for while joining is closed (Applying 1); another car named in the office takes the old papers away (2); a consent can be taken back until the paper is under review, afterwards by «اسحب الطلب» (4); the page «بقيت ورقة «لا حكم عليه»»; the rows of «طلبك» and of the table `consents`.
- Differs from the drawing: on a low phone or with large letters «اسحب الطلب» and «لا، أحضرها معي إلى المقابلة» stand at the end of the page instead of beside the button; «قدّم من جديد» says what it agrees to; the interview stays beside a paper that was sent back; the sheet of the criminal record offers to bring it instead.
- The new flow passed on GitHub's emulator, the folder of the originals included. The flow on the virtual iPhone runs on `main` alone.
- The owner had this merged on 2026-12-29 before the walk on their phone, which followed the same evening.

### The walk on the owner's phone

Fadi's way with an invented number and invented papers, `joiningOpen` on through `pnpm play`: refuse the camera twice, allow it in the settings; photograph; «من صوري»; cut the line in the middle, close the app, open it, bring the line back; agree to the criminal record, then bring it instead; send; send one back from the panel and photograph it again; interview; activation while the app is open. Look into the cache of the app afterwards: no picture.

**Walked on 2026-12-29**, Android, dark mode, from a number without a captain to the first minute at work, against a trial server:

- **Camera (AC-5).** Refused twice, each time «الكاميرا مقفلة على نوينا» with both ways out. «افتح الإعدادات» opens the page of this app; back from there the camera opened by itself.
- **Album.** «من صوري» opens Android's own picker, which asks for no permission. Leaving it without a choice goes back to the camera.
- **Without a line (AC-4).** Nine papers. The line was cut after the sixth, not the fourth: after `adb reverse --remove` the open connection carried two more papers. Then a line was used that really ends. Three papers, seven pictures, were taken without internet, the app was closed twice, and one picture was replaced. «أرسل الطلب» waited meanwhile. With the line back all of them arrived within three seconds: sixteen pictures, none twice, the newer one of the replaced, none left on the phone.
- **Criminal record.** Agreed and photographed, then «لا، أحضرها معي إلى المقابلة»: its picture was gone from the database at once.
- **Answers while the app was open.** A paper sent back with its reason, photographed again alone; the interview; the activation with the welcome and no new code; «ابدأ العمل».
- **Afterwards** no picture was in the folders of the app.

Not seen: a paper that can be read, because the phone lay on a table and its camera saw black; the front camera, left out so that nobody's face was taken; daylight mode; the reviewer's side in the panel, whose requests a script sent.
