# S-024: Customer, captain and team write to each other, and both sides rate

- **Status:** merged
- **Milestone:** M1.4
- **Features:** F011, F016, F046
- **Rules:** RIDE-20, RIDE-32, CAP-20, CAP-21, RIDE-35, RIDE-36, RIDE-40, INV-9, INV-11, INV-12
- **Tier:** T0
- **Spec:** [M1.4](../specs/M1.4-safety-and-trust.md), sentences 10 to 12 and 23 of what the tests prove
- **Depends on:** S-023

## Result

Customer and captain settle where they meet without knowing each other's number, and both reach the team in one lasting conversation. After the ride each rates the other, and knows beforehand whom they meet.

## Acceptance criteria

- [x] AC-1: Given a message that is sent five times, it arrives once; given five written without internet, they arrive in the order of writing. *(`ride-chat.test.ts`, `team-chat.test.ts`, `writing_test.dart`)*
- [x] AC-2: Given the end of the ride, a cancellation or a withdrawal, the conversation closes on both phones and a late message is refused with words. The next captain gets an empty one. *(`ride-chat.test.ts`, `writing_test.dart`. What did not arrive is said on the page that is in front too)*
- [x] AC-3: Given another customer, another captain or a member of the team without a complaint or alarm on the ride, reading is refused. Reading from an alarm writes a line into the log. *(`ride-chat.test.ts`, `conversations.spec.ts`. Reading from a complaint comes with S-026)*
- [x] AC-4: Given a chat of 31 days it is gone, also after the server was off meanwhile; the day before it is there. *(`ride-chat.test.ts`. The 90 days after a complaint belong to S-026)*
- [x] AC-5: Given a customer who writes to the team, the panel shows who waits longest first, and the answer arrives with a first name while the app is open. Two who answer at once see each other's answer. *(`team-chat.test.ts`, `conversations.spec.ts`, `writing_test.dart`)*
- [x] AC-6: Given messages with links, code or 501 characters, the first two are shown as plain text and the last is refused. *(`ride-chat.test.ts`, `conversations.spec.ts`, `writing_test.dart`)*
- [x] AC-7: Given a connection that breaks and returns, both phones show the same conversation without a gap. *(`ride-chat.test.ts`, `writing_test.dart`, also when both write at once)*
- [x] AC-8: Given a message that comes while the ride is open, its words appear there and «رد» opens the chat; once read, it is gone. The number of the other side is nowhere. *(`ride-chat.test.ts`, `writing_test.dart`, both `…_meets_test.dart`)*
- [x] AC-9: Given a completed ride, each side rates once within 7 days. A second one, a rating for another's ride or on day 8 is refused. *(`rating.test.ts`, `writing_test.dart`)*
- [x] AC-10: Given 4 ratings, everybody reads «جديد»; given 5, the average, on the ride of the customer and on the offer of the captain. After that it changes at midnight, Syrian time, once 3 new ratings have come in, and not before. *(`rating.test.ts`. Midnight is a start of the server on the next day there; the clock of a server that keeps running was only read)*
- [x] AC-11: Given any request of somebody who was rated, no answer tells who gave which rating or for which ride. No average changes requests or their order. *(`rating.test.ts`)*
- [x] AC-12: Every screen of the drawings for this, by day and night, on a small phone with the largest text, without internet too. *(`writing_test.dart`, `films_writing_test.dart`, `conversations.spec.ts`, and the pictures)*

## Merged tests that change

Approved by the owner on 2026-12-31.

- `apps/admin/acceptance/frame.spec.ts`, «AC-5 support»: the menu of support holds «الطوارئ», «الآن», «الرحلات», «الكباتن», «المال». It gets one entry more, «المحادثات», straight after «الطوارئ» as in the drawing (D-054), because support answers people (`answerPeople`). Accountant and captain reviewer stay as they are. It lets nothing more through.

- `packages/mobile/acceptance/customer_test.dart`, «AC-2 the next order begins where the phone is then», «AC-1 the same place once more within minutes» and «AC-5 every state is on the screen within 3 seconds»: at the end of a completed ride they press «تمام» on the receipt. In the approved drawing (D-052) this button is «لاحقًا» until the ride is rated, and «تمام» only afterwards. They press «لاحقًا». It lets nothing more through.
- `packages/mobile/acceptance/customer_ride.dart`, «AC-1 to AC-5 from the search to the receipt»: the same button in the flow on GitHub's phone.

Compared with the drawing and staying true: «12 رحلة معنا» on the offer (the average stands beside the name), «أكمل العمل» after the cash (the captain rates above it), «تمام» after a ride that broke off, which nobody rates, and the settings of AC-19 as long as the days of a chat are not shown on their page.

## Out of scope

- Calls: S-025.
- The longer time with a complaint: S-026.
- Notifications: M1.6.
- Captain levels and rewards (F104).

## Notes

