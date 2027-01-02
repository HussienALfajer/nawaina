# Taxi rides

Features F002–F017, F038–F042, F075–F077. Status letters are explained in [README.md](README.md).

## Life of a ride

| State | Means | Leaves to |
| --- | --- | --- |
| `searching` | Ordered; offers are going out | `accepted`, `no_car`, `cancelled` |
| `accepted` | One captain won and is on the way | `arrived`, `searching` (the captain withdrew), `cancelled` |
| `arrived` | The captain is at the pickup point; the waiting timer runs | `in_progress`, `no_show`, `searching` (the captain withdrew), `cancelled` |
| `in_progress` | The start code was entered | `completed`, also when the customer gets out midway; `cancelled` when the car cannot go on, or when the customer is not in it (RIDE-28) |
| `completed` | Arrived, cash recorded, commission posted | — |
| `no_car` | Nobody accepted within the search limits | — |
| `no_show` | The customer did not come within the waiting limit | — |
| `cancelled` | Ended by the customer, the captain or support, with who and why | — |

The states and transitions are **A** (D-055). Who may make each one, and when, is in the [M1.1 spec](../specs/M1.1-first-ride.md).

## Ordering and price

| ID | Status | Rule |
| --- | --- | --- |
| RIDE-1 | A | The customer sets the pickup and destination by map pin or landmark, and may add a written note (F002) |
| RIDE-2 | A | The final price in Syrian pounds appears before ordering and is stored on the ride with the tariff version that produced it (F003, F077) |
| RIDE-3 | A | Only three things change a locked price: a new destination, an added stop, or waiting beyond the free minutes. Each shows the customer the new amount and its reason (F003). Traffic, a closed road or a wrong turn never do (D-043). A ride that stops midway never costs more (RIDE-37). Between Azaz and Aleppo a new destination never costs less than the agreed price (D-098) |
| RIDE-4 | A | In the basic stage a ride has at most one added stop (F085) |
| RIDE-5 | A | Price = opening amount + rate per km inside the city + a higher rate per km outside it + rate per expected minute, at least the minimum fare, rounded to the nearest 10 SYP. The border of the city is drawn by the owner, and a route that crosses it is charged part by part (D-042). The route estimate behind it is kept with the ride. The values are open (Q-11) |
| RIDE-6 | A | The customer chooses a yellow taxi or a licensed private car (F004), subject to LAW-1 and LAW-2 |
| RIDE-7 | A | Azaz–Aleppo is sold as a whole car at a published price, with named pickup points such as Bab al-Salama and Aleppo airport (F005). A door costs as much as the nearest named point plus a published price per further kilometre, never less (D-090). The way back is sold too (D-091) |
| RIDE-8 | A | A phone order is entered by an agent into the same system and becomes an ordinary ride, marked with its channel (F015, F076). The same rules apply to it; the agent reads them out before sending the order (D-092) |
| RIDE-43 | A | Whoever wants to ride from Aleppo and has no captain near reads it before ordering, with a way to call us (D-091) |
| RIDE-44 | A | A place has one point, which the owner can move, and a big place has doors with names. The customer chooses a door and the captain reads its name (F080, D-094) |

## Finding a captain

| ID | Status | Rule |
| --- | --- | --- |
| RIDE-10 | A | An order is offered to the three nearest free captains (D-046) at the same time. The first acceptance the server receives wins; the others are told at once |
| RIDE-11 | A | "Nearest" is by estimated driving time, not straight distance |
| RIDE-12 | A | No captain receives an offer beyond the maximum pickup distance (F040) |
| RIDE-13 | A | If nobody accepts within 15 seconds, the search widens in steps up to that maximum, and stops after about 90 seconds (D-046) |
| RIDE-14 | A | When the search stops, the customer is told plainly that no car is available and may try later or call (F014) |
| RIDE-15 | A | An offer shows the destination, the fare, the distance to the customer and the payment method (F038) |
| RIDE-16 | A | Refusing an offer never lowers a captain's score (F040) |
| RIDE-17 | A | The same holds for ignoring an offer and for priority in dispatch (D-055). For captain levels (F104) it is still **P** |

No study with numbers for a small city was found. Group size, seconds per offer, distance steps and the maximum are settings; the spec proposes starting values and labels them as values to test.

## Pickup, start and arrival

