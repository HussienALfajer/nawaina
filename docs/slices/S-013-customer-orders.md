# S-013: A customer orders a car and gets a receipt

- **Status:** merged
- **Milestone:** M1.1
- **Features:** F002, F003, F004, F006, F007, F014, F017, F019; the customer's part of F008 and F012
- **Rules:** INV-2, INV-11, RIDE-1 to RIDE-6, RIDE-14, RIDE-20, RIDE-23, D-051, D-052
- **Tier:** T1
- **Spec:** [M1.1](../specs/M1.1-first-ride.md)
- **Depends on:** S-012

## Result

Yusuf in Germany opens the app, chooses the hospital for his parents, sees the price, pulls, follows the car and finds the receipt the next day, also without internet.

## Acceptance criteria

- [x] AC-1: Given a customer who went to a place before, two actions order a car: the place, then the pull. The page shows both ends, the vehicle type and the price before it.
- [x] AC-2: Given a location that is refused or off, the app asks for the pickup point first and an order is possible. Given a search for «مشفى» or «مستشفي» without internet, the same approved places appear.
- [x] AC-3: Given a pin moved on the map, the name of the nearest place or the street is shown. A note reaches the captain.
- [x] AC-4: Given a price that ran out, a place outside, no route or stopped orders, the sentence of the spec appears and the pull does not move.
- [x] AC-5: From order to receipt every state of the spec is shown within 3 seconds after it changed, with the noon that waits, the ticket, the car on the map, the minutes until it arrives and the code. Closing and opening the app leads back to it.
- [x] AC-6: Given the internet is lost after the pull, the order is sent again by itself and there is one ride. After 2 minutes the app says that it does not know, and «ألغِ الطلب» ends that order also when it had arrived. Cancelling without internet says that it does not arrive.
- [x] AC-7: Given the internet is lost during the ride, the ticket, code and price stay, the car says from when it is, and everything goes on by itself afterwards.
- [x] AC-8: Given nobody accepts, a captain who withdraws, one who did not find the customer, a stop midway, a broken car and a wrong offline code, the customer sees the screen of the drawing for it and what they pay. A tariff that rises is announced on the home page from its approval to its start.
- [x] AC-9: «رحلاتي» shows all rides with their receipts, 50 of them without internet, and orders one again with one press at today's price.
- [x] AC-10: Name, photo, number, home and work can be changed; a new number needs its own code. «حول التطبيق» shows the licences of map, font and icons.
- [x] AC-11: Given a slow line of 50 kbit/s, the home page of a signed-in customer can be used within 3 seconds, and a ride of 15 minutes needs less than 300 KB. The size of the installed app is measured and reported.
- [x] AC-12: Every screen looks and moves like the drawing, by day and night, on 360 × 640 with the largest text, with TalkBack, and with "reduce motion". No button does nothing. The movements were filmed slowly.

## Out of scope

- Everything under "left out" in the spec.
- A message when the app is closed: M1.6.

## Notes

- Runs on the owner's computer. `pnpm play` drives the captains.
- Before adding the map library, check that it does not bring in Google Maps (ADR-0004).
- 360 × 640, a cheap phone and sunlight: the brand asks for this trial. Without a real phone say so in the report.

### Progress

- Acceptance tests before the code: `33a90f6`. The parts: `e998725` server, `0a71245` app, `ceef107` what using it showed, `87e2d08` what the first review found, then what the film, the critic and the second review found.

### What the next session should know

