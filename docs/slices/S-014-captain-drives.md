# S-014: A captain accepts, starts with the code and takes the cash

- **Status:** merged
- **Milestone:** M1.1
- **Features:** F008, F012, F038, F039, F040
- **Rules:** CAP-23, INV-11, RIDE-15 to RIDE-17, RIDE-21, RIDE-25, RIDE-28, D-045, D-051, D-053
- **Tier:** T1
- **Spec:** [M1.1](../specs/M1.1-first-ride.md)
- **Depends on:** S-013

## Result

Ahmad goes to work, the phone rings with an order that says everything, he accepts, drives, types the code, enters the cash and waits for the next one. A lost connection does not stop him.

## Acceptance criteria

- [x] AC-1: Given a captain who starts work, the app checks location, notifications and battery setting and leads to the one that is missing. Off work, the server gets no position.
- [x] AC-2: Given a locked phone at work, an offer rings and shows destination, fare, distance and cash within 2 seconds, on an Android emulator. The ring empties with the server's clock.
- [x] AC-3: Given an offer that somebody else took or that ran out, the captain reads it at once and that it does not matter. «لا، شكرًا» asks for no reason.
- [x] AC-4: Given an accepted ride, the way, «وصلت», the waiting time, the code, the ride and the cash follow each other as in the drawing, and each main button can be pressed with one thumb and read at arm's length: no text below 18 px while driving.
- [x] AC-5: Given no internet from «وصلت» to the cash, the captain finishes the ride, also with a stop midway, for which the phone shows the amount. When it is back, everything arrives in order, also after the app was closed by the system in between.
- [x] AC-6: Given a wrong code typed offline, the captain is told to stop at a safe place while the customer is asked, and both see how it ends.
- [x] AC-7: Given a cancelled ride, a new destination or a wrong code during the drive, the message appears over everything and says what to do now.
- [x] AC-8: Given an amount far above the price, the app asks once more. The captain sees what the customer will read.
- [x] AC-9: Withdrawing, no-show and both kinds of stopping ask once and say what they mean for the customer.
- [x] AC-10: After two missed offers «هل ما زلت هنا؟» appears and work ends by itself after 2 minutes.
- [ ] AC-11: Given 8 hours at work on an emulator with the screen off, the connection is there at the end. The use of the battery is measured on a real phone only when the owner gives one; otherwise the report says that it is unknown.
- [x] AC-12: Every screen looks and moves like the drawing, by day and night, on 360 × 640 with the largest text and with "reduce motion". Balance, commission and earnings appear nowhere.

## Out of scope

- Turn by turn: S-015. Until then the map shows the way without instructions.
- Everything under "left out" in the spec.

## Notes

- Runs on the owner's computer. `pnpm play` drives the customers.
- Both apps side by side on two emulators: the first ride played by hand from beginning to end belongs to the report.
- The acceptance tests were committed first, as `30e8578`.

### Progress

- `1be1a84` server, `3538547` app, `a0c3932` work that outlives the page and the ring on a locked phone, `f727129` and `801ff3f` what three reviews found, `7d0bd3b` and `def3138` what riding by hand found.

### What the next session should know

- **Corrected acceptance tests of this slice.**
  - `6f5dd19`: the stand-in answers `captain/about` with `noShowMinutes`, and a cut line ends with an error, as over the network. The way there is known by «لا أستطيع الوصول», because its button says what is missing until the car is near. «1,600» has its comma (MON-6). The ring's seconds are looked for as 9 to 11 among all numbers of the page: *lets slightly more through*.
  - `746c9cf`: the phone is made ready once, not at every sign-in, so the ride on the phone no longer asks for that page: *lets slightly more through there*; `captain_test.dart` and `captain-rings.test.mjs` still ask for it. On the virtual iPhone the test says that messages are allowed, because only a person can allow them: *lets more through on the iPhone*.
  - `ee76daa`: the test of the locked phone starts without the app, leaves the app and comes back after the permissions, and ends it with `am crash` where the phone lets nobody kill it: *lets slightly more through*, a crash is not quite the system ending an app.
  - `43ac502`: the sign-in on the virtual iPhone allows the messages too, for the same reason: *lets more through on the iPhone*.
  - The stand-in of `captain_test.dart` notes steps on a cancelled ride, and since the second review refuses them, as the server does, when none of them was late.
