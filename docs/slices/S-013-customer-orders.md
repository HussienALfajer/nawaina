# S-013: A customer orders a car and gets a receipt

- **Status:** building
- **Milestone:** M1.1
- **Features:** F002, F003, F004, F006, F007, F014, F017, F019; the customer's part of F008 and F012
- **Rules:** INV-2, INV-11, RIDE-1 to RIDE-6, RIDE-14, RIDE-20, RIDE-23, D-051, D-052
- **Tier:** T1
- **Spec:** [M1.1](../specs/M1.1-first-ride.md)
- **Depends on:** S-012

## Result

Yusuf in Germany opens the app, chooses the hospital for his parents, sees the price, pulls, follows the car and finds the receipt the next day, also without internet.

## Acceptance criteria

- [ ] AC-1: Given a customer who went to a place before, two actions order a car: the place, then the pull. The page shows both ends, the vehicle type and the price before it.
- [ ] AC-2: Given a location that is refused or off, the app asks for the pickup point first and an order is possible. Given a search for «مشفى» or «مستشفي» without internet, the same approved places appear.
- [ ] AC-3: Given a pin moved on the map, the name of the nearest place or the street is shown. A note reaches the captain.
- [ ] AC-4: Given a price that ran out, a place outside, no route or stopped orders, the sentence of the spec appears and the pull does not move.
- [ ] AC-5: From order to receipt every state of the spec is shown within 3 seconds after it changed, with the noon that waits, the ticket, the car on the map, the minutes until it arrives and the code. Closing and opening the app leads back to it.
- [ ] AC-6: Given the internet is lost after the pull, the order is sent again by itself and there is one ride. After 2 minutes the app says that it does not know, and «ألغِ الطلب» ends that order also when it had arrived. Cancelling without internet says that it does not arrive.
- [ ] AC-7: Given the internet is lost during the ride, the ticket, code and price stay, the car says from when it is, and everything goes on by itself afterwards.
- [ ] AC-8: Given nobody accepts, a captain who withdraws, one who did not find the customer, a stop midway, a broken car and a wrong offline code, the customer sees the screen of the drawing for it and what they pay. A tariff that rises is announced on the home page from its approval to its start.
- [ ] AC-9: «رحلاتي» shows all rides with their receipts, 50 of them without internet, and orders one again with one press at today's price.
- [ ] AC-10: Name, photo, number, home and work can be changed; a new number needs its own code. «حول التطبيق» shows the licences of map, font and icons.
- [ ] AC-11: Given a slow line of 50 kbit/s, the home page of a signed-in customer can be used within 3 seconds, and a ride of 15 minutes needs less than 300 KB. The size of the installed app is measured and reported.
- [ ] AC-12: Every screen looks and moves like the drawing, by day and night, on 360 × 640 with the largest text, with TalkBack, and with "reduce motion". No button does nothing. The movements were filmed slowly.

## Out of scope

- Everything under "left out" in the spec.
- A message when the app is closed: M1.6.

## Notes

- Runs on the owner's computer. `pnpm play` drives the captains.
- Before adding the map library, check that it does not bring in Google Maps (ADR-0004).
- 360 × 640, a cheap phone and sunlight: the brand asks for this trial. Without a real phone say so in the report.