- **Corrected acceptance tests of this slice**, none of which lets more through: `6ad65b7`, the invented server sends the name of a place as the real one does, a long list is pressed on its first visible row, and the sign-in gets a map without graphics; `ceef107` and `87e2d08`, a captain who did not find the customer has arrived before, one price makes one ride, and «لا» after the end cancels nothing (D-057). A second reading by the spec reviewer found no expectation removed.
- **Corrected after the review**, because the check on the phone failed: in Azaz no hospital has a nickname, so «مشفى الحكمة» did not find «مستشفى الحكمة». The invented city gave it that nickname and hid this. Now it has none of the kind, and both words must find both hospitals, which asks for more than before. In the flow of the sign-in on a phone, «حسابي» is opened where a test needs the account, not at every start: a phone that is signed out from elsewhere has no such tab a moment later. In the ride on a phone the test pulls the map again when nothing moved, because the first map of a slow phone is not there at once. In the test of the installed apps, a merged one, whoever goes to «حسابي» first refuses the question of Android about the location, which lies over the page.
- **Merged tests changed with the owner's agreement:** the tests of S-009 open «حسابي» first, for the customer only, because the page after the sign-in is now the map. They also draw an empty map in place of the real one, which has no graphics in a test; they say nothing about the map.
- **Where an order begins.** `CustomerSession.pickup` is where the phone was found last; `pickupOfNow` only when that is less than two minutes ago. The page of the price follows a new place while nobody chose one by hand, holds the pull («نحدّد مكانك») while an old place is checked, and asks with the pin when the phone does not find itself. Two reviews found mistakes here, so change it only with its tests («where it begins»).
- **The way on the map** is most of what a ride costs in data: sent with every place of the car, a way of 20 km would need 580 KB in 15 minutes. The open connection sends it once and then when it changes; the phone keeps it (`withWayOf`). `rides/current` always has it.
- **Movement.** `Turning` keeps the same widgets around a page that moves and one that stands still. With other widgets Flutter built the page anew at the end of every change: its contents came twice, and the map with it. No test saw it, only the film. The surface of a map is black until its first picture, so a cover lies over it for 0.4 seconds.
- **Large text** begins at 1.25. At 1.3 on a phone of 360 × 640 the map is left out while the captain waits at the door, and the button to cancel scrolls, so that the plate and the code stay in sight.
- **For S-014.** The photo of the customer is stored and shown to nobody else; its sentence says so. The captain's app may get it (backlog). `POST /v1/street` gives the name of a street within 60 m.
- **Different from the drawing:** nothing that the spec left out (minutes for each car, rating, call, chat, sharing, emergency, deleting the account, offers, terms); the sentence about how long the search takes stands under the first one; the page of one earlier ride has no map and no times of start and end; the sentence at the photo; the text of the bar grows only to 1.15.
- **Limits.** In Azaz about one point in ten lies on a street with a name in OpenStreetMap, so many pins are called «قرب …» or «مكان على الخريطة». The version of the consent stayed the same although the list of what we keep grew, because nobody has agreed to it yet.
- **Tried without success:** the screen reader cannot be steered through `adb`, which passes it by.
- What took longer than it had to is in the gotchas of the skills `build-slice`, `verify` and `motion`.

### Evidence

"App" is `packages/mobile/acceptance/customer_test.dart`, on a screen of 360 × 640 against an invented server; "server" is `apps/server/acceptance/customer`, against a real database and routing server; "seen" is the app on an emulator (Android 13, 360 × 640) with the real server and `pnpm play`'s kind of captain, its line cut, slowed and joined again.

| Criterion | Where it is proved |
| --- | --- |
| AC-1 | App; seen |
| AC-2 | App, group «where it begins» and the search; seen from outside the city and without internet |
| AC-3 | App; server for the street; seen |
| AC-4 | App, one test for each sentence; server for the announcement; seen without a price and with orders stopped |
| AC-5 | App; server for the way of the captain and of the ride; seen, 1 to 3 seconds after each step |
| AC-6 | App; seen with the answer lost and with the line cut for more than 2 minutes: one ride, or none after «ألغِ الطلب» |
| AC-7 | App; seen |
| AC-8 | App; server for the rising tariff and a dearer border; seen, except the wrong offline code, which has no captain app yet |
| AC-9 | App; seen without internet |
| AC-10 | App; server `about.test.ts`; seen, with a wrong code first |
| AC-11 | Seen through a line of 50 kbit/s: usable after 2.7 seconds, prices after 3.0. Server: a ride of 15 minutes stays below 150 KB. Size: the file for a 64-bit phone is 51.8 MB; installed on the emulator the app takes 52 MB, without what the phone adds when it prepares it |
| AC-12 | App: names for a screen reader, largest text, no movement; seen by day and night, filmed, and compared with the drawing by eye and by the `critic` agent |

Not proved: a real phone, sunlight, an iPhone (the app is built there only on `main`), and a screen reader in the hand of a person.
