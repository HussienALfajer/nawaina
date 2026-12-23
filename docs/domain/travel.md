# Tourism, Umrah and Hajj

Features F029–F036, F066–F072 and, later, F094–F095, F113–F115, F130–F131, F133–F137.

A travel trip is not a coach departure. One pilgrim uses a seat, a bed in Makkah, a bed in Madinah and a visa at the same time, and the price depends on the room, not on the seat.

## Availability and price

| ID | Status | Rule |
| --- | --- | --- |
| TRVL-1 | A | Each travel trip has its own seats, rooms, visas and minimum number to run (F066) |
| TRVL-2 | P | The number of places shown is the lowest of what remains in every stock the trip uses |
| TRVL-3 | A | The price depends on room type, age and hotel level (F030, F067). All variants of one trip draw on the same stocks |
| TRVL-4 | A | An offer cannot be published without its mandatory fields: date, departure city, hotel, distance from the Haram and what is included (F029) |
| TRVL-8 | P | A field is mandatory where it has a meaning: the distance from the Haram for Umrah, the hotel for a trip with a night's stay. A day tour states that it has none |
| TRVL-5 | A | Comparison covers up to three offers on the same room type (F031) |
| TRVL-6 | P | The office chooses per trip how the app sells it: `open` (any free place), `allotment` (a number of places, unsold ones return to the office some days before), or `on_request` (the office confirms within a stated time) |
| TRVL-7 | C | The price is written and charged in Syrian pounds (LAW-6) |
| TRVL-9 | P | The price carries an expiry date. Before paying, the customer sees whether the remaining amount is fixed or follows the exchange rate on the day of payment (L-07) |

## Booking and payment

| ID | Status | Rule |
| --- | --- | --- |
| TRVL-10 | A | A place is held 24 to 72 hours so the customer can visit the office and pay (F033). COACH-3 applies here too: once a payment is declared, nothing cancels automatically |
| TRVL-11 | P | The customer pays the licensed office, not Nawaina (INV-3) |
| TRVL-12 | A | Every payment produces an in-app receipt with date, amount and who received it (F034, F069) |
| TRVL-13 | A | The customer follows documents, hotel, visa, remaining amount and travel date on one page (F035). The visa stage the office sets is the one the customer sees (F071) |
| TRVL-14 | P | Cancellation terms depend on the stage: before the visa, after the visa, after ticketing |
| TRVL-15 | A | Rooms are allocated per city, separating men and women, with family rooms (F070) |

## Travellers' documents

| ID | Status | Rule |
| --- | --- | --- |
| TRVL-20 | A | The office is warned before a passport expires (F068) |
| TRVL-21 | A | Passport data and images are seen by permitted staff only, and every view is logged (INV-10). Consent and deletion follow INV-12 |
| TRVL-22 | C | Where these images may be stored is a legal question. Until L-05 is answered, build no feature that stores passport images on a server |

## Who may sell

| ID | Status | Rule |
| --- | --- | --- |
| TRVL-30 | A | Every offer shows the licence number, its type and the date it was last verified (F032) |
| TRVL-31 | A | An Umrah offer also disappears when the office's season contract with a Saudi company ends (F131) |
| TRVL-32 | A | When a licence expires, the company's offers stop selling by themselves (F074). Existing bookings stay visible and are followed up |
| TRVL-33 | P | A new office starts with a limited number of places, raised after completed trips |

## Hajj

| ID | Status | Rule |
| --- | --- | --- |
| TRVL-40 | A | The Hajj page holds official information and a warning about brokers. It takes no bookings, deposits or contact requests (F036) |
| TRVL-41 | A | A company cannot publish a Hajj offer, under any name. The admin panel can remove one that tries (INV-7) |
