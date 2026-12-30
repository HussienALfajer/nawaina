# S-027: Both sides rate, and the team sees who cheats

- **Status:** draft
- **Milestone:** M1.4
- **Features:** F016, F046, F081
- **Rules:** RIDE-20, RIDE-32, CAP-20 to CAP-22, INV-9, INV-12, D-080
- **Tier:** T0
- **Spec:** [M1.4](../specs/M1.4-safety-and-trust.md), sentences 23 to 25 of what the tests prove
- **Depends on:** S-026

## Result

Customer and captain know whom they meet. The team sees patterns of fraud with their evidence and decides, and can suspend a customer or end the session of a lost phone.

## Acceptance criteria

- [ ] AC-1: Given a completed ride, each side rates once within 7 days. A second one, a rating for another's ride or on day 8 is refused.
- [ ] AC-2: Given 4 ratings, everybody reads «جديد»; given 5, the average, on the ride of the customer and on the offer of the captain. After that it changes at midnight, Syrian time, once 3 new ratings have come in, and not before.
- [ ] AC-3: Given any request of somebody who was rated, no answer tells who gave which rating or for which ride.
- [ ] AC-4: Given each of the six patterns, a signal appears within an hour with its evidence; given the same just below its threshold, none. A closed one returns only with new evidence.
- [ ] AC-5: Given any signal or average, requests, their order and accounts stay as they are until a person decides.
- [ ] AC-6: Given places that were kept after a cancellation, they are gone within the hour, and three drives within 14 days still make a signal. None is kept of a captain who is off work.
- [ ] AC-7: Given a suspended customer, an order is refused also from outside the page, the running ride ends normally, and reading, writing, calling the team work. The reason is read as written.
- [ ] AC-8: Given «ضاع هاتفه», the old phone is out with its next request, and the log says who did it.
- [ ] AC-9: Given support, it can suspend customers and no captain; given the captain reviewer, the other way round.
- [ ] AC-10: Every screen of the drawings for this, by day and night, on a small phone with the largest text.

## Out of scope

- Captain levels and rewards (F104).
- Automatic suspension: decided against (D-080).

## Notes

- The thresholds are proposals. Each needs an invented story in the test data, one above and one below.
