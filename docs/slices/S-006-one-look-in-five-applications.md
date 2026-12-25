# S-006: One look in all five applications

- **Status:** merged
- **Milestone:** M0.3
- **Features:** none
- **Rules:** D-015, D-016, D-018, D-023, INV-11
- **Tier:** T2
- **Spec:** [M0.3 design system](../specs/M0.3-design-system.md)
- **Depends on:** none

## Result

Whoever opens any of the five applications sees Nawaina: its typeface, its colours by day and by night, its yellow button, and the noon that fills while the connection is tried. All of it comes from one source.

## Acceptance criteria

- [x] AC-1: Given a device set to light and then to dark, the connection check of all five applications shows the colours of the spec for that setting, Alexandria, and the main button with its black circle and white arrow. The launch screen of the mobile apps has the background of the same setting. Texts and their order are unchanged.
- [x] AC-2: Given an answer that takes 5 seconds, when the button is pressed, then it turns grey, the noon in its circle fills and empties, the slow sentence appears, and a second press sends nothing. After the answer the arrow is back.
- [x] AC-3: Given "reduce motion" is switched on, the noon stands half full and the sentences are the same.
- [x] AC-4: The seven states are shown as the notices the spec gives them: information, success or error, each with its icon. Read without colour, they are still told apart.
- [x] AC-5: Given `brand` is changed in the source and `pnpm generate` is run, the button changes in all five applications. `pnpm generate --only look` does the same with Docker stopped. Given the source is changed without generating, or a generated file by hand, `pnpm check` fails and says what to run.
- [x] AC-6: Given a colour, a font size or a corner written by hand anywhere in `apps/`, `packages/web` or `packages/mobile`, `pnpm check` names the file and the line.
- [x] AC-7: Every pair of text and background that the source allows reaches 4.5, and the frame of a field, a choice or an icon with meaning reaches 3, by day and night. A pair below that fails the check, and so does a piece that uses a pair the source does not list.
- [x] AC-8: Given a phone of 360 × 640 with the largest text, every state in light and dark is right-to-left and nothing is cut off.
- [x] AC-9: The first visit of the customer's web version stays within 150 KB with the font, and its text can be read before the font has arrived. No file comes from another address.
- [x] AC-10: The noon that fills is the approved symbol, compared with `packages/brand/logo/svg`; a changed point fails the check.
- [x] AC-11: The licence of the font and the credit for the icons are inside both mobile apps, where a test opens them, and reachable at an address of each web application.

## Out of scope

- The other pieces and the page of pieces: S-007.
- The switch between light and dark: S-007 keeps the choice, the setting is drawn with its screen.
- Another layout for the connection check. M1.1 removes it.

## Notes

- The font and four Solar icons were downloaded with the owner's yes. Where they come from and how the web's font of 31 KB is made is in [font/](../../packages/brand/font/README.md) and [icons/](../../packages/brand/icons/README.md).
- A folder in `packages/` with a `pubspec.yaml` is treated as a Dart package by `scripts/check-all.mjs`, and its Vitest tests would no longer run. So `packages/brand` gets none; the font is copied to `packages/mobile`.

### Evidence

| Criterion | Where it is proved |
| --- | --- |
| AC-1 to AC-4, AC-7, AC-8 on the web | `packages/test-environment/acceptance/look.ts`, run in a browser by each of the three applications |
| The same in the mobile apps | `packages/mobile/acceptance/look_test.dart` point by point, and `look.dart` beside it on an emulator, which also switches the phone between light and dark |
| AC-1 launch screen, AC-7 pairs, AC-10 | `packages/brand/acceptance/look.test.ts` |
| AC-7 a piece uses only listed pairs | The web test above, and `packages/mobile/test/look_test.dart` for the phone |
| AC-5, AC-6, AC-7 and AC-10 as `pnpm check` tells them | `acceptance/look.test.mjs`, in a copy of the project with nothing installed and Docker out of reach. What the rule for hand-written values sees is in `packages/brand/test/rules.test.ts` |
| AC-9 | `apps/customer-web/acceptance/first-visit.spec.ts` for the weight, `look.ts` for the rest |
| AC-11 | `/licences.html` in the browser, and Flutter's list of licences on the emulator |

Used by hand on 2026-12-25: the three web applications and both apps on an emulator, by day and by night, with a slow answer, a second press, a lost connection and its return. The launch was recorded: it has the colour of the setting from the first frame, with nothing white by night.

### For the next session

- The look is checked in the `documents` part of `pnpm check`, because that one runs for every pull request and needs nothing installed.
- `half` in `look.ts` is 215 and not the 150 of the drawing. At 150 the whole body is yellow already and only the head is grey.
- A notice is as high as its text. The connection check keeps the room for three lines around it, so that its button stays in place. A screen that needs the same does it itself.
- A new area or text colour starts in `pairs`. The tests of the pieces refuse every pair that is not there, on the web and on the phone.
- `check:phone` switches animations off, so its pictures show the half-full noon. Real motion has to be seen by hand.
- The code of an unexpected error breaks inside a group on a phone with text twice as large. Flutter breaks after a hyphen only before a letter, and an invisible mark would be copied with the code. Left, because M1.1 removes this screen.
- Four corrections to acceptance tests after their first commit, all approved by the owner on 2026-12-25: the symbol has 15 curves, not more; the noon is measured without the ring of its circle, which has the same grey by night; the thin arrow needs 10 purely white points instead of 20; two lines the analysis objected to.
- A fifth, approved the same day after the check failed on GitHub: in AC-2 the late answer waits for the second press as well as for 5 seconds. GitHub's computer took longer than that for the pictures of the noon, so the second press came after the answer and was rightly a new request. A test that must act while something is under way holds the answer itself and does not trust the clock; slowing the browser down (`Emulation.setCPUThrottlingRate`, 8) shows such a mistake here.
- Not checked: colours in sunlight and in a dark car on a real phone, and how smooth the noon is on a cheap one. The icon in the launch screen is still Flutter's (step 4 of M0.3).
