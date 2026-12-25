# S-009: The pieces for the coach and the counter

- **Status:** ready
- **Milestone:** M0.3
- **Features:** none
- **Rules:** D-016, D-023, COACH-1, COACH-4, COACH-7, COACH-8, MON-6
- **Tier:** T2
- **Spec:** [M0.3 design system](../specs/M0.3-design-system.md)
- **Depends on:** S-008

## Result

Customer, clerk and office see the same seat, the same ticket and tables that can be read all day. Nothing in phase 1 uses them: this slice may wait until M2.1.

## Acceptance criteria

- [ ] AC-1: Given three invented plans of 30, 35 and 45 seats with an aisle, a door and a last row of five (COACH-7), every seat stands in the same place in the mobile app and on the web. Seen from above, the left of the coach is on the left in every application, although the page is right-to-left.
- [ ] AC-2: The seven domain states get the looks of the spec's table. The looks are told apart without colour, are explained in words beside the plan (COACH-8), and a screen reader says number and state.
- [ ] AC-3: Only a free seat, or the one the person chose, can be pressed. Given a chosen seat that somebody else takes, it has the red frame and the notice names its number.
- [ ] AC-4: Without internet the plan is faded, says from when it is, and no seat can be pressed.
- [ ] AC-5: On a phone 360 wide a seat is at least 44 in both directions, also in a row of five; a long coach scrolls.
- [ ] AC-6: The ticket shows the states of the spec and stays white at night. A booking that is not paid shows no stub and no code and is not called a ticket (COACH-4).
- [ ] AC-7: Amounts of 44.50, 900, 1,850 and 12,400 SYP stand under each other by their digits, with 123. On a laptop screen 1366 wide a table with seven columns needs no sideways scrolling; on a narrow one the table scrolls and the page does not.
- [ ] AC-8: All of it is on the pages of pieces, by day and night.

## Out of scope

- Holding or selling a seat, the policy about neighbours (COACH-9), a code that scans: phase 2.

## Notes

- MON-6 is decided only for the digits. The separator and «ل.س» are proposed (**P**). The one shared formatter it asks for is built here if no earlier slice needed it, one for the web and one for the mobile apps, with the same test cases.
- Keeping a ticket on the phone is not part of the piece; it comes with F026.
- The approved drawing of the coach screen has seats of 66 × 36 on short phones; here the least is 44. The screen is drawn again in M2.1, where the owner decides between scrolling and smaller seats.
- Invented company names must not belong to a real company. The one on the approved page was not checked; look for another one or check it.
