# S-014: A captain accepts, starts with the code and takes the cash

- **Status:** building
- **Milestone:** M1.1
- **Features:** F008, F012, F038, F039, F040
- **Rules:** CAP-23, INV-11, RIDE-15 to RIDE-17, RIDE-21, RIDE-25, RIDE-28, D-045, D-051, D-053
- **Tier:** T1
- **Spec:** [M1.1](../specs/M1.1-first-ride.md)
- **Depends on:** S-013

## Result

Ahmad goes to work, the phone rings with an order that says everything, he accepts, drives, types the code, enters the cash and waits for the next one. A lost connection does not stop him.

## Acceptance criteria

- [ ] AC-1: Given a captain who starts work, the app checks location, notifications and battery setting and leads to the one that is missing. Off work, the server gets no position.
- [ ] AC-2: Given a locked phone at work, an offer rings and shows destination, fare, distance and cash within 2 seconds, on an Android emulator. The ring empties with the server's clock.
- [ ] AC-3: Given an offer that somebody else took or that ran out, the captain reads it at once and that it does not matter. «لا، شكرًا» asks for no reason.
- [ ] AC-4: Given an accepted ride, the way, «وصلت», the waiting time, the code, the ride and the cash follow each other as in the drawing, and each main button can be pressed with one thumb and read at arm's length: no text below 18 px while driving.
- [ ] AC-5: Given no internet from «وصلت» to the cash, the captain finishes the ride, also with a stop midway, for which the phone shows the amount. When it is back, everything arrives in order, also after the app was closed by the system in between.
- [ ] AC-6: Given a wrong code typed offline, the captain is told to stop at a safe place while the customer is asked, and both see how it ends.
- [ ] AC-7: Given a cancelled ride, a new destination or a wrong code during the drive, the message appears over everything and says what to do now.
- [ ] AC-8: Given an amount far above the price, the app asks once more. The captain sees what the customer will read.
- [ ] AC-9: Withdrawing, no-show and both kinds of stopping ask once and say what they mean for the customer.
- [ ] AC-10: After two missed offers «هل ما زلت هنا؟» appears and work ends by itself after 2 minutes.
- [ ] AC-11: Given 8 hours at work on an emulator with the screen off, the connection is there at the end. The use of the battery is measured on a real phone only when the owner gives one; otherwise the report says that it is unknown.
- [ ] AC-12: Every screen looks and moves like the drawing, by day and night, on 360 × 640 with the largest text and with "reduce motion". Balance, commission and earnings appear nowhere.

## Out of scope

- Turn by turn: S-015. Until then the map shows the way without instructions.
- Everything under "left out" in the spec.

## Notes

- Runs on the owner's computer. `pnpm play` drives the customers.
- Both apps side by side on two emulators: the first ride played by hand from beginning to end belongs to the report.
- The acceptance tests were committed first, as `30e8578`.
