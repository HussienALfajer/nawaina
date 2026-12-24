# Coach seats

Features F020–F028, F048–F065 and, later, F092–F093, F109–F112, F143–F144. This file protects INV-1: a seat is never sold twice.

## States of a seat on one departure

| State | Arabic | Who sees it as taken | Ends |
| --- | --- | --- | --- |
| `available` | متاح | nobody | at the first claim |
| `held` | محجوز مؤقتًا | everyone | after about 10 minutes (**P**), or when the booking is made |
| `awaiting_payment` | محجوز بانتظار الدفع | everyone | at the deadline the company sets |
| `payment_submitted` | دُفع وينتظر التأكيد | everyone | only when a clerk confirms or rejects; **never automatically** |
| `sold` | مباع | everyone | on departure or cancellation |
| `blocked` | موقوف | everyone | on the date the employee set |
| `allotted` | مخصص لجهاز المكتب | everyone except that device | when the device has uploaded its sales and released it; **never by time alone** |

| From | To | Trigger |
| --- | --- | --- |
| `available` | `held` | An app customer taps the seat |
| `available` | `awaiting_payment` | A phone booking or a counter reservation |
| `available` | `sold` | A counter sale paid on the spot |
| `available` | `blocked` | An employee blocks it with a reason |
| `held` | `awaiting_payment` | The customer finishes the details and picks a payment method |
| `held` | `available` | The countdown ends or the customer leaves |
| `awaiting_payment` | `payment_submitted` | The customer sends a transfer number |
| `awaiting_payment` | `sold` | The customer pays at the counter |
| `awaiting_payment` | `available` | The deadline passes, or it is cancelled |
| `payment_submitted` | `sold` | A clerk confirms the money arrived |
| `payment_submitted` | `available` | A clerk rejects it, with a reason sent to the customer |
| `sold` | `available` | Cancelled by the company's terms |
| `blocked` | `available` | The expiry date, or an employee releases it |
| `available` | `allotted` | The office gives the seat to a device for offline selling |
| `allotted` | `sold` | The device sells it, or uploads a sale it made offline |
| `allotted` | `available` | The release in COACH-21 |

Changing a seat (F055) or the coach (F065) is a **move**, not a cancellation: the old seat is freed and the new one claimed in one transaction, and the booking keeps its state, payment and terms. Changing the passenger's name does not touch the seat.

Any other transition is an error.

## Rules

| ID | Status | Rule |
| --- | --- | --- |
| COACH-1 | A | One active claim per seat, departure and segment, whatever the channel. The database itself refuses a second one ([ADR-0002](../architecture/adr/0002-single-inventory-record.md)) (F050) |
| COACH-2 | A | A hold shows its countdown (F023). Time is the server's, never the phone's |
| COACH-3 | A | Automatic cancellation applies to unpaid bookings only. Once the customer has declared a payment, only a person decides (F049) |
| COACH-4 | A | A ticket exists only after payment is confirmed. Its QR code can be checked offline and names the terminal, the time and the seat (F026) |
| COACH-5 | A | Cancellation terms appear in hours and amounts before payment. The terms shown are stored with the booking (F027) |
| COACH-6 | A | Several seats in one booking are taken together or not at all (F022) |
| COACH-7 | A | The seat map is the real one of that coach. Never assume 50 seats: the coaches seen or reported have 30, 35 and 45 (F021, F059) |
| COACH-8 | A | Seat gender is shown by icon and text as well as colour, and the warning follows the company's policy (F024) |
| COACH-9 | P | That policy is one of `off`, `warn` or `block`, with an exception inside one booking and an override by an employee |
| COACH-10 | A | Changing the coach moves passengers to the new map and notifies everyone whose seat changed. Nobody loses a place silently (F065) |
| COACH-11 | A | A block needs a reason, a name and an expiry date (F063) |
| COACH-12 | A | The company decides how many seats the app may sell (F051) |
| COACH-13 | P | App sales close before departure at a time the company sets, so the manifest can be printed |
| COACH-14 | A | Segments are stored from the first version, though only whole lines are sold (D-035). Selling part of the route (F111) then needs no migration of old bookings |
| COACH-15 | A | The terminal and stops belong to the company, not to the city (F062) |

## Selling without internet (F056)

Two disconnected devices cannot sell from the same free stock safely. So:

| ID | Status | Rule |
| --- | --- | --- |
| COACH-20 | A | An offline device sells only from its own device allotment (F056) |
| COACH-21 | P | While a seat is in a device allotment, no other channel can sell it. It returns to general sale only after the device has uploaded its sales and confirmed the release. Time alone never frees it: a sale made offline at 11:00 may arrive at 16:00. If the device is lost or stays offline, a manager frees the seat after checking the office's printed tickets, and the log keeps the name |
| COACH-22 | P | Everything outside the allotment is locked on the device until the connection returns. The device also stops selling at a set time before departure, so its sales can reach the manifest |
| COACH-23 | P | App bookings waiting to be paid at an office are not cancelled while that office is offline |
| COACH-24 | A | Offline sales upload by themselves when the connection returns (F056). Each has a number created on the device, so a repeated upload changes nothing |

No documented precedent was found for this design. Try it with one company before relying on it.
