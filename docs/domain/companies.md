# Companies and the office system

Features F048–F072, F074, F078 and, later, F109–F118, F141–F142. One office system with modules switched on per company: shared, coach, tourism and Umrah.

The office system must be worth using on a day with no app booking at all: the owner sees every evening what each employee took. If clerks keep the notebook, INV-1 fails, whatever the code does.

## Daily work

| ID | Status | Rule |
| --- | --- | --- |
| CO-1 | A | A counter sale fits on one screen: place, name, payment, print (F048). The measure is the paper notebook: it must not be slower |
| CO-2 | A | Four roles: owner, manager, seller, accountant (F052). A company never sees another company's data |
| CO-3 | A | Each employee closes their own till at the end of the shift, and the difference is recorded, not hidden (F053) |
| CO-4 | A | The change log says who sold, cancelled or changed a price, and when (F054). Nobody can edit it, the owner included |
| CO-5 | A | Reports separate the app, the counter and the phone (F057) |
| CO-6 | A | The company exports its data at any time (F058), even when it owes an invoice or leaves |

## Three ways in

| Level | The company | What the app sells |
| --- | --- | --- |
| 1 | Works from a notebook only | A fixed set of numbered seats, for example 6 to 8. The office sells one of them only after releasing it in the system |
| 2 | Works on Nawaina's office system | Every seat, from the one record |
| 3 | Has its own software | The seat is booked in that software at the moment of the tap. If it cannot do that, the company stays on level 1 (F117) |

| ID | Status | Rule |
| --- | --- | --- |
| CO-10 | P | A company's level is a setting. If heads on the coach differ from the system, it goes back to level 1 |
| CO-11 | P | Nawaina enters the first data itself (seat maps, schedule, staff) and trains the office |

## Commission

The percentages are proposals to test with companies: Q-06.

| Service | Proposed commission |
| --- | --- |
| Coach | about 5% of the seat price |
| Domestic tours | 8 to 12% |
| Tours abroad | 4 to 7% |
| Umrah | a fixed amount per pilgrim worth about 5 to 10 US dollars, written in Syrian pounds |
| Hotels | 8 to 12% |
| Flights and visas | a fixed announced service fee, or zero |
| Hajj | none, nothing is sold |
| The office's own sales | **zero, always** |

| ID | Status | Rule |
| --- | --- | --- |
| CO-20 | P | Commission applies only to paid bookings that came from the app. The channel is stored when the booking is made and cannot be changed |
| CO-21 | P | It is due even if the customer paid at the office. A no-show recorded within 24 hours that the customer does not dispute is exempt |
| CO-22 | P | When an office cancels an app booking, the customer is asked to confirm or object |
| CO-26 | P | When the company cancels a departure or a travel trip does not reach its minimum, the company refunds the customer in full and owes no commission. When the customer cancels, commission applies only to what the company keeps. If the invoice was already sent, the next one is corrected (Q-18) |
| CO-23 | A | Staff are alerted when a booking is cancelled and then sold again on the same departure to the same name or number (F078) |
| CO-24 | P | Coach companies are invoiced weekly; travel offices after the group travels |
| CO-25 | P | After a grace period, for example seven days, an unpaid invoice stops app sales only. The office system keeps working |

## Contract

| ID | Status | Rule |
| --- | --- | --- |
| CO-30 | P | Two separate contracts: one for the free office system, one for selling through the app. Neither requires the other |
| CO-31 | P | No exclusivity. A company may sell elsewhere and leave with its data |

The Turkish competition authority investigated a ticket platform for tying its office software to sales; CO-30 and CO-31 avoid that.