| ID | Status | Rule |
| --- | --- | --- |
| RIDE-20 | A | Before pickup the customer sees the captain's name, photo, vehicle type, plate and rating (F006) |
| RIDE-21 | A | The ride starts only with the customer's four-digit code (F008). For a phone order the agent reads the code to the caller. After five wrong codes it dies and the customer sees a new one (D-053) |
| RIDE-22 | A | The waiting timer starts when the captain is actually at the pickup point, by location, not by pressing a button from afar. Free minutes come first, at first 5, then the published rate, which both see rising, for at most 15 minutes (F042, D-088) |
| RIDE-23 | A | Tracking resumes by itself after a network drop (F007) |
| RIDE-24 | A | A ride can be followed from a link without the app (F009) |
| RIDE-27 | A | On arrival the link loses map, captain and plate, and says for two hours who arrived and when. Then it opens nothing (D-078) |
| RIDE-25 | A | The captain records the amount received at the end. Ending the ride, recording the cash and posting the commission happen together or not at all (F012, MON-10). When the amount is short or nothing: MON-19 |
| RIDE-26 | A | Both sides have an emergency button that sends the location to the support team on duty (F010, F046) |
| RIDE-39 | A | An emergency rings at whoever is on duty, and after a minute, or with nobody on duty, at everybody who may follow emergencies and at the owner. Whoever pressed reads what is true, also that nobody has answered yet. The ordinary call to the police works in every case (D-076) |
| RIDE-28 | A | Without internet at the pickup point the captain types the code and drives. The phone sends it when the connection is back, and a wrong code is told to both at once and recorded. If the ride has ended before the customer says that they were not in the car, it stays as it ended and is marked for the staff (D-057). The code itself is never on the captain's device (D-045) |
| RIDE-37 | A | When a ride stops midway, the reason decides. The customer wants to get out: they pay for the part that was driven, by the tariff of the ride and never more than the locked price. The car broke down or the captain stopped: they pay nothing (D-044). On the road between Azaz and Aleppo the customer who wants out pays the whole price once the car has arrived in the other city, on the way there the driven part and half of the rest, and before it has left the first city the penalty of this road or the driven part, whichever is more (D-098). Azaz ends at «حدود المدينة», and whoever has arrived there on the way to a village behind it has arrived. For a ride that begins in a village outside that border it is the edge of the service area (proposed, Q-29) |

## Cancellation and disputes

| ID | Status | Rule |
| --- | --- | --- |
| RIDE-30 | A | The screen says when cancelling is free and when a penalty applies, before the customer confirms (F013). It is free until some minutes after the acceptance, at first 2, and later too when the captain is much later than promised (D-087) or the car has come no nearer (D-096) |
| RIDE-31 | A | A penalty is recorded on the customer's next ride (F013). A late cancellation and `no_show` cause the same one: the opening amount of the tariff, or an amount of its own for a ride between Azaz and Aleppo. It goes whole to the captain who was let down (D-087, D-089, MON-21) |
| RIDE-32 | A | Customer and captain rate each other after the ride (F016) |
| RIDE-33 | A | A complaint belongs to one ride and has a follow-up number. Support sees the route, the chat and the amount on one page (F016, F079) |
| RIDE-34 | A | A captain may refuse a dangerous area without penalty (F046) |
| RIDE-35 | A | Customer and captain call and write to each other inside the app (F011) |
| RIDE-36 | A | Neither sees the other's number, and contact closes some time after the ride (D-052). For a customer who ordered by phone the phone agent stands between the two (D-092) |
| RIDE-38 | A | Whoever paid more than the locked price gets the difference as a discount on the next ride, from the balance of the captain at fault (D-075, MON-20) |
| RIDE-40 | A | When a call in the app cannot reach the other one, the team connects them by ordinary phone. Calls are never recorded. The chat of a ride is erased after 30 days, or 90 days after a complaint on it was closed (D-077) |
| RIDE-41 | A | An account cannot be deleted during a ride or with an open complaint, nor within 24 hours after a ride that a captain had accepted (D-086). Rides and ledger stay without the name (D-079) |
| RIDE-42 | A | A customer can object to a penalty. It is not collected until a person has decided (D-089). After some unpaid ones, at first 3, they cannot order until they have talked to the team, who may waive a penalty with a written reason (D-092, D-093) |
