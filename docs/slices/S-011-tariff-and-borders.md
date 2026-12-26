# S-011: The owner sets the price, and every route gets exactly one

- **Status:** ready
- **Milestone:** M1.1
- **Features:** F077; the server's part of F003
- **Rules:** INV-2, INV-5, INV-8, INV-9, MON-2, MON-3, MON-5, RIDE-2, RIDE-5, D-042, D-043
- **Tier:** T0
- **Spec:** [M1.1](../specs/M1.1-first-ride.md)
- **Depends on:** S-010

## Result

The owner draws the border and the service area, enters the tariff, sees what three known rides will cost and approves. From then on the server gives every route one price that can be worked out again years later.

## Acceptance criteria

- [ ] AC-1: Given opening 50, km 30, outside 45, minute 3 and minimum 100: 3 km inside in 9 minutes cost 170 SYP, 3 km inside and 4 km outside in 14 minutes 360 SYP, 500 m in 2 minutes 100 SYP.
- [ ] AC-2: For at least 1,000 random routes and tariffs: the price is a multiple of 10 SYP, never below the minimum, never lower when metres inside, metres outside or seconds grow and the rest stays, and equals the same sum worked out with exact fractions.
- [ ] AC-3: Given a route that leaves the city and comes back, its metres inside and outside add up to its length, and each part has its own rate.
- [ ] AC-4: Given a day with a gap, an overlap, a negative amount or a minimum that is not a multiple of 10 SYP, neither the page nor a direct request can save it, and the database refuses it as well.
- [ ] AC-5: Given a tariff that starts at midnight, a quote at 23:59 has the old price and keeps it until it runs out; one at 00:00 has the new one. Given an amount that rises, "now" is refused by the page and by the server; one that only falls may start now. A period for one date wins over the daily one on that date only.
- [ ] AC-6: Before approving, the owner sees the three rides with old and new price, a warning above 30%, and one when a km outside costs less than inside. «تراجع» changes nothing. The history names who and when, and nobody can edit it.
- [ ] AC-7: Given two people who approve at the same moment, both versions are in the history and the later one counts. The second sees that something changed meanwhile.
- [ ] AC-8: Given a border whose line crosses itself, or a city border that leaves the service area, it is not saved and the page shows where.
- [ ] AC-9: Given a pickup or destination outside the service area, the answer is `outside_service_area`; without a tariff or a route it is `no_route`. Neither contains a number.
- [ ] AC-10: A quote belongs to one customer, holds 5 minutes and shows price, minutes and kilometres. Another customer who asks for it is told that it does not exist.
- [ ] AC-11: Prices, borders and settings look and move like the drawing, with a full, empty, loading, failed and offline page. Only the owner may save. A setting outside its sensible range is refused with a sentence.

## Out of scope

- Ordering with a quote: S-012. The real tariff: Q-11.
- Prices for Azaz–Aleppo and for waiting: M1.5.

## Notes

- Amounts and metres are integers to the end. Round once.
- The quote keeps everything it was made from, so that the price can be recalculated from the row alone.
