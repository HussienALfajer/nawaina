# S-030: Somebody without a smartphone calls, and a car comes

- **Status:** ready
- **Milestone:** M1.5
- **Features:** F015, F076
- **Rules:** RIDE-8, RIDE-21, RIDE-36, RIDE-42, INV-9, INV-10, INV-11, INV-12
- **Tier:** T0
- **Spec:** [M1.5](../specs/M1.5-local-reality.md), sentences 21 to 27 of what the tests prove
- **Depends on:** S-029

## Result

Umm Saeed calls and says where she is. Huda writes it down once, reads her the price, and calls her when the car stands in front of the door. Ahmad drives an ordinary ride and is paid like for one.

## Acceptance criteria

- [ ] AC-1: Given a new number, nothing about the caller is in the database before the order, also after a price, and the log of the search holds no number; afterwards the consent says who wrote it down and when. Without the tick the order is refused, also from outside the page.
- [ ] AC-2: Given a known number, the page shows name, rides, what is owed and the last ways, and the search is in the log. A number that is suspended, or whose deleted account was, is refused with the reason for the agent.
- [ ] AC-3: Given an order by phone, price, search, offers, waiting, penalty, commission and receipt are those of the app. The ride says who entered it and that the conditions were read out.
- [ ] AC-4: Given one customer who orders in the app and by phone at the same moment, one ride is made and the other answer names it. An order that is sent again after the internet was gone makes no second ride.
- [ ] AC-5: Given this ride at the captain's, no answer of the server holds the number; there is no chat and no call, also when the caller has the app, and a request for one from outside the page is refused; the button calls the team.
- [ ] AC-6: Given the start code, in the panel only people with the permission see it, only for orders by phone, and every time is in the log. A ride from the app shows it to nobody in the panel.
- [ ] AC-7: Given an arrival, the one who entered the order is told on every page within 3 seconds; with their panels closed, everybody with the permission. What the agent records stands on the captain's phone within 3 seconds.
- [ ] AC-8: Given a caller who did not come, the page says whether we called. The agent waives with a reason, and the captain reads it; a penalty of a ride from the app is refused to the agent. Three unpaid ones stop the order until «وافقت، اسمح برحلة واحدة».
- [ ] AC-9: Given a second order while the first one runs, both stand on the page, and nothing typed is lost when the bar is pressed or the internet goes.
- [ ] AC-10: Given a pickup in Aleppo without a captain near, the agent's order reaches a captain 46 km away, whose offer says so. The same order from the app is refused.
- [ ] AC-11: Given somebody who signs in with a number that so far only ordered by phone, the app asks for what is missing and shows the earlier rides and penalties. There is one record.
- [ ] AC-12: Given accountant and captain reviewer, page and requests are refused; the phone agent sees the file of a caller and cannot suspend anybody. The owner can take the permission away, and it counts from the next request on.
- [ ] AC-13: Every screen of the drawing for this, by day and night, in the panel also on a narrow screen, and on a small phone with the largest text.

## Merged tests that change

From the spec. Approved by the owner on 2027-01-01 (D-096).

- `apps/admin/acceptance/frame.spec.ts`, «AC-5 support»: one entry more, «طلب بالهاتف». Accountant and captain reviewer stay as they are.

## Out of scope

- Who answers and when (Q-10), recording calls, a telephone system that opens the page by itself.
- Complaints, rating and deletion for callers without the app: [backlog](../backlog.md).

## The list for the phone

The one walk of M1.5 on the owner's phones (D-083). S-028 and S-029 add what only a phone can show.

- [ ] Order by phone in the panel, drive it with the captain's phone, and press «اتصل بفريق نوينا».
- [ ] S-028: cancel two minutes after the acceptance and read the sheet; the 50 stand on the first page, in the next price and on the receipt.
- [ ] S-028: wait at the pickup point for eight minutes with both phones side by side: both count the same, in sunlight too, and the start code is seen without scrolling.
- [ ] S-028: press «لم يأتِ، أذهب» after the free minutes, object on the customer's phone, and decide in the panel.
- [ ] S-028: switch the internet of the customer's phone off while the captain waits: the sheet calls us and cancels nothing.
- [ ] S-028: the same pages with the largest text of the phone, above all the captain's page of the code.
- [ ] S-029: on the real map, the price page to «كراجات حلب» and the captain's offer: the whole road is seen, lying down with the north on the right, and the names of places stay upright (AC-12).
- [ ] S-029: choose a door of the hospital by name, and as captain follow the directions to it: they end at that door (AC-10).
- [ ] S-029: as captain start the navigation to Aleppo, then switch the internet off: the turns go on, and getting out on the way shows an amount (AC-7).
- [ ] S-029: the offer to Aleppo counts 30 seconds and can be read in them (AC-6).
- [ ] S-029: search, doors, price and «لا سيارة قربك» with the largest text of the phone (AC-12).

## Notes

- On the road to Aleppo the agent also reads out what getting out early costs (D-098, AC-7 of S-029). A caller without the app cannot answer «هل طلبت النزول هنا؟», so such a ride stays marked, and today nothing takes the mark away after the team has called them: this slice needs an answer that the team writes down.
- Last slice with a mobile app in this milestone: its pull request waits for the walk.
- «اكتب اعتراضه» (D-096) is built here: in the file of a caller the agent writes down the objection that somebody without the app says on the phone. The record, the decision and its page exist since S-028.
