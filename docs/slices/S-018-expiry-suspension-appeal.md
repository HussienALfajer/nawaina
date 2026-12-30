# S-018: A captain is warned, suspended with a reason and answered

- **Status:** merged
- **Milestone:** M1.2
- **Features:** F047, F073
- **Rules:** CAP-3, CAP-6, CAP-8, CAP-20, CAP-24, INV-6, INV-9, INV-11
- **Tier:** T0
- **Spec:** [M1.2](../specs/M1.2-captains-join.md), sentences 13 to 17 of what the tests prove
- **Depends on:** S-017

## Result

Fadi reads in time that his licence ends and sends the new one. When he is suspended he reads why, answers, and a person decides. He can change car and portrait without a visit from a developer.

## Acceptance criteria

- [x] AC-1: Given a document that ends in 30, 7 or 1 days by Syrian time, the app warns and the panel lists it with the number of reminders the app has shown. *Evidence: `expiry.test.ts` (steps by Syrian days, counted once per step), `working_test.dart` (two papers at once in `test/`), `watching.spec.ts`.*
- [x] AC-2: Given a document that ended yesterday, the captain still gets offers, and both sides see that it ended. *Evidence: `expiry.test.ts` (an offer arrives), `working_test.dart`, `watching.spec.ts`; the ended state stays beside a newer paper (`apps/admin/test/watching.spec.ts`).*
- [x] AC-3: Given a newer paper, the old one counts until the new one is accepted and is then erased. One that is sent back shows its reason. *Evidence: `expiry.test.ts` (old paper and pictures gone, reason shown), `working_test.dart`, `watching.spec.ts`.*
- [x] AC-4: Given a suspension during a search, no offer reaches the captain from that moment, and an open one goes to the next. Their work ends, so that the other captain of the car can start. «ابدأ العمل» is refused with `suspended`. *Evidence: `suspension.test.ts`, with the database alone and in rounds against an acceptance.*
- [x] AC-5: Given a suspension during a ride, the ride runs to its receipt, and the captain reads the news only afterwards. *Evidence: `suspension.test.ts` (answer and open connection), `working_test.dart`, and the walk on a real phone, below.*
- [x] AC-6: Given a suspension without a reason, it is refused. The captain reads exactly the written words and no name of a colleague. *Evidence: `suspension.test.ts`, `watching.spec.ts`.*
- [x] AC-7: Given an appeal, any reviewer can answer until 48 hours have passed, also the one who suspended. After that only the owner can answer or lift it, and later appeals of that suspension too, also when the server stood still in between, and the captain reads that it went to them and stays suspended. *Evidence: `appeals.test.ts`, also in the database alone, `watching.spec.ts`.*
- [x] AC-8: Given two answers at the same moment, one counts. Given an answer that keeps the suspension, the captain can write again. *Evidence: `appeals.test.ts` in rounds, `working_test.dart`, `watching.spec.ts`.*
- [x] AC-9: Given a suspension because of an expired paper, accepting the new one asks whether the captain returns to work; without that answer they stay suspended. *Evidence: `appeals.test.ts`, `apps/server/test/working.test.ts` (only the paper that it was for asks), `working_test.dart`, `watching.spec.ts`.*
- [x] AC-10: Given another car, customers see the old one until the reviewer agrees, and every earlier ride keeps the car it had. During a ride the change waits for its end. A private car without its permit is refused by the database. When another captain is at work with the new car, this one is taken off work and told why. *Evidence: `car-change.test.ts`, `working_test.dart`, `watching.spec.ts`.*
- [x] AC-11: Given a new portrait, the reviewer sees both side by side and customers the present one until then. *Evidence: `expiry.test.ts`, `watching.spec.ts`.*
- [x] AC-12: Given no internet, an appeal is not sent and the page says so, and the words stay in the field. A photographed paper is kept and sent later. *Evidence: `working_test.dart` (one key, nothing twice), `watching.spec.ts`, and the walk on a real phone, below.*
- [x] AC-13: Every screen of the drawing for this, in app and panel, by day and night, on a small phone with the largest text. *Evidence: `working_test.dart` (360 × 640, day and night, text × 2) and `watching.spec.ts` (three widths, day and night), the rest of the states in `packages/mobile/test/working_test.dart` and `apps/admin/test/watching.spec.ts`; looked at beside the drawing.*

## Out of scope

- Messages to a closed app: M1.6. Suspicion raised by the system: M1.4.

## Notes

- With a walk on the owner's phone (D-061): warning, new paper, suspension during a ride, appeal and return.
- The migration fills the car of the rides that exist and replaces `is_active`: every `false` becomes an open suspension.

