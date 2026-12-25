# S-006: One look in all five applications

- **Status:** ready
- **Milestone:** M0.3
- **Features:** none
- **Rules:** D-015, D-016, D-018, D-023, INV-11
- **Tier:** T2
- **Spec:** [M0.3 design system](../specs/M0.3-design-system.md)
- **Depends on:** none

## Result

Whoever opens any of the five applications sees Nawaina: its typeface, its colours by day and by night, its yellow button, and the noon that fills while the connection is tried. All of it comes from one source.

## Acceptance criteria

- [ ] AC-1: Given a device set to light and then to dark, the connection check of all five applications shows the colours of the spec for that setting, Alexandria, and the main button with its black circle and white arrow. The launch screen of the mobile apps has the background of the same setting. Texts and their order are unchanged.
- [ ] AC-2: Given an answer that takes 5 seconds, when the button is pressed, then it turns grey, the noon in its circle fills and empties, the slow sentence appears, and a second press sends nothing. After the answer the arrow is back.
- [ ] AC-3: Given "reduce motion" is switched on, the noon stands half full and the sentences are the same.
- [ ] AC-4: The seven states are shown as the notices the spec gives them: information, success or error, each with its icon. Read without colour, they are still told apart.
- [ ] AC-5: Given `brand` is changed in the source and `pnpm generate` is run, the button changes in all five applications. `pnpm generate --only look` does the same with Docker stopped. Given the source is changed without generating, or a generated file by hand, `pnpm check` fails and says what to run.
- [ ] AC-6: Given a colour, a font size or a corner written by hand anywhere in `apps/`, `packages/web` or `packages/mobile`, `pnpm check` names the file and the line.
- [ ] AC-7: Every pair of text and background that the source allows reaches 4.5, and the frame of a field, a choice or an icon with meaning reaches 3, by day and night. A pair below that fails the check, and so does a piece that uses a pair the source does not list.
- [ ] AC-8: Given a phone of 360 × 640 with the largest text, every state in light and dark is right-to-left and nothing is cut off.
- [ ] AC-9: The first visit of the customer's web version stays within 150 KB with the font, and its text can be read before the font has arrived. No file comes from another address.
- [ ] AC-10: The noon that fills is the approved symbol, compared with `packages/brand/logo/svg`; a changed point fails the check.
- [ ] AC-11: The licence of the font and the credit for the icons are inside both mobile apps, where a test opens them, and reachable at an address of each web application.

## Out of scope

- The other pieces and the page of pieces: S-007 to S-009.
- The switch between light and dark: S-007 keeps the choice, the setting is drawn with its screen.
- Another layout for the connection check. M1.1 removes it.

## Notes

- Two files have to be downloaded, and the owner's yes is needed for each: the variable Alexandria (TrueType, with its `OFL.txt`) from the Google Fonts repository, and the few Solar icons used here (arrow, tick, information, warning) from `@iconify-json/solar`. The web gets a WOFF2 with Arabic and Latin only; the version on the approved page has 61 KB.
- A folder in `packages/` with a `pubspec.yaml` is treated as a Dart package by `scripts/check-all.mjs`, and its Vitest tests would no longer run. So `packages/brand` gets none; the font is copied to `packages/mobile`.
- `generatedFiles` in `scripts/check-all.mjs` lists what is compared. New generated files have to be added there, or a stale one passes.
- The Dart theme goes through `material_ui`, which the apps already use.
- An existing build of the customer's web version is about 74 KB compressed; with a font of 61 KB some 15 KB are left for AC-9.
- `apps/office/src/styles.css` and `apps/admin/src/styles.css` are the same file twice. This is where it ends.
- Pausing motion that is off the screen: the approved page did it for its many samples; a single button does not need it.
