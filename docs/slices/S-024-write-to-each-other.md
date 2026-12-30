# S-024: Customer, captain and team write to each other, and both sides rate

- **Status:** ready
- **Milestone:** M1.4
- **Features:** F011, F016, F046
- **Rules:** RIDE-20, RIDE-32, CAP-20, CAP-21, RIDE-35, RIDE-36, RIDE-40, INV-9, INV-11, INV-12
- **Tier:** T0
- **Spec:** [M1.4](../specs/M1.4-safety-and-trust.md), sentences 10 to 12 and 23 of what the tests prove
- **Depends on:** S-023

## Result

Customer and captain settle where they meet without knowing each other's number, and both reach the team in one lasting conversation. After the ride each rates the other, and knows beforehand whom they meet.

## Acceptance criteria

- [ ] AC-1: Given a message that is sent five times, it arrives once; given five written without internet, they arrive in the order of writing.
- [ ] AC-2: Given the end of the ride, a cancellation or a withdrawal, the conversation closes on both phones and a late message is refused with words. The next captain gets an empty one.
- [ ] AC-3: Given another customer, another captain or a member of the team without a complaint or alarm on the ride, reading is refused. Reading from an alarm writes a line into the log.
- [ ] AC-4: Given a chat of 31 days it is gone, also after the server was off meanwhile; the day before it is there.
- [ ] AC-5: Given a customer who writes to the team, the panel shows who waits longest first, and the answer arrives with a first name while the app is open. Two who answer at once see each other's answer.
- [ ] AC-6: Given messages with links, code or 501 characters, the first two are shown as plain text and the last is refused.
- [ ] AC-7: Given a connection that breaks and returns, both phones show the same conversation without a gap.
- [ ] AC-8: Given a message that comes while the ride is open, its words appear there and «رد» opens the chat; once read, it is gone. The number of the other side is nowhere.
- [ ] AC-9: Given a completed ride, each side rates once within 7 days. A second one, a rating for another's ride or on day 8 is refused.
- [ ] AC-10: Given 4 ratings, everybody reads «جديد»; given 5, the average, on the ride of the customer and on the offer of the captain. After that it changes at midnight, Syrian time, once 3 new ratings have come in, and not before.
- [ ] AC-11: Given any request of somebody who was rated, no answer tells who gave which rating or for which ride. No average changes requests or their order.
- [ ] AC-12: Every screen of the drawings for this, by day and night, on a small phone with the largest text, without internet too.

## Out of scope

- Calls: S-025.
- The longer time with a complaint: S-026.
- Notifications: M1.6.
- Captain levels and rewards (F104).

## Notes

- Its walk on the owner's phone takes the walk of S-023 along (AC-4, AC-9 and AC-16 there), put off by the owner on 2026-12-30. What it has to show is in the Notes of [S-023](S-023-family-and-emergency.md); tick the three there afterwards.
- The drawing of the permanent conversation is the first one (D-052, D-054).