- Acceptance tests of the server written first, seen failing: `b1cc31e`. Corrected in `8bdab1f`: the test of a missing reason sent the default words of its helper.
- Acceptance tests of app and panel, seen failing: `9672915`. With them `captain_world.dart` got the new fields of the contract, which the older tests of the app need too. Corrected in `7769f3b` (AC-8, lifted): it now waits 0.9 seconds before it looks for the page that leaves, so an old page that lingers for less than that goes unseen.
- `acceptance/phone/captain-rings.test.mjs` (S-014, on `main`): its small server got the new fields of the contract, with the owner's approval on 2026-12-29. No expectation changed. GitHub's phone found it: the app could not read the old answer and said «بلا إنترنت». Whoever adds a required field to `captain/work` or `captain/about` changes this server too.
- The two reviews found mistakes in the panel, the app and the server that no acceptance test saw: a question about the return after a paper that the suspension was not for, one of two reminders lost, a sent car erased like a draft, a page that froze on a slow line. The ones that change what somebody can do have a test now in the folders `test`. What hid them: the acceptance tests used one paper, one suspension that fitted it, and a phone that answers at once.
- A question to the owner about words of the approved drawing is in the [backlog](../backlog.md).
- The virtual phones on GitHub do not pass these pages. A real phone did, below.

### Plan (2026-12-29)

**Data and what the database refuses by itself** (migration 0013)

- `suspensions` (one open per captain, the reason never changes), `appeals` (one unanswered per suspension), `document_reminders`, `car_changes` (one open per captain). `documents` get a third holder, the change of car.
- `captains.is_active` goes. Every `false` becomes an open suspension without a person, which only the migration can write.
- `rides` get the car as it was at the acceptance, by a trigger and never by the server's hand.
- A trigger refuses work and a new offer to a suspended captain. A trigger refuses an answer or an end after the 48 hours to everybody but an owner: `is_with_owner` looks at the times of the appeals and at no clock that somebody has to wind.
- One function of the database, `use_the_new_car`, changes the car: at the decision of the reviewer, or by the trigger on `rides` when the ride ends. The same trigger ends the work of whoever was suspended during the ride.

**Order of the locks:** ride, offer, `captain_work`, `captains`, then papers, suspension and change. Suspending and changing the car look for the ride first without a lock, take the locks in this order and begin again when another ride came in between.

**What a phone hears:** the suspension, the warnings and one number that rises with everything about the account come with `captain/work`, so also over the open connection. During a ride the suspension is left out. Papers and the change of car are in `captain/about`, which the app asks for again when the number has risen.

**Compared:** ending the work after a ride in the server or in the database. The database: a ride ends in six ways and in two files, and a forgotten one would leave a suspended captain at work. The words of the suspension in the log or only in its own table: only in the table, because the log can never be erased (INV-12).

**What could go wrong:** a suspension and an acceptance at the same moment (one lock, tested in rounds); a captain who reads the news while driving (tested on the answer and on the open connection); an old receipt with the new plate; a picture that stays after a renewal; two papers accepted for one kind (unique index).

**How to undo:** the server before this one reads `is_active`, so going back needs the column again: `alter table captains add is_active boolean not null default true`, and `false` for every open suspension. Everything else only adds.

**Order:** tests of the server, server, tests of app and panel, one paper through every layer, the other pages, reviews.

### The walk on the owner's phone

**Walked on 2026-12-30**, Android, dark mode, against a trial server, with an invented captain. The office's part was done in the panel in a browser, by the invented owner.

- **Warning (AC-1, AC-2):** a licence that ended yesterday and an insurance that ends in 7 days stood on the page of the work, each with «صوّر الجديدة», while the captain was at work. The database had one reminder for each.
- **Newer paper (AC-3):** the insurance was photographed with the camera and arrived once. The old one counted until the panel accepted the new one, and was gone then. The licence was sent back, and the phone showed the reason.
- **Without internet (AC-12):** with the line cut, both sides of the licence were photographed and the page said that they are kept on the phone. The app was closed and opened again, still offline, and said the same. Two seconds after the line was back, each side had arrived once.
- **Suspended during a ride (AC-5, AC-6):** suspended in the panel on the way to the customer. The page of the way, the ride, the cash and the receipt said nothing about it. After «أكمل العمل» the page «حسابك موقوف» had exactly the written reason, and the captain was off work.
- **Appeal (AC-8, AC-12):** without words the button says «اكتب ما حدث أولًا». Offline it says «ينتظر الإنترنت», nothing left the phone and the words stayed. Then it went with a picture; two quick presses made one appeal. The answer that keeps the suspension came to the open page, and a second appeal went.
- **Return:** «أعده إلى العمل» in the panel, «عدت إلى العمل» on the phone, work started by hand, and the next order rang.

**Not seen on the phone:** another car, a new portrait, a suspension because of a paper (AC-9) and an appeal after 48 hours; their tests stand above. The phone lay on a table, so its pictures were black: whether small print stays readable is still open in the [backlog](../backlog.md). `adb` types no Arabic, so the two appeals were in Latin letters.
