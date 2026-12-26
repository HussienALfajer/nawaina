# S-007: Every piece of the screens, ready-made

- **Status:** merged
- **Milestone:** M0.3
- **Features:** none
- **Rules:** D-016, D-022, D-023, D-024, COACH-1, COACH-4, COACH-7, COACH-8, INV-11, MON-6
- **Tier:** T2
- **Spec:** [M0.3 design system](../specs/M0.3-design-system.md)
- **Depends on:** S-006

## Result

Whoever builds a screen, for a taxi or a coach, a customer or a clerk, puts finished pieces together. The owner opens a page of pieces on the computer and on the phone and sees each one in every state.

## Acceptance criteria

### Finding and choosing

- [x] AC-1: `pnpm start` prints the address of the page of pieces and `pnpm phone pieces` opens it on an emulator. Both show every piece in every state of the spec, by day and night. No built application contains either page.
- [x] AC-2: Given the page of pieces, when light, dark or "as the device" is chosen and it is closed and opened again, the choice is still there. The same holds in each of the five applications when the choice is stored the way the page does it.
- [x] AC-3: A field with an error is announced by a screen reader together with the sentence that says how to repair it. Its label stays visible while typing, and the clear button empties it and keeps the focus.
- [x] AC-4: Of several choice cards exactly one can be chosen, by touch and by keyboard. The chosen one has a frame and a tick in light and dark. One that is not available cannot be chosen and says why.
- [x] AC-5: Lists and cards that load hold the places of what will come: nothing below them moves when the content arrives.
- [x] AC-6: Each of the 16 place types in the spec has its icon in its colour. An unknown type sent by the server shows the pin and does not fail.
- [x] AC-7: Given an icon name that does not exist, `pnpm check` fails.
- [x] AC-8: Given a phone of 360 × 640 with the largest text and a name of 40 letters, no piece cuts text off and none is wider than the screen.
- [x] AC-9: Everything that can be pressed is at least 48 by 48, except a seat (AC-24).
- [x] AC-10: The large noon that fills has its outline by day and night and stands half full with "reduce motion". A noon scrolled off the screen draws no frames.
- [x] AC-11: The owner has seen mosque, church, castle and the new drawing of Umrah, and approved them.

### Ordering and waiting

- [x] AC-12: Given the pull, when it is let go before 72% of the way, it returns and nothing is ordered. At 72% or more it orders once, also when it is pulled again before the answer.
- [x] AC-13: A single press orders nothing and shows the movement. Enter and Space order. A person with TalkBack or VoiceOver can order, in the app and in the phone's browser.
- [x] AC-14: Given a finger that starts on the pull and moves up or down, the page scrolls and nothing is ordered.
- [x] AC-15: While waiting for a captain, the noon stands still and the road passes from left to right, in the same height as the pull, so that nothing jumps. While loading, the noon fills. With "reduce motion" both stand still.
- [x] AC-16: Without internet, or without a destination, the pull cannot be moved and says why. When the page is told that the connection is back, it works again without a press.
- [x] AC-17: The sheet closes by its button, the backdrop, Escape and Android's back button, and the focus is where it was before. While it is open, a screen reader and the Tab key stay inside it.
- [x] AC-18: A sheet that is taller than a phone of 360 × 640 with the largest text scrolls, and its buttons can be reached.
- [x] AC-19: In the tab bar, the chosen icon fills with yellow and its word is bold. Read without colour it is still told apart, and a screen reader says which one is chosen.

### Coach and counter

- [x] AC-20: Given three invented plans of 30, 35 and 45 seats with an aisle, a door and a last row of five (COACH-7), every seat stands in the same place in the mobile app and on the web. Seen from above, the left of the coach is on the left in every application, although the page is right-to-left.
- [x] AC-21: The seven domain states get the looks of the spec's table. The looks are told apart without colour, are explained in words beside the plan (COACH-8), and a screen reader says number and state.
- [x] AC-22: Only a free seat, or the one the person chose, can be pressed. Given a chosen seat that somebody else takes, it has the red frame and the notice names its number.
- [x] AC-23: Without internet the plan is faded, says from when it is, and no seat can be pressed.
- [x] AC-24: On a phone 360 wide a seat is at least 44 in both directions, also in a row of five; a long coach scrolls.
- [x] AC-25: The ticket shows the states of the spec and stays white at night. A booking that is not paid shows no stub and no code and is not called a ticket (COACH-4).
- [x] AC-26: Amounts of 44.50, 900, 1,850 and 12,400 SYP stand under each other by their digits, with 123. On a laptop screen 1366 wide a table with seven columns needs no sideways scrolling; on a narrow one the table scrolls and the page does not.

## Out of scope

- Search, prices, places from the server, sending an order, looking for a captain, the map: M1.1.
- Which tabs an application has: drawn with its first screens.
- Holding or selling a seat, the policy about neighbours (COACH-9), a code that scans: phase 2.

## Notes