- **Merged tests changed with the owner's agreement:** the sign-in of S-009 presses «هاتفي جاهز» once and finds the account behind «حسابي».
- **How the work outlives the page.** `WorkPhone` holds the Flutter engine for the process, `WorkService` is what Android shows as «أنت في العمل», and `Bell` rings. The service is started once and then only gets new words; starting it again behind a dark screen is refused by Android 14. Whoever changes this runs `node --test acceptance/phone/captain-rings.test.mjs` through `check:phone`.
- **What the captain sees** is the ride of the server with the steps that still wait laid over it (`CaptainSession`). Steps go in order, before the first new position. An order may come as soon as the server has the end of a ride, so it shows itself over the end page.
- **An end that nobody expected.** When a ride vanishes from `captain/work`, the app asks the list of rides how it ended. What the captain did meanwhile is noted beside the ride by the server, and the captain is told so.
- **Different from the drawing:** nothing that the spec left out; «لم نصل بعد، أعد الطريق» on the page of the cash; the note is named («ملاحظة الزبون»); with the largest text the offer has no map and the links scroll; «صوت الطريق» comes with S-015. The page about the phone has no picture above it, so that all three lines fit on a small phone; what is wrong with a code stands above the boxes instead of below; the ticket at the end also names the number of the ride, and the agreed price when another amount was paid.
- **Numbers of ours, not decided by the owner:** an amount above three times the price is asked about again; an offer without internet ends 2.5 seconds after its time.

### How to run the eight hours of AC-11

The owner says when («ابدأ الآن فحص الثماني ساعات»); it is due before the first real captain. Build the newest captain app, sign an invented captain in on an emulator and start work. Then `adb shell dumpsys battery unplug` and `adb shell input keyevent KEYCODE_SLEEP`. For 8 hours, move the place a little every minute (`adb emu geo fix`), and every 5 minutes write down from the table `captain_work` whether the captain is at work and how old the place is, and from the phone whether the app has the same process and the screen is off. At the end send one order: it has to ring within 2 seconds. Then tick AC-11 and take the line out of `docs/backlog.md`. Nothing else heavy runs meanwhile, and the computer must not sleep.

### Evidence

"App" is `packages/mobile/acceptance/captain_test.dart` on 360 × 640 against an invented server; "server" is `apps/server/acceptance/rides`; "locked" is `acceptance/phone/captain-rings.test.mjs` on an emulator; "flow" is `captain_ride.dart` against a real server, on Android 13 and on GitHub's virtual iPhone; "by hand" is both apps on two emulators with the real server.

| Criterion | Where it is proved |
| --- | --- |
| AC-1 | App; locked; flow |
| AC-2 | Locked: it rang 0.4 seconds after the order. By hand |
| AC-3 | App |
| AC-4 | App for the order and the 18 px; by hand |
| AC-5 | App, with the app closed at each step; flow; by hand with the app ended twice |
| AC-6 | App; flow; by hand |
| AC-7 | App; flow; by hand |
| AC-8 | App; by hand: 1,000 for a price of 100, and what the customer then read |
| AC-9 | App; server |
| AC-10 | App; server; by hand, unplanned |
| AC-11 | **Open**, put off by the owner on 2026-12-28 to a night when nobody uses the computer. Seen so far: 40 minutes with the screen off, the connection there at every look, and an order at the end that rang within about a second |
| AC-12 | App: names, largest text, no movement; pictures of 20 pages by day and night; film; the `critic` agent |

What it costs the captain's phone, counted between the app and the server: about 1 KB a minute while waiting, and about 70 KB for a ride of three minutes.

Not proved: a real phone, its battery, sunlight, a real iPhone, and a screen reader in the hand of a person. The test of the installed apps cannot run on Android 13; GitHub runs it on Android 16.