- It merges without a phone (D-083). What only a phone can show goes into the list in [S-025](S-025-call-in-the-app.md), where the walks of S-022 and S-023 wait too.
- The drawing of the permanent conversation is the first one (D-052, D-054).

### Plan (T0)

**Data and constraints.** Migration 0018: `conversations` (one per ride and captain, one per person with the team, by unique indexes; opened and closed by a trigger on the ride, so that no step of a ride can forget it), `messages` (numbered by the database without a gap, key of the phone unique per writer, 1 to 500 characters, none into a closed conversation, never changed, deleted only after their time), `ratings` (one per ride and side, only of a completed ride and within `ratingDays`, fixed), `rating_averages` (written by one function of the database, which the server may only call).

**Two ways to number the messages**, the part that is hard to change later:

| | By the time of arrival | A counter in the row of the conversation (chosen) |
| --- | --- | --- |
| A phone that asks «what is new after 7» | two messages of one moment can commit in the other order, and the later one is never read | the row is locked, so 8 is there before 9 exists |
| Message and end of the ride at once | the close has to be looked at apart | the same locked row says whether it is closed |
| Cost | none | one message at a time per conversation, which two people never notice |

**Order.** Server and its tests; panel; what both apps share (conversation, stars); customer app; captain app; pictures and films; proof.

**Privacy risks.** The next captain reads what was written to the last one: a conversation belongs to ride **and** captain, and a phone names the conversation that it writes into, so a message that waited without internet never reaches somebody else. The team reads out of curiosity: only one address gives the chat of a ride, it needs an alarm, and it writes the log first. Who rated: nothing about a rating of the other side is in any answer, and the number of ratings, the average and the tags all stand still until midnight. Words of a message never enter a log, an error or the table of requests.

**Undo.** Reverting the merge hides everything; the tables stay, and the trigger on the ride keeps opening and closing conversations that nobody sees. The migration is only added to, never taken back.

### What the next session should know

**Tests.** Written before the code: `b630df8` (server). Those of the panel and the apps came with their pages.

- Corrected afterwards, none lets more through than the criterion:
  - `ride-chat.test.ts`, AC-3: a stranger names the conversation, because the phone always does and without it the request is refused for its form.
  - `rating.test.ts`, AC-11: the captain gives the tag `kept_waiting`. `unkind` exists on both sides, so the captain's own tag looked like the leak that the test searches for.
  - `rating.test.ts`, AC-10: the street is emptied by deleting the work of the captains. The last 100 are proved with 20 old ratings of one star; one alone vanished in the rounding, and the test passed without the limit (`spec-reviewer`).
- Of the approved changes to merged tests, those in `customer_test.dart` were not needed: its invented server knows no rating, so «تمام» is right there. «لاحقًا» is proved in `writing_test.dart`.

**Reviews.** `/code-review` found three important things, `spec-reviewer` and `/security-review` two more; all are repaired with a test. Worth remembering:

- What is new is judged by the last number without a gap before it (`have`), never by the highest number on the phone. An own message can overtake one of the other side, which was then never fetched and yet reported as read.
- What becomes known while an answer is on its way is not wiped out by that answer.
- A message that waited when its conversation went away is asked for once more with its key, and only when the server says that it did not arrive, it is named: on the search for the next car, on the next ride and on the page of the end. It vanished without a word before, and the first repair called some lost that had arrived. The captain who finishes without internet reads what still waits.
- A repeat of the request that reads the chat from an alarm shows no more than the look that stands in the log. It showed new messages without a new line.

- After the merge `main` failed once: the server worked out the averages behind its start and answered before it had them, so on GitHub's slow computer AC-11 read none. The server now answers only after the averages of the day. Seen again and proved repaired with a database that took 3 seconds for it. A build has to be made by hand before such a trial: one that ran on a stale `dist` passed and proved nothing.

**Different from the drawing:**

- «يبقى محفوظًا» in the conversation with the team became «تُمحى كل رسالة بعد …», because its messages are erased after `teamChatDays`.
- The third ready answer, «أعدنا لك الفرق. نعتذر منك.», waits for S-026, which gives money back.
- «لم تصل رسالتك إلى …» stands on the search for the next car and on the page of the end, when a message was still waiting there.
- With large text the icon of a new message is gone and «رد» stands beside the name; the captain's button of emergencies stands beside the message on the page of the arrival; the sentence above «اكتب لفريق نوينا» scrolls with the messages.

**For the owner to decide.** The spec gives a rating «stars with words and tags» and a column `words`. The approved drawing has no field for own words, so there is none, and the spec stays as it was approved until the owner says which of them is right. The first average appears at midnight like every later one, because an average that jumps in at the fifth rating shows what the fifth said.

**Known limits.** Nobody limits how many messages a person sends. A captain with fewer than five ratings sees their number grow at midnight, and after a day with one ride knows that this customer rated, though not how. No notification reaches a closed app before M1.6. The page of the cash shows no new message. «أين وصلت شكواي؟» stands among the ready questions although complaints come with S-026.