- The owner chose one slice for all of this on 2026-12-25 (D-024), although it passes the guide of 25 files. Build and commit the three parts in the order above, on both platforms each, so that a session that ends stops at a finished part. The review can then read it commit by commit.
- Icons of this slice: the 16 place types, what the pieces need, and the services and tabs on the approved page (taxi, coach, tour, Umrah, seat, captain, home, tickets, messages, account, cash, time, emergency).
- Four drawings are new to the owner (AC-11). Show them at 20, 28 and 48, by day and night, before the pull request is opened: it merges by itself.
- The Umrah icon on the approved page was reported as the weakest one. Its rules are in the spec.
- Turned down on the way, so not to be tried again: a door in the middle and at ground level (it looked like a shop), two peaks with a dot for tours (the usual sign for a picture), and a shield for emergency (it says "security").
- The approved page has a clear button of 48. The line under a notice's action is 48 high as well.
- The pull was tried with a mouse only, never on a real phone. Ask the owner to pull it on theirs before M1.1 depends on it; 72% is one constant.
- The web needs `touch-action: pan-y` on the pull for AC-14.
- In a phone's browser the press of a screen reader may look like any other press (suspected, not tried). Then AC-13 needs a real button beside the pull that only screen readers reach. iPhone customers have only the web version (LAW-10), so try it there or say that nobody did.
- MON-6 is decided only for the digits. The separator and «ل.س» are proposed (**P**). The one shared formatter it asks for is built here if no earlier slice needed it, one for the web and one for the mobile apps, with the same test cases.
- Keeping a ticket on the phone is not part of the piece; it comes with F026.
- The approved drawing of the coach screen has seats of 66 × 36 on short phones; here the least is 44. The screen is drawn again in M2.1, where the owner decides between scrolling and smaller seats.
- Invented company names must not belong to a real company. A web search on 2026-12-26 found no company called «رُبى للنقل».
- Acceptance tests committed first: `dcc2521`. Corrected afterwards, no criterion changed; none of the corrections lets more through except where it says so:
  - Web, `f7dbe10`: AC-5 compared places on the screen although pressing the button scrolls; now on the page, rounded to a pixel (this lets a shift of less than one through). AC-6 found the same tile in a list as well; takes the first. AC-8 called a long value in a text field cut off; fields are left out, because they scroll (this one lets more through). AC-14 used a gesture that never arrives without a screen, on any element; now single touches. AC-17 asked Playwright's roles, which know nothing of a modal dialog; now asks the browser what a screen reader gets.
  - Phone: AC-9 measured a button that the edge of the screen cut; now on a screen as tall as the page, which measures more. AC-15 looked in the frame in which the road starts. AC-17 also found the sheet that the page always shows without internet.
  - After the review, all of them stricter: AC-5 (web and phone) and AC-15 also with larger text, where the page did jump. AC-8 (web) also measures the example in an empty field, which was cut off. AC-12 also pulls with a finger. AC-13 (web) measures how far the circle goes; it had passed with a circle that stood still. AC-17 (phone) leaves out the example of the sheet that the page now shows. The web tests wait 30 seconds for the first page, because Vite translates it then.
  - After the full check, no assertion changed: the phone test takes the page from its new place, and tells the analyzer that a file in `acceptance` is a test.
- On the phone the page lives in `packages/mobile/test/pieces`, not in `lib`: a test of S-003 allows no Arabic text in the code of the apps, and the page is a tool that no app may contain. The currency and the Arabic comma are in the one file of texts.
- What loads is as high as what comes, at every size of text, as long as a title and the line below it need one line each. Nobody knows while it loads how long they are, so a longer one still moves what is below it.
- `LoadingList` and `LoadingChoices` are told whether the rows have an end or a price.
- A notice keeps its bold title and its text in one paragraph, although the approved drawing gives the title a line of its own: the spec asks for one paragraph for the connection check, and merged tests read it as one text.
- AC-11: the owner saw castle, mosque, church and two drawings of Umrah on 2026-12-26 and approved the first three and Umrah (A).
- A warning has an icon of its own (`attention`), because a test demands that notices are told apart without colour, and the spec has both warning and error.
- `kotlin.incremental=false` in both mobile apps: on Windows the packages lie on C: and the project on D:, and Kotlin then cannot close its caches. `shared_preferences` is the first package with Kotlin code in it that hit this.
- The page of pieces is the customer app with another entry point and `.pieces` at the end of its name, so it stands beside the app on the phone.

### Evidence

"Web" is `packages/web/acceptance`, run in a browser on a page 360 wide; "phone" is `packages/mobile/acceptance/pieces_test.dart`.

| Criterion | Where it is proved |
| --- | --- |
| AC-1 | `finding.spec.ts` on the web, with the three builds; `packages/mobile/test/pieces_apart_test.dart`. Both commands were run by hand, `pnpm phone pieces` on an emulator |
| AC-2, AC-3, AC-4, AC-6, AC-8, AC-9, AC-10 | Web and phone. The largest text was also looked at on the emulator |
| AC-5 | Web and phone at 100, 115, 130 and 200% text; `packages/mobile/test/bone_test.dart` for rows without an end |
| AC-7 | `packages/web/test/icon-names.test-d.tsx`, read by the type check inside `pnpm check`. In Dart an icon is a member, so a wrong name does not compile |
| AC-11 | The owner's answer of 2026-12-26 |
| AC-12, AC-14, AC-15, AC-16, AC-18, AC-19 | Web and phone. The pull was also used on the emulator |
| AC-13 | Web and phone, with what TalkBack and VoiceOver send. Nobody has tried a real screen reader, neither in the app nor in a phone's browser |
| AC-17 | Web and phone; `packages/web/test/sheet.spec.ts` for a sheet with choice cards |
| AC-20 to AC-25 | Web and phone, the seats from the same `coaches.json` |
| AC-26 | The same `amounts.json` on both; the table on the web only |
