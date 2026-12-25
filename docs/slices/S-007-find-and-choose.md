# S-007: The pieces for finding and choosing

- **Status:** ready
- **Milestone:** M0.3
- **Features:** none
- **Rules:** D-023, COACH-8, INV-11
- **Tier:** T2
- **Spec:** [M0.3 design system](../specs/M0.3-design-system.md)
- **Depends on:** S-006

## Result

Whoever builds a screen takes the field, the list row, the choice card, the notice, the empty state and every icon ready-made. The owner opens a page of pieces on the computer and on the phone and sees each one in every state.

## Acceptance criteria

- [ ] AC-1: `pnpm start` prints the address of the page of pieces and `pnpm phone pieces` opens it on an emulator. Both show button, field, choice card, list row, notice and empty state in every state of the spec. No built application contains either page.
- [ ] AC-2: Given the page of pieces, when light, dark or "as the device" is chosen and it is closed and opened again, the choice is still there. The same holds in each of the five applications when the choice is stored the way the page does it.
- [ ] AC-3: A field with an error is announced by a screen reader together with the sentence that says how to repair it. Its label stays visible while typing, and the clear button empties it and keeps the focus.
- [ ] AC-4: Of several choice cards exactly one can be chosen, by touch and by keyboard. The chosen one has a frame and a tick in light and dark. One that is not available cannot be chosen and says why.
- [ ] AC-5: Lists and cards that load hold the places of what will come: nothing below them moves when the content arrives.
- [ ] AC-6: Each of the 16 place types in the spec has its icon in its colour. An unknown type sent by the server shows the pin and does not fail.
- [ ] AC-7: Given an icon name that does not exist, `pnpm check` fails.
- [ ] AC-8: Given a phone of 360 × 640 with the largest text and a name of 40 letters, no piece cuts text off and none is wider than the screen.
- [ ] AC-9: Everything that can be pressed is at least 48 by 48.
- [ ] AC-10: The large noon that fills has its outline by day and night and stands half full with "reduce motion". A noon scrolled off the screen draws no frames.
- [ ] AC-11: The owner has seen mosque, church, castle and the new drawing of Umrah, and approved them.

## Out of scope

- Search itself, prices, places from the server: M1.1.
- Pull, sheet, tab bar: S-008. Seat, ticket, table: S-009.

## Notes

- Icons of this slice: the 16 place types, what the pieces need, and the services and tabs on the approved page (taxi, coach, tour, Umrah, seat, captain, home, tickets, messages, account, cash, time, emergency).
- Four drawings are new to the owner (AC-11). Show them at 20, 28 and 48, by day and night, before the pull request is opened: it merges by itself.
- The Umrah icon on the approved page was reported as the weakest one. Its rules are in the spec.
- Turned down on the way, so not to be tried again: a door in the middle and at ground level (it looked like a shop), two peaks with a dot for tours (the usual sign for a picture), and a shield for emergency (it says "security").
- The approved page has a clear button of 48. The line under a notice's action is 48 high as well.
